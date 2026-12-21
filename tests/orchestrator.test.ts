import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ReportCache } from "../server/cache";
import { getConfig } from "../server/config";
import {
  AllProvidersFailedError,
  InvalidNetuidError,
  RateLimitExceededError,
  createReportOrchestrator,
  type OrchestratorDeps,
} from "../server/orchestrator";
import type {
  EvidenceProvider,
  OnChainProvider,
  SynthesisProvider,
  ThirdSubnetProvider,
} from "../server/providers/types";
import { ForceRefreshRateLimiter, IpWindowRateLimiter } from "../server/rate-limit";
import type { DesearchEvidenceBundle, SubnetOnChainMetrics } from "../shared/schema";

let root: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "taoradar-orch-"));
  mkdirSync(join(root, "prewarmed"), { recursive: true });
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const metrics = (netuid: number): SubnetOnChainMetrics => ({
  netuid,
  activeNeurons: 200,
  maxNeurons: 256,
  topMinerEmissionSharePct: 20,
  explorerSubnetUrl: `https://taostats.io/subnets/${netuid}`,
  source: "subtensor-rpc",
  fetchedAt: "2026-12-11T00:00:00.000Z",
});

const bundle = (netuid: number): DesearchEvidenceBundle => ({
  netuid,
  queriesUsed: ["q"],
  officialLinks: [
    { title: "Site", snippet: "", url: "https://example.com", sourceType: "web" },
    { title: "Repo", snippet: "", url: "https://github.com/x/y", sourceType: "github" },
  ],
  socialSignals: [],
  fetchedAt: "2026-12-11T00:00:00.000Z",
});

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function harness(
  over: {
    onChainFails?: boolean;
    evidenceSkipped?: boolean;
    allFail?: boolean;
    allFailRef?: { value: boolean };
    coldMissLimiter?: IpWindowRateLimiter;
    maxConcurrentLive?: number;
    waitProvider?: (netuid: number) => Promise<void>;
  } = {},
) {
  const calls = { onChain: 0, evidence: 0, synthesis: 0 };
  let t = 1_000_000;
  const config = getConfig({ VERCEL: "1", CACHE_TTL_SECONDS: "3600", FORCE_REFRESH_COOLDOWN_SECONDS: "3600" });
  const cache = new ReportCache({ config, cacheDir: join(root, ".cache"), prewarmedDir: join(root, "prewarmed"), now: () => t });
  const rateLimiter = new ForceRefreshRateLimiter({ cooldownSeconds: 3600, ipCooldownSeconds: 60, now: () => t });
  const coldMissLimiter =
    over.coldMissLimiter ?? new IpWindowRateLimiter({ maxRequests: 5, windowSeconds: 60, keyPrefix: "cold", now: () => t });

  const onChainProvider: OnChainProvider = async ({ netuid }) => {
    calls.onChain++;
    if (over.waitProvider) await over.waitProvider(netuid);
    const isAllFail = over.allFail || over.allFailRef?.value;
    const isFailing = over.onChainFails || isAllFail;
    return isFailing
      ? { metrics: null, meta: { id: "subtensor-rpc", status: "failed", latencyMs: 1, note: "boom" }, warnings: ["rpc down"] }
      : { metrics: metrics(netuid), meta: { id: "subtensor-rpc", status: "ok", latencyMs: 1 }, warnings: [] };
  };
  const evidenceProvider: EvidenceProvider = async ({ netuid }) => {
    calls.evidence++;
    const isAllFail = over.allFail || over.allFailRef?.value;
    return over.evidenceSkipped || isAllFail
      ? { bundle: null, meta: { id: "SN22-Desearch", status: "skipped", latencyMs: 0 }, warnings: ["no key"] }
      : { bundle: bundle(netuid), meta: { id: "SN22-Desearch", status: "ok", latencyMs: 1 }, warnings: [] };
  };
  const synthesisProvider: SynthesisProvider = async () => {
    calls.synthesis++;
    const isAllFail = over.allFail || over.allFailRef?.value;
    return over.evidenceSkipped || isAllFail
      ? { synthesis: null, meta: { id: "SN64-Chutes", status: "skipped", latencyMs: 0 }, warnings: ["no key"] }
      : {
          synthesis: {
            plainSummary: "ok",
            productVsNarrativeVerdict: "verified-product",
            teamPubliclyIdentified: true,
            greenFlags: [],
            redFlags: [],
            keyRisksBeforeStaking: [],
            citationUrls: [],
            modelUsed: "m",
          },
          meta: { id: "SN64-Chutes", status: "ok", latencyMs: 1 },
          warnings: [],
        };
  };
  const thirdSubnetProvider: ThirdSubnetProvider = async () => ({
    extraSignals: [],
    meta: { id: "SN-Third", status: "skipped", latencyMs: 0 },
    warnings: [],
  });

  const deps: OrchestratorDeps = {
    config,
    cache,
    rateLimiter,
    coldMissLimiter,
    maxConcurrentLive: over.maxConcurrentLive,
    onChainProvider,
    evidenceProvider,
    synthesisProvider,
    thirdSubnetProvider,
  };
  return {
    generate: createReportOrchestrator(deps),
    calls,
    cache,
    advance: (ms: number) => (t += ms),
    now: () => t,
  };
}

