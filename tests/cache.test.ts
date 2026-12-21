import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ReportCache } from "../server/cache";
import { getConfig } from "../server/config";
import type { SubnetDueDiligenceReport } from "../shared/schema";

function report(netuid = 64, over: Partial<SubnetDueDiligenceReport> = {}): SubnetDueDiligenceReport {
  return {
    netuid,
    subnetName: "Chutes",
    generatedAt: "2026-12-11T00:00:00.000Z",
    cached: false,
    cacheSource: "live",
    subnetsUsed: ["SN22-Desearch", "SN64-Chutes"],
    providerMeta: [],
    warnings: [],
    risk: { score: 50, level: "MEDIUM", breakdown: [] },
    onChain: null,
    evidence: null,
    synthesis: null,
    ...over,
  };
}

let root: string;
let cacheDir: string;
let prewarmedDir: string;
const TTL_SECONDS = 100;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "taoradar-cache-"));
  cacheDir = join(root, ".cache");
  prewarmedDir = join(root, "prewarmed");
  mkdirSync(prewarmedDir, { recursive: true });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function make(opts: {
  env?: Record<string, string | undefined>;
  now?: () => number;
  fetchImpl?: typeof fetch;
}) {
  const config = getConfig({ CACHE_TTL_SECONDS: String(TTL_SECONDS), ...opts.env });
  return new ReportCache({ config, cacheDir, prewarmedDir, now: opts.now, fetchImpl: opts.fetchImpl });
}

describe("ReportCache tier 2 (memory + local file)", () => {
  test("memory hit before TTL, miss after TTL", async () => {
    let t = 1_000_000;
    const cache = make({ now: () => t });
    await cache.set(report());
    const hit = await cache.get(64);
    expect(hit?.cached).toBe(true);
    expect(hit?.cacheSource).toBe("memory");

    t += (TTL_SECONDS + 1) * 1000;
    expect(await cache.get(64)).toBeNull();
  });

  test("local file persists atomically without leftover tmp files across instances when not on Vercel", async () => {
    let t = 1_000_000;
    await make({ now: () => t }).set(report());
    expect(existsSync(join(cacheDir, "sn-64.json"))).toBe(true);
    expect(readdirSync(cacheDir).filter((f) => f.endsWith(".tmp"))).toEqual([]);

    const fresh = make({ now: () => t });
    const hit = await fresh.get(64);
    expect(hit?.cacheSource).toBe("local-file");

    t += (TTL_SECONDS + 1) * 1000;
    expect(await make({ now: () => t }).get(64)).toBeNull();
  });

  test("on Vercel (VERCEL=1) nothing is written to disk and local cache files are ignored", async () => {
    await make({}).set(report(22));
    expect(existsSync(join(cacheDir, "sn-22.json"))).toBe(true);

    const vercelCache = make({ env: { VERCEL: "1" } });
    expect(await vercelCache.get(22)).toBeNull();

    await vercelCache.set(report(64));
    expect(existsSync(join(cacheDir, "sn-64.json"))).toBe(false);
    expect((await vercelCache.get(64))?.cacheSource).toBe("memory");
  });
});

describe("ReportCache tier 3 (prewarmed)", () => {
  test("serves prewarmed JSON when other tiers miss, even past TTL", async () => {
    writeFileSync(join(prewarmedDir, "sn-64.json"), JSON.stringify(report(64, { subnetName: "Prewarmed" })));
    const hit = await make({}).get(64);
    expect(hit?.cacheSource).toBe("prewarmed");
    expect(hit?.cached).toBe(true);
    expect(hit?.subnetName).toBe("Prewarmed");
  });

  test("ignores prewarmed files that fail schema validation or contain non-http URLs", async () => {
    writeFileSync(join(prewarmedDir, "sn-64.json"), JSON.stringify({ nope: true }));
    expect(await make({}).get(64)).toBeNull();

    const poisoned = report(22, {
      evidence: {
        netuid: 22,
        queriesUsed: [],
        officialLinks: [{ title: "Bad", snippet: "", url: "javascript:alert(1)", sourceType: "web" }],
        socialSignals: [],
        fetchedAt: "2026-12-11T00:00:00.000Z",
      },
    });
    writeFileSync(join(prewarmedDir, "sn-22.json"), JSON.stringify(poisoned));
    expect(await make({}).get(22)).toBeNull();
  });
});

describe("ReportCache tier 1 (Upstash Redis REST)", () => {
  const redisEnv = { UPSTASH_REDIS_REST_URL: "https://redis.example.upstash.io/", UPSTASH_REDIS_REST_TOKEN: "tok" };

  test("returns redis hit with GET command and bearer token", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      const payload = JSON.stringify({ savedAt: 1_000_000, report: report(64, { subnetName: "FromRedis" }) });
      return new Response(JSON.stringify({ result: payload }), { status: 200 });
    }) as unknown as typeof fetch;

    const hit = await make({ env: redisEnv, now: () => 1_000_000, fetchImpl }).get(64);
    expect(hit?.cacheSource).toBe("redis");
    expect(hit?.subnetName).toBe("FromRedis");
    expect(calls[0]?.url).toBe("https://redis.example.upstash.io");
    expect((calls[0]?.init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(["GET", "taoradar:report:64"]);
  });

  test("set writes SET ... EX ttl to redis", async () => {
    const bodies: unknown[] = [];
    const fetchImpl = (async (_url: string | URL | Request, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
    }) as unknown as typeof fetch;
    await make({ env: { ...redisEnv, VERCEL: "1" }, fetchImpl }).set(report());
    const cmd = bodies[0] as string[];
    expect(cmd[0]).toBe("SET");
    expect(cmd[1]).toBe("taoradar:report:64");
    expect(cmd.slice(3)).toEqual(["EX", String(TTL_SECONDS)]);
  });

  test("stale redis entry (older than TTL) is ignored", async () => {
    const fetchImpl = (async () => {
      const payload = JSON.stringify({ savedAt: 1_000_000, report: report(64, { subnetName: "StaleRedis" }) });
      return new Response(JSON.stringify({ result: payload }), { status: 200 });
    }) as unknown as typeof fetch;
    const now = 1_000_000 + (TTL_SECONDS + 1) * 1000;
    expect(await make({ env: redisEnv, now: () => now, fetchImpl }).get(64)).toBeNull();
  });

  test("fresh redis hit hydrates memory as fallback when a subsequent redis read misses", async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls++;
      const payload = JSON.stringify({ savedAt: 1_000_000, report: report(64) });
      return new Response(JSON.stringify({ result: calls === 1 ? payload : null }), { status: 200 });
    }) as unknown as typeof fetch;
    const cache = make({ env: redisEnv, now: () => 1_000_000, fetchImpl });
    expect((await cache.get(64))?.cacheSource).toBe("redis");
    expect((await cache.get(64))?.cacheSource).toBe("memory");
    expect(calls).toBe(2);
  });

  test("falls back to lower tiers when redis fails", async () => {
    const fetchImpl = (async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    writeFileSync(join(prewarmedDir, "sn-64.json"), JSON.stringify(report(64)));
    const hit = await make({ env: redisEnv, fetchImpl }).get(64);
    expect(hit?.cacheSource).toBe("prewarmed");
  });
});
