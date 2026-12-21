import { runUpstashCommand, runUpstashPipeline, type UpstashConfig } from "./upstash.js";

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
  reservedAt?: number;
}

export interface ForceRefreshRateLimiterOptions {
  cooldownSeconds: number;
  ipCooldownSeconds?: number;
  failClosedOnRedisError?: boolean;
  now?: () => number;
  redis?: UpstashConfig;
}

export interface IpWindowRateLimiterOptions {
  maxRequests: number;
  windowSeconds: number;
  keyPrefix: string;
  now?: () => number;
  redis?: UpstashConfig;
}

const MAX_IP_ENTRIES = 1000;
const netuidKey = (netuid: number) => `taoradar:rl:netuid:${netuid}`;
const ipKey = (ip: string) => `taoradar:rl:ip:${ip}`;

function parseActiveTimestamp(raw: unknown, windowMs: number, now: number): number | undefined {
  if (typeof raw !== "string" || raw === "") return undefined;
  const ts = Number(raw);
  return Number.isFinite(ts) && ts + windowMs > now ? ts : undefined;
}

function pruneBoundedMap<K, V>(
  map: Map<K, V>,
  isExpired: (value: V) => boolean,
  maxEntries = MAX_IP_ENTRIES,
): void {
  if (map.size < maxEntries) return;
  for (const [key, value] of map) {
    if (isExpired(value)) map.delete(key);
  }
  while (map.size >= maxEntries) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

async function sendUpstashCommands(
  redis: UpstashConfig | undefined,
  commands: string[][],
): Promise<unknown[] | undefined> {
  if (!redis || commands.length === 0) return undefined;
  if (commands.length === 1) {
    const result = await runUpstashCommand(redis, commands[0]!);
    return result === undefined ? undefined : [result];
  }
  return runUpstashPipeline(redis, commands);
}

interface ReservationSlot<K> {
  store: Map<K, number>;
  key: K;
  redisKey: string;
  windowMs: number;
  result: unknown;
}

export class ForceRefreshRateLimiter {
  private readonly lastByNetuid = new Map<number, number>();
  private readonly lastByIp = new Map<string, number>();
  private readonly cooldownMs: number;
  private readonly ipCooldownMs: number;
  private readonly failClosedOnRedisError: boolean;
  private readonly now: () => number;
  private readonly redis?: UpstashConfig;

  constructor(options: ForceRefreshRateLimiterOptions) {
    this.cooldownMs = options.cooldownSeconds * 1000;
    this.ipCooldownMs = (options.ipCooldownSeconds ?? Math.min(options.cooldownSeconds, 60)) * 1000;
    this.failClosedOnRedisError = options.failClosedOnRedisError ?? false;
    this.now = options.now ?? Date.now;
    this.redis = options.redis;
  }

  async record(netuid: number): Promise<void> {
    const now = this.now();
    this.lastByNetuid.set(netuid, now);
    await runUpstashCommand(this.redis, [
      "SET",
      netuidKey(netuid),
      String(now),
      "EX",
      String(Math.max(1, Math.ceil(this.cooldownMs / 1000))),
    ]);
  }

  async tryReserve(netuid: number, clientIp?: string): Promise<RateLimitDecision> {
    const now = this.now();
    const ip = clientIp?.trim() || undefined;

    let remainingMs = 0;
    const localNetuid = this.lastByNetuid.get(netuid);
    if (localNetuid !== undefined && localNetuid + this.cooldownMs > now) {
      remainingMs = Math.max(remainingMs, localNetuid + this.cooldownMs - now);
    }
    if (ip) {
      const localIp = this.lastByIp.get(ip);
      if (localIp !== undefined && localIp + this.ipCooldownMs > now) {
        remainingMs = Math.max(remainingMs, localIp + this.ipCooldownMs - now);
      }
    }
    if (remainingMs > 0) {
      return { allowed: false, retryAfterSeconds: Math.ceil(remainingMs / 1000) };
    }

    this.lastByNetuid.set(netuid, now);
    if (ip) {
      this.touchIp(ip, now);
    }

    if (!this.redis) {
      return { allowed: true, retryAfterSeconds: 0, reservedAt: now };
    }

    const netuidRedisKey = netuidKey(netuid);
    const netuidTtl = Math.max(1, Math.ceil(this.cooldownMs / 1000));
    const commands: string[][] = [["SET", netuidRedisKey, String(now), "NX", "EX", String(netuidTtl)]];
    const ipRedisKey = ip ? ipKey(ip) : undefined;
    if (ipRedisKey) {
      const ipTtl = Math.max(1, Math.ceil(this.ipCooldownMs / 1000));
      commands.push(["SET", ipRedisKey, String(now), "NX", "EX", String(ipTtl)]);
    }

    const results = await sendUpstashCommands(this.redis, commands);
    if (!results) {
      if (this.failClosedOnRedisError) {
        if (this.lastByNetuid.get(netuid) === now) this.lastByNetuid.delete(netuid);
        if (ip && this.lastByIp.get(ip) === now) this.lastByIp.delete(ip);
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.min(60, Math.ceil(this.ipCooldownMs / 1000))),
        };
      }
      return { allowed: true, retryAfterSeconds: 0, reservedAt: now };
    }

    const slots: ReservationSlot<number | string>[] = [
      {
        store: this.lastByNetuid as Map<number | string, number>,
        key: netuid,
        redisKey: netuidRedisKey,
        windowMs: this.cooldownMs,
        result: results[0],
      },
    ];
    if (ip && ipRedisKey) {
      slots.push({
        store: this.lastByIp as Map<number | string, number>,
        key: ip,
        redisKey: ipRedisKey,
        windowMs: this.ipCooldownMs,
        result: results[1],
      });
    }

    if (slots.every((slot) => slot.result !== null)) {
      return { allowed: true, retryAfterSeconds: 0, reservedAt: now };
    }

    const delKeys: string[] = [];
    const contestedSlots: ReservationSlot<number | string>[] = [];
    for (const slot of slots) {
      if (slot.result === null) {
        contestedSlots.push(slot);
      } else {
        if (slot.store.get(slot.key) === now) slot.store.delete(slot.key);
        if (slot.result === "OK") delKeys.push(slot.redisKey);
      }
    }

    const settleCommands: string[][] = [];
    if (delKeys.length > 0) settleCommands.push(["DEL", ...delKeys]);
    const getStartIdx = settleCommands.length;
    for (const slot of contestedSlots) {
      settleCommands.push(["GET", slot.redisKey]);
    }

    const settled = await sendUpstashCommands(this.redis, settleCommands);
    let conflictMs = 0;
    contestedSlots.forEach((slot, idx) => {
      const raw = settled?.[getStartIdx + idx];
      const remote = parseActiveTimestamp(raw, slot.windowMs, now);
      if (remote !== undefined) {
        if (slot.store.get(slot.key) === now) slot.store.set(slot.key, remote);
        conflictMs = Math.max(conflictMs, remote + slot.windowMs - now);
      } else {
        if (slot.store.get(slot.key) === now) slot.store.delete(slot.key);
        conflictMs = Math.max(conflictMs, slot.windowMs);
      }
    });

    return { allowed: false, retryAfterSeconds: Math.ceil(conflictMs / 1000) };
  }

  async release(netuid: number, clientIp?: string, reservedAt?: number): Promise<void> {
    const now = this.now();
    const ip = clientIp?.trim() || undefined;
    const keysToDelete: string[] = [];

    if (reservedAt === undefined || this.lastByNetuid.get(netuid) === reservedAt) {
      this.lastByNetuid.delete(netuid);
      if (reservedAt === undefined || reservedAt + this.cooldownMs > now) {
        keysToDelete.push(netuidKey(netuid));
      }
    }

    if (ip && (reservedAt === undefined || this.lastByIp.get(ip) === reservedAt)) {
      this.lastByIp.delete(ip);
      if (reservedAt === undefined || reservedAt + this.ipCooldownMs > now) {
        keysToDelete.push(ipKey(ip));
      }
    }

    if (!this.redis || keysToDelete.length === 0) return;
    await runUpstashCommand(this.redis, ["DEL", ...keysToDelete]);
  }

  private touchIp(ip: string, now: number): void {
    if (this.lastByIp.has(ip)) {
      this.lastByIp.delete(ip);
    } else {
      pruneBoundedMap(this.lastByIp, (ts) => ts + this.ipCooldownMs <= now);
    }
    this.lastByIp.set(ip, now);
  }
}

