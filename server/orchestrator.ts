import {
  StrictNetuidSchema,
  SubnetDueDiligenceReportSchema,
  type ProviderExecutionMeta,
  type SubnetDueDiligenceReport,
} from "../shared/schema.js";
import { ReportCache } from "./cache.js";
import { getConfig, type ServerConfig } from "./config.js";
import { getSubnetDirectoryItem, resolveSubnetName } from "./data/subnet-directory.js";
import { createSubtensorProvider } from "./providers/onchain-subtensor.js";
import { createTaostatsProvider } from "./providers/onchain-taostats.js";
import { createThirdSubnetProvider } from "./providers/sn-third-optional.js";
import { createDesearchEvidenceProvider } from "./providers/sn22-desearch.js";
import { createChutesSynthesisProvider } from "./providers/sn64-chutes.js";
import type {
  EvidenceProvider,
  OnChainProvider,
  SynthesisProvider,
  ThirdSubnetProvider,
} from "./providers/types.js";
import { ForceRefreshRateLimiter, IpWindowRateLimiter } from "./rate-limit.js";
import { calculateRiskAssessment } from "./risk-engine.js";
import { toUpstashConfig } from "./upstash.js";

export class InvalidNetuidError extends Error {
  constructor(netuid: unknown) {
    super(`Invalid netuid: ${String(netuid)} (expected integer 1..256)`);
    this.name = "InvalidNetuidError";
  }
}

export class AllProvidersFailedError extends Error {
  constructor(
    public readonly providerMeta: ProviderExecutionMeta[],
    public readonly warnings: string[],
  ) {
    super("All data providers failed and no cached report is available");
    this.name = "AllProvidersFailedError";
  }
}

export class RateLimitExceededError extends Error {
  constructor(
    public readonly retryAfterSeconds: number,
    message = "Rate limit exceeded; please retry shortly",
  ) {
    super(message);
    this.name = "RateLimitExceededError";
  }
}

export interface OrchestratorDeps {
  config?: ServerConfig;
  cache?: ReportCache;
  rateLimiter?: ForceRefreshRateLimiter;
  coldMissLimiter?: IpWindowRateLimiter;
  maxConcurrentLive?: number;
  onChainProvider?: OnChainProvider;
  evidenceProvider?: EvidenceProvider;
  synthesisProvider?: SynthesisProvider;
  thirdSubnetProvider?: ThirdSubnetProvider;
}

export interface GenerateReportOptions {
  netuid: number;
  refresh?: boolean;
  bypassCache?: boolean;
  clientIp?: string;
}

interface InFlightEntry {
  promise: Promise<SubnetDueDiligenceReport>;
  isRefresh: boolean;
}