describe("report orchestrator", () => {
  test("rejects invalid netuids", async () => {
    const { generate } = harness();
    for (const netuid of [0, 257, 1.5]) {
      await expect(generate({ netuid })).rejects.toBeInstanceOf(InvalidNetuidError);
    }
  });

  test("builds a full live report from all providers", async () => {
    const { generate } = harness();
    const r = await generate({ netuid: 64 });
    expect(r.cacheSource).toBe("live");
    expect(r.subnetName).toBe("Chutes");
    expect(r.subnetsUsed).toEqual(["SN22-Desearch", "SN64-Chutes"]);
    expect(r.risk.level).toBe("LOW");
  });

  test("serves a cache hit without calling providers", async () => {
    const { generate, calls } = harness();
    await generate({ netuid: 64 });
    const hit = await generate({ netuid: 64 });
    expect(hit.cached).toBe(true);
    expect(hit.cacheSource).toBe("memory");
    expect(calls.onChain).toBe(1);
  });

  test("RPC failure still returns a report with a warning and the +5 on-chain penalty", async () => {
    const { generate } = harness({ onChainFails: true });
    const r = await generate({ netuid: 64 });
    expect(r.onChain).toBeNull();
    expect(r.warnings).toContain("rpc down");
    expect(r.risk.breakdown.some((f) => f.reason.includes("On-chain metrics temporarily unavailable"))).toBe(true);
  });

  test("on-chain only (SN22/SN64 skipped) still returns a valid report", async () => {
    const { generate } = harness({ evidenceSkipped: true });
    const r = await generate({ netuid: 64 });
    expect(r.onChain).not.toBeNull();
    expect(r.evidence).toBeNull();
    expect(r.synthesis).toBeNull();
    expect(r.subnetsUsed).toEqual([]);
  });

  test("an immediate refresh after a live generation is rate limited and serves the cache", async () => {
    const { generate, calls, advance } = harness();
    await generate({ netuid: 64, clientIp: "1.1.1.1" });
    advance(10_000);
    const r = await generate({ netuid: 64, refresh: true, clientIp: "2.2.2.2" });
    expect(r.rateLimited).toBe(true);
    expect(r.retryAfterSeconds).toBe(3590);
    expect(r.cached).toBe(true);
    expect(calls.onChain).toBe(1);
  });

  test("browsing one subnet does not block a refresh of another from the same IP", async () => {
    const { generate, calls } = harness();
    await generate({ netuid: 64, clientIp: "1.1.1.1" });
    const r = await generate({ netuid: 22, refresh: true, clientIp: "1.1.1.1" });
    expect(r.rateLimited).toBeUndefined();
    expect(calls.onChain).toBe(2);
  });

  test("refresh is allowed again after the cooldown passes", async () => {
    const { generate, calls, advance } = harness();
    await generate({ netuid: 64 });
    advance(3_601_000);
    const r = await generate({ netuid: 64, refresh: true });
    expect(r.cacheSource).toBe("live");
    expect(calls.onChain).toBe(2);
  });

  test("throws AllProvidersFailedError when everything fails and nothing is cached", async () => {
    const { generate } = harness({ allFail: true });
    const error = await generate({ netuid: 64 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AllProvidersFailedError);
    expect((error as AllProvidersFailedError).providerMeta.length).toBeGreaterThan(0);
  });

  test("coalesces concurrent cold misses for the same netuid", async () => {
    const gate = deferred();
    const { generate, calls } = harness({ waitProvider: () => gate.promise });

    const batch = Promise.all(
      Array.from({ length: 5 }, () => generate({ netuid: 64, clientIp: "1.1.1.1" })),
    );
    await Bun.sleep(10);
    const lateJoiner = generate({ netuid: 64, clientIp: "1.1.1.1" });
    expect(calls.onChain).toBe(1);
    gate.resolve();

    const [reports, lateReport] = await Promise.all([batch, lateJoiner]);
    expect(reports).toHaveLength(5);
    expect(calls.onChain).toBe(1);
    expect(calls.evidence).toBe(1);
    expect(calls.synthesis).toBe(1);
    for (const report of [...reports, lateReport]) {
      expect(report.netuid).toBe(64);
      expect(report.cacheSource).toBe("live");
    }
  });

  test("coalesces concurrent refresh=true requests for the same netuid", async () => {
    const gate = deferred();
    const { generate, calls } = harness({ waitProvider: () => gate.promise });

    const first = generate({ netuid: 64, refresh: true, clientIp: "1.1.1.1" });
    await Bun.sleep(10);
    const second = generate({ netuid: 64, refresh: true, clientIp: "2.2.2.2" });
    expect(calls.onChain).toBe(1);
    gate.resolve();

    const [r1, r2] = await Promise.all([first, second]);
    expect(r1.cacheSource).toBe("live");
    expect(r2.cacheSource).toBe("live");
    expect(calls.onChain).toBe(1);
    expect(calls.evidence).toBe(1);
    expect(calls.synthesis).toBe(1);
  });

  test("prevents same-tick TOCTOU duplicate provider runs on concurrent refresh=true for the same netuid", async () => {
    const gate = deferred();
    const { generate, calls } = harness({ waitProvider: () => gate.promise });

    const pending = Promise.allSettled(
      Array.from({ length: 4 }, () => generate({ netuid: 64, refresh: true, clientIp: "1.1.1.1" })),
    );
    await Bun.sleep(10);
    expect(calls.onChain).toBe(1);
    gate.resolve();

    const settled = await pending;
    const fulfilled = settled.filter((r) => r.status === "fulfilled");
    const rejected = settled.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(3);
    for (const item of rejected) {
      expect(item.reason).toBeInstanceOf(RateLimitExceededError);
    }
    expect(calls.onChain).toBe(1);
    expect(calls.evidence).toBe(1);
    expect(calls.synthesis).toBe(1);
  });

  test("enforces per-IP refresh cooldown across different netuids concurrently (uncached and cached)", async () => {
    {
      const gate = deferred();
      const { generate, calls } = harness({ waitProvider: () => gate.promise });
      const pending = Promise.allSettled([
        generate({ netuid: 64, refresh: true, clientIp: "1.1.1.1" }),
        generate({ netuid: 22, refresh: true, clientIp: "1.1.1.1" }),
      ]);
      await Bun.sleep(10);
      expect(calls.onChain).toBe(1);
      gate.resolve();

      const [r64, r22] = await pending;
      expect(r64.status).toBe("fulfilled");
      expect(r22.status).toBe("rejected");
      if (r22.status === "rejected") {
        expect(r22.reason).toBeInstanceOf(RateLimitExceededError);
        expect((r22.reason as RateLimitExceededError).retryAfterSeconds).toBe(60);
      }
      expect(calls.onChain).toBe(1);
    }

    {
      const gate = deferred();
      let hold = false;
      const { generate, calls, cache } = harness({
        waitProvider: () => (hold ? gate.promise : Promise.resolve()),
      });
      const seed22 = await generate({ netuid: 22, bypassCache: true });
      await cache.set(seed22);
      hold = true;

      const pending = Promise.all([
        generate({ netuid: 64, refresh: true, clientIp: "1.1.1.1" }),
        generate({ netuid: 22, refresh: true, clientIp: "1.1.1.1" }),
      ]);
      await Bun.sleep(10);
      expect(calls.onChain).toBe(2);
      gate.resolve();

      const [r64, r22] = await pending;
      expect(r64.cacheSource).toBe("live");
      expect(r64.rateLimited).toBeUndefined();
      expect(r22.cached).toBe(true);
      expect(r22.rateLimited).toBe(true);
      expect(r22.retryAfterSeconds).toBe(60);
      expect(calls.onChain).toBe(2);
    }
  });

  test("throttles cold-subnet scan bursts per IP while still serving cached subnets", async () => {
    const t = 1_000_000;
    const coldMissLimiter = new IpWindowRateLimiter({
      maxRequests: 3,
      windowSeconds: 60,
      keyPrefix: "cold",
      now: () => t,
    });
    const { generate, calls } = harness({ coldMissLimiter });

    await generate({ netuid: 1, clientIp: "9.9.9.9" });
    expect(calls.onChain).toBe(1);

    await generate({ netuid: 10, clientIp: "1.1.1.1" });
    await generate({ netuid: 11, clientIp: "1.1.1.1" });
    await generate({ netuid: 12, clientIp: "1.1.1.1" });
    expect(calls.onChain).toBe(4);

    const err = await generate({ netuid: 13, clientIp: "1.1.1.1" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RateLimitExceededError);
    expect((err as RateLimitExceededError).retryAfterSeconds).toBeGreaterThan(0);
    expect(calls.onChain).toBe(4);

    const cachedSn1 = await generate({ netuid: 1, clientIp: "1.1.1.1" });
    expect(cachedSn1.cached).toBe(true);
    expect(calls.onChain).toBe(4);
  });

  test("enforces global maxConcurrentLive cap and releases slots on completion", async () => {
    const gate = deferred();
    const { generate, calls } = harness({ maxConcurrentLive: 2, waitProvider: () => gate.promise });

    const p1 = generate({ netuid: 10, clientIp: "10.0.0.1" });
    const p2 = generate({ netuid: 11, clientIp: "10.0.0.2" });
    await Bun.sleep(10);
    expect(calls.onChain).toBe(2);

    const overflowCold = await generate({ netuid: 12, clientIp: "10.0.0.3" }).catch((e: unknown) => e);
    expect(overflowCold).toBeInstanceOf(RateLimitExceededError);
    expect(calls.onChain).toBe(2);

    const overflowRefresh = await generate({ netuid: 13, refresh: true, clientIp: "10.0.0.4" }).catch(
      (e: unknown) => e,
    );
    expect(overflowRefresh).toBeInstanceOf(RateLimitExceededError);
    expect(calls.onChain).toBe(2);

    gate.resolve();
    await Promise.all([p1, p2]);

    const r12 = await generate({ netuid: 12, clientIp: "10.0.0.3" });
    expect(r12.cacheSource).toBe("live");
    const r13 = await generate({ netuid: 13, refresh: true, clientIp: "10.0.0.4" });
    expect(r13.cacheSource).toBe("live");
    expect(calls.onChain).toBe(4);
  });

  test("releases refresh reservation on AllProvidersFailedError so immediate retry succeeds", async () => {
    const allFailRef = { value: true };
    const { generate, calls } = harness({ allFailRef });

    const failed = await generate({ netuid: 64, refresh: true, clientIp: "1.1.1.1" }).catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(AllProvidersFailedError);
    expect(calls.onChain).toBe(1);

    allFailRef.value = false;
    const recovered = await generate({ netuid: 64, refresh: true, clientIp: "1.1.1.1" });
    expect(recovered.cacheSource).toBe("live");
    expect(calls.onChain).toBe(2);
  });

  test("releases refresh reservation when coalesced onto a failing cold miss", async () => {
    const allFailRef = { value: true };
    const gate = deferred();
    const { generate, calls } = harness({
      allFailRef,
      waitProvider: () => gate.promise,
    });

    const cold = generate({ netuid: 64, refresh: false, clientIp: "1.1.1.1" });
    const refresh = generate({ netuid: 64, refresh: true, clientIp: "2.2.2.2" });
    await Bun.sleep(10);
    gate.resolve();

    const [rCold, rRefresh] = await Promise.allSettled([cold, refresh]);
    expect(rCold.status).toBe("rejected");
    expect(rRefresh.status).toBe("rejected");
    expect(calls.onChain).toBe(1);

    allFailRef.value = false;
    const retry = await generate({ netuid: 64, refresh: true, clientIp: "2.2.2.2" });
    expect(retry.cacheSource).toBe("live");
    expect(calls.onChain).toBe(2);
  });

  test("enforces per-IP cooldown across different netuids when clientIp is missing or blank via unknown bucket", async () => {
    const { generate, calls, advance } = harness();

    const r64 = await generate({ netuid: 64, refresh: true });
    expect(r64.cacheSource).toBe("live");
    expect(calls.onChain).toBe(1);

    advance(10_000);

    const errMissing = await generate({ netuid: 22, refresh: true }).catch((e: unknown) => e);
    expect(errMissing).toBeInstanceOf(RateLimitExceededError);
    expect((errMissing as RateLimitExceededError).retryAfterSeconds).toBe(50);

    const errBlank = await generate({ netuid: 23, refresh: true, clientIp: "   " }).catch((e: unknown) => e);
    expect(errBlank).toBeInstanceOf(RateLimitExceededError);
    expect((errBlank as RateLimitExceededError).retryAfterSeconds).toBe(50);
    expect(calls.onChain).toBe(1);

    advance(51_000);
    const r22 = await generate({ netuid: 22, refresh: true });
    expect(r22.cacheSource).toBe("live");
    expect(calls.onChain).toBe(2);
  });
});
