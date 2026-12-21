import { join } from "node:path";
import { z } from "zod";
import { SubnetDueDiligenceReportSchema, type CacheSource, type SubnetDueDiligenceReport } from "../shared/schema.js";
import type { ServerConfig } from "./config.js";
import { parseJsonSafe, readLocalJson, tryWriteLocalJson } from "./local-json.js";
import { runUpstashCommand, toUpstashConfig } from "./upstash.js";

// Resolved from the project root (cwd) so it also works when Vercel bundles the function.
export const DEFAULT_PREWARMED_DIR = join(process.cwd(), "server", "data", "prewarmed");
export const DEFAULT_CACHE_DIR = join(process.cwd(), ".cache");

const StoredEntrySchema = z.object({
  savedAt: z.number(),
  report: SubnetDueDiligenceReportSchema,
});
type StoredEntry = z.infer<typeof StoredEntrySchema>;

export interface ReportCacheOptions {
  config: ServerConfig;
  cacheDir?: string;
  prewarmedDir?: string;
  now?: () => number;
  fetchImpl?: typeof fetch;
}

function redisKey(netuid: number): string {
  return `taoradar:report:${netuid}`;
}

export class ReportCache {
  private readonly memory = new Map<number, StoredEntry>();
  private readonly prewarmedMemo = new Map<number, SubnetDueDiligenceReport | null>();
  private readonly config: ServerConfig;
  private readonly cacheDir: string;
  private readonly prewarmedDir: string;
  private readonly now: () => number;
  private readonly redis;

  constructor(options: ReportCacheOptions) {
    this.config = options.config;
    this.cacheDir = options.cacheDir ?? DEFAULT_CACHE_DIR;
    this.prewarmedDir = options.prewarmedDir ?? DEFAULT_PREWARMED_DIR;
    this.now = options.now ?? Date.now;
    this.redis = toUpstashConfig(options.config, options.fetchImpl);
  }

  async get(netuid: number): Promise<SubnetDueDiligenceReport | null> {
    const fromRedis = await this.readRedis(netuid);
    if (fromRedis) {
      this.memory.set(netuid, fromRedis);
      return this.serve(fromRedis.report, "redis");
    }

    const fromMemory = this.memory.get(netuid);
    if (fromMemory && this.isFresh(fromMemory)) return this.serve(fromMemory.report, "memory");

    const fromFile = this.readLocalFile(netuid);
    if (fromFile) {
      this.memory.set(netuid, fromFile);
      return this.serve(fromFile.report, "local-file");
    }

    const prewarmed = this.readPrewarmed(netuid);
    return prewarmed ? this.serve(prewarmed, "prewarmed") : null;
  }

  async set(report: SubnetDueDiligenceReport): Promise<void> {
    const entry: StoredEntry = { savedAt: this.now(), report };
    this.memory.set(report.netuid, entry);
    const serialized = JSON.stringify(entry);

    if (!this.config.isVercel) {
      tryWriteLocalJson(join(this.cacheDir, `sn-${report.netuid}.json`), serialized);
    }

    await runUpstashCommand(this.redis, [
      "SET",
      redisKey(report.netuid),
      serialized,
      "EX",
      String(this.config.cacheTtlSeconds),
    ]);
  }

  private isFresh(entry: StoredEntry): boolean {
    return this.now() - entry.savedAt < this.config.cacheTtlSeconds * 1000;
  }

  private serve(report: SubnetDueDiligenceReport, cacheSource: CacheSource): SubnetDueDiligenceReport {
    return { ...report, cached: true, cacheSource };
  }

  private readLocalFile(netuid: number): StoredEntry | null {
    if (this.config.isVercel) return null;
    const parsed = StoredEntrySchema.safeParse(readLocalJson(join(this.cacheDir, `sn-${netuid}.json`)));
    return parsed.success && this.isFresh(parsed.data) ? parsed.data : null;
  }

  private readPrewarmed(netuid: number): SubnetDueDiligenceReport | null {
    if (this.prewarmedMemo.has(netuid)) return this.prewarmedMemo.get(netuid) ?? null;
    const parsed = SubnetDueDiligenceReportSchema.safeParse(
      readLocalJson(join(this.prewarmedDir, `sn-${netuid}.json`)),
    );
    const result = parsed.success ? parsed.data : null;
    this.prewarmedMemo.set(netuid, result);
    return result;
  }

  private async readRedis(netuid: number): Promise<StoredEntry | null> {
    const raw = await runUpstashCommand(this.redis, ["GET", redisKey(netuid)]);
    if (typeof raw !== "string") return null;
    const parsed = StoredEntrySchema.safeParse(parseJsonSafe(raw));
    return parsed.success && this.isFresh(parsed.data) ? parsed.data : null;
  }
}
