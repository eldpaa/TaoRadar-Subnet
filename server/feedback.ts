import { join } from "node:path";
import { z } from "zod";
import { FeedbackCountsSchema, type FeedbackCounts, type FeedbackRequest } from "../shared/schema.js";
import { DEFAULT_CACHE_DIR } from "./cache.js";
import type { ServerConfig } from "./config.js";
import { readLocalJson, tryWriteLocalJson } from "./local-json.js";
import { runUpstashPipeline, toUpstashConfig } from "./upstash.js";

const MAX_STORED_NOTES = 200;

const StateSchema = z.object({
  counts: z.record(z.string(), FeedbackCountsSchema),
  notes: z.array(z.object({ netuid: z.number(), helpful: z.boolean(), note: z.string(), at: z.string() })),
});
type State = z.infer<typeof StateSchema>;

export interface FeedbackStoreOptions {
  config: ServerConfig;
  cacheDir?: string;
  fetchImpl?: typeof fetch;
}

const countsKey = (netuid: number) => `taoradar:feedback:${netuid}`;
const NOTES_KEY = "taoradar:feedback:notes";

export class FeedbackStore {
  private readonly config: ServerConfig;
  private readonly filePath: string;
  private readonly redis;
  private state: State;

  constructor({ config, cacheDir = DEFAULT_CACHE_DIR, fetchImpl }: FeedbackStoreOptions) {
    this.config = config;
    this.filePath = join(cacheDir, "feedback.json");
    this.redis = toUpstashConfig(config, fetchImpl);
    this.state = this.loadLocal();
  }

  async record({ netuid, helpful, note }: FeedbackRequest): Promise<FeedbackCounts> {
    const current = this.state.counts[String(netuid)] ?? { helpful: 0, total: 0 };
    const local: FeedbackCounts = { helpful: current.helpful + (helpful ? 1 : 0), total: current.total + 1 };
    this.state.counts[String(netuid)] = local;

    const trimmed = note?.trim();
    if (trimmed) {
      this.state.notes = [...this.state.notes, { netuid, helpful, note: trimmed, at: new Date().toISOString() }].slice(
        -MAX_STORED_NOTES,
      );
    }
    if (!this.config.isVercel) {
      tryWriteLocalJson(this.filePath, JSON.stringify(this.state));
    }

    return (await this.recordRedis(netuid, helpful, trimmed)) ?? local;
  }

  private async recordRedis(netuid: number, helpful: boolean, note?: string): Promise<FeedbackCounts | undefined> {
    if (!this.redis) return undefined;
    const key = countsKey(netuid);
    const commands: string[][] = [["HINCRBY", key, "total", "1"]];
    if (helpful) commands.push(["HINCRBY", key, "helpful", "1"]);
    if (note) {
      commands.push(["RPUSH", NOTES_KEY, JSON.stringify({ netuid, helpful, note, at: new Date().toISOString() })]);
      commands.push(["LTRIM", NOTES_KEY, String(-MAX_STORED_NOTES), "-1"]);
    }
    commands.push(["HGETALL", key]);

    const results = await runUpstashPipeline(this.redis, commands);
    const flat = results?.[results.length - 1];
    if (!Array.isArray(flat)) return undefined;

    const fields = new Map<string, number>();
    for (let i = 0; i + 1 < flat.length; i += 2) fields.set(String(flat[i]), Number(flat[i + 1]));
    const total = fields.get("total");
    return total === undefined || !Number.isFinite(total) ? undefined : { helpful: fields.get("helpful") ?? 0, total };
  }

  private loadLocal(): State {
    const empty: State = { counts: {}, notes: [] };
    if (this.config.isVercel) return empty;
    const parsed = StateSchema.safeParse(readLocalJson(this.filePath));
    return parsed.success ? parsed.data : empty;
  }
}