export function createReportOrchestrator(deps: OrchestratorDeps = {}) {
  const config = deps.config ?? getConfig();
  const upstash = toUpstashConfig(config);
  const cache = deps.cache ?? new ReportCache({ config });
  const rateLimiter =
    deps.rateLimiter ??
    new ForceRefreshRateLimiter({
      cooldownSeconds: config.forceRefreshCooldownSeconds,
      failClosedOnRedisError: config.isVercel,
      redis: upstash,
    });
  const coldMissLimiter =
    deps.coldMissLimiter ??
    new IpWindowRateLimiter({
      maxRequests: 5,
      windowSeconds: 60,
      keyPrefix: "cold",
      redis: upstash,
    });
  const rawMaxConcurrent = deps.maxConcurrentLive ?? 4;
  const maxConcurrentLive = Number.isFinite(rawMaxConcurrent)
    ? Math.max(1, Math.floor(rawMaxConcurrent))
    : 4;

  const onChainProvider = deps.onChainProvider ?? createSubtensorProvider({ config });
  const evidenceProvider = deps.evidenceProvider ?? createDesearchEvidenceProvider({ config });
  const synthesisProvider = deps.synthesisProvider ?? createChutesSynthesisProvider({ config });
  const thirdSubnetProvider = deps.thirdSubnetProvider ?? createThirdSubnetProvider({ config });
  const taostatsProvider = createTaostatsProvider({ config });

  const inFlight = new Map<number, InFlightEntry>();
  const cacheGetsInFlight = new Map<number, Promise<SubnetDueDiligenceReport | null>>();
  let activeLiveCount = 0;

  async function coalescedCacheGet(netuid: number): Promise<SubnetDueDiligenceReport | null> {
    const existing = cacheGetsInFlight.get(netuid);
    if (existing) return existing;
    const pending = cache.get(netuid).finally(() => {
      if (cacheGetsInFlight.get(netuid) === pending) {
        cacheGetsInFlight.delete(netuid);
      }
    });
    cacheGetsInFlight.set(netuid, pending);
    return pending;
  }

  async function executeLivePipeline(
    netuid: number,
    options: { bypassCache: boolean; refresh: boolean; ipKey?: string; reservedAt?: number },
  ): Promise<SubnetDueDiligenceReport> {
    let reservationReleased = false;
    const releaseReservationIfNeeded = async () => {
      if (options.refresh && options.ipKey && !reservationReleased) {
        reservationReleased = true;
        await rateLimiter.release(netuid, options.ipKey, options.reservedAt);
      }
    };

    try {
      const directoryItem = getSubnetDirectoryItem(netuid);
      const initialName = resolveSubnetName(netuid);

      const [onChainResult, evidenceResult, thirdResult, taostatsResult] = await Promise.all([
        onChainProvider({ netuid }),
        evidenceProvider({ netuid, subnetName: initialName, officialWebsiteHint: directoryItem?.website }),
        thirdSubnetProvider({ netuid, subnetName: initialName }),
        taostatsProvider({ netuid }),
      ]);

      const onChain = onChainResult.metrics ?? taostatsResult.metrics;
      const evidence =
        evidenceResult.bundle && thirdResult.extraSignals.length > 0
          ? {
              ...evidenceResult.bundle,
              socialSignals: [...evidenceResult.bundle.socialSignals, ...thirdResult.extraSignals],
            }
          : evidenceResult.bundle;
      const subnetName = resolveSubnetName(netuid, onChain?.subnetName);

      const synthesisResult = await synthesisProvider({ netuid, subnetName, onChain, evidence });
      const synthesis = synthesisResult.synthesis;

      const providerMeta = [
        onChainResult.meta,
        taostatsResult.meta,
        evidenceResult.meta,
        synthesisResult.meta,
        thirdResult.meta,
      ];
      const warnings = [
        ...onChainResult.warnings,
        ...taostatsResult.warnings,
        ...evidenceResult.warnings,
        ...synthesisResult.warnings,
        ...thirdResult.warnings,
      ];

      if (!onChain && !evidence && !synthesis) {
        const [, fallback] = await Promise.all([
          releaseReservationIfNeeded(),
          options.bypassCache ? Promise.resolve(null) : cache.get(netuid),
        ]);
        if (fallback) return { ...fallback, warnings: [...fallback.warnings, ...warnings] };
        throw new AllProvidersFailedError(providerMeta, warnings);
      }

      const risk = calculateRiskAssessment({ onChain, evidence, synthesis });
      const subnetsUsed = providerMeta
        .filter((m) => m.status === "ok" && (m.id === "SN22-Desearch" || m.id === "SN64-Chutes" || m.id === "SN-Third"))
        .map((m) => m.id);

      const report = SubnetDueDiligenceReportSchema.parse({
        netuid,
        subnetName,
        generatedAt: new Date().toISOString(),
        cached: false,
        cacheSource: "live",
        subnetsUsed,
        providerMeta,
        warnings,
        risk,
        onChain,
        evidence,
        synthesis,
      } satisfies SubnetDueDiligenceReport);

      if (!options.bypassCache) {
        if (options.refresh) {
          await cache.set(report);
        } else {
          await Promise.all([cache.set(report), rateLimiter.record(netuid)]);
        }
      }
      return report;
    } catch (error) {
      await releaseReservationIfNeeded().catch(() => {});
      throw error;
    }
  }

  async function launchCoalescedLive(
    netuid: number,
    options: { refresh: boolean; ipKey?: string; reservedAt?: number },
  ): Promise<SubnetDueDiligenceReport> {
    const existing = inFlight.get(netuid);
    if (existing) {
      try {
        return await existing.promise;
      } catch (error) {
        if (options.refresh && options.ipKey && !existing.isRefresh) {
          await rateLimiter.release(netuid, options.ipKey, options.reservedAt).catch(() => {});
        }
        throw error;
      }
    }

    if (activeLiveCount >= maxConcurrentLive) {
      if (options.refresh && options.ipKey) {
        await rateLimiter.release(netuid, options.ipKey, options.reservedAt);
      }
      throw new RateLimitExceededError(5, "Too many concurrent live subnet reports in progress; please retry shortly");
    }

    activeLiveCount++;
    const livePromise = executeLivePipeline(netuid, {
      bypassCache: false,
      refresh: options.refresh,
      ipKey: options.ipKey,
      reservedAt: options.reservedAt,
    });
    const entry: InFlightEntry = { promise: livePromise, isRefresh: options.refresh };
    inFlight.set(netuid, entry);
    try {
      return await livePromise;
    } finally {
      if (inFlight.get(netuid) === entry) {
        inFlight.delete(netuid);
      }
      activeLiveCount--;
    }
  }

  return async function generate(options: GenerateReportOptions): Promise<SubnetDueDiligenceReport> {
    const { netuid, refresh = false, bypassCache = false, clientIp } = options;
    if (!StrictNetuidSchema.safeParse(netuid).success) throw new InvalidNetuidError(netuid);

    if (bypassCache) {
      return executeLivePipeline(netuid, { bypassCache: true, refresh: false });
    }

    if (!refresh) {
      const cached = await coalescedCacheGet(netuid);
      if (cached) return cached;

      const pending = inFlight.get(netuid);
      if (pending) return await pending.promise;

      const coldDecision = await coldMissLimiter.consume(clientIp);
      if (!coldDecision.allowed) {
        throw new RateLimitExceededError(
          coldDecision.retryAfterSeconds,
          "Too many uncached subnet requests from this IP; please retry shortly",
        );
      }

      return launchCoalescedLive(netuid, { refresh: false });
    }

    const pending = inFlight.get(netuid);
    if (pending) return await pending.promise;

    const ipKey = clientIp?.trim() || "unknown";
    const decision = await rateLimiter.tryReserve(netuid, ipKey);
    if (!decision.allowed) {
      const cached = await cache.get(netuid);
      if (cached) return { ...cached, rateLimited: true, retryAfterSeconds: decision.retryAfterSeconds };
      throw new RateLimitExceededError(
        decision.retryAfterSeconds,
        "Refresh cooldown active and no cached report is available",
      );
    }

    return launchCoalescedLive(netuid, { refresh: true, ipKey, reservedAt: decision.reservedAt });
  };
}

export async function generateDueDiligenceReport(
  options: GenerateReportOptions,
  deps?: OrchestratorDeps,
): Promise<SubnetDueDiligenceReport> {
  return createReportOrchestrator(deps)(options);
}