export class IpWindowRateLimiter {
  private readonly buckets = new Map<string, { windowId: number; count: number }>();
  private readonly maxRequests: number;
  private readonly windowSeconds: number;
  private readonly windowMs: number;
  private readonly keyPrefix: string;
  private readonly now: () => number;
  private readonly redis?: UpstashConfig;

  constructor(options: IpWindowRateLimiterOptions) {
    this.maxRequests = options.maxRequests;
    this.windowSeconds = options.windowSeconds;
    this.windowMs = options.windowSeconds * 1000;
    this.keyPrefix = options.keyPrefix;
    this.now = options.now ?? Date.now;
    this.redis = options.redis;
  }

  async consume(clientIp?: string): Promise<RateLimitDecision> {
    const now = this.now();
    const ip = clientIp?.trim() || "unknown";
    const windowId = Math.floor(now / this.windowMs);
    const retryAfterSeconds = Math.max(1, Math.ceil(((windowId + 1) * this.windowMs - now) / 1000));

    const existing = this.buckets.get(ip);
    let count: number;
    if (existing && existing.windowId === windowId) {
      count = existing.count + 1;
      this.buckets.delete(ip);
      this.buckets.set(ip, { windowId, count });
    } else {
      pruneBoundedMap(this.buckets, (entry) => entry.windowId < windowId);
      count = 1;
      this.buckets.set(ip, { windowId, count });
    }

    if (count > this.maxRequests) {
      return { allowed: false, retryAfterSeconds };
    }

    if (this.redis) {
      const redisKey = `taoradar:rl:${this.keyPrefix}:${ip}:${windowId}`;
      const results = await runUpstashPipeline(this.redis, [
        ["INCR", redisKey],
        ["EXPIRE", redisKey, String(this.windowSeconds + 1)],
      ]);
      const rawCount = results?.[0];
      const remoteCount =
        typeof rawCount === "number"
          ? rawCount
          : typeof rawCount === "string" && rawCount !== ""
            ? Number(rawCount)
            : NaN;
      if (Number.isFinite(remoteCount) && remoteCount > this.maxRequests) {
        const current = this.buckets.get(ip);
        if (current && current.windowId === windowId) {
          current.count = Math.max(current.count, remoteCount);
        }
        return { allowed: false, retryAfterSeconds };
      }
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }
}
