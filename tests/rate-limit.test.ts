import { describe, expect, test } from "bun:test";
import { ForceRefreshRateLimiter, IpWindowRateLimiter } from "../server/rate-limit";
import type { UpstashConfig } from "../server/upstash";

function createMockUpstashRedis(options: { yieldTick?: boolean; now?: () => number } = {}) {
  const store = new Map<string, string>();
  const expiresAt = new Map<string, number>();
  const commandsLog: string[][] = [];

  const evictIfExpired = (key: string) => {
    const exp = expiresAt.get(key);
    if (exp !== undefined && options.now && options.now() >= exp) {
      store.delete(key);
      expiresAt.delete(key);
    }
  };

  const execCommand = (cmd: string[]): unknown => {
    commandsLog.push(cmd);
    const op = cmd[0];
    if (op === "GET") {
      evictIfExpired(cmd[1]!);
      return store.get(cmd[1]!) ?? null;
    }
    if (op === "SET") {
      const key = cmd[1]!;
      const value = cmd[2]!;
      evictIfExpired(key);
      const isNx = cmd.includes("NX");
      if (isNx && store.has(key)) return null;
      store.set(key, value);
      const exIdx = cmd.indexOf("EX");
      if (exIdx !== -1 && options.now) {
        expiresAt.set(key, options.now() + Number(cmd[exIdx + 1]) * 1000);
      } else {
        expiresAt.delete(key);
      }
      return "OK";
    }
    if (op === "DEL") {
      let deleted = 0;
      for (const key of cmd.slice(1)) {
        expiresAt.delete(key);
        if (store.delete(key)) deleted++;
      }
      return deleted;
    }
    if (op === "INCR") {
      const key = cmd[1]!;
      evictIfExpired(key);
      const next = Number(store.get(key) ?? "0") + 1;
      store.set(key, String(next));
      return next;
    }
    if (op === "EXPIRE") {
      if (options.now) {
        expiresAt.set(cmd[1]!, options.now() + Number(cmd[2]) * 1000);
      }
      return 1;
    }
    return "OK";
  };

  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    if (options.yieldTick) await Promise.resolve();
    const parsed = JSON.parse(String(init?.body)) as unknown;
    if (String(url).endsWith("/pipeline")) {
      const cmds = parsed as string[][];
      return Response.json(cmds.map((cmd) => ({ result: execCommand(cmd) })));
    }
    return Response.json({ result: execCommand(parsed as string[]) });
  }) as unknown as typeof fetch;

  const redis: UpstashConfig = {
    url: "https://redis.example.upstash.io",
    token: "tok",
    fetchImpl,
  };

  return { redis, store, commandsLog };
}

describe("ForceRefreshRateLimiter", () => {
  test("per-netuid cooldown blocks repeats, then allows after cooldown", async () => {
    let t = 0;
    const rl = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 1,
      now: () => t,
    });
    const first = await rl.tryReserve(64, "1.1.1.1");
    expect(first).toEqual({ allowed: true, retryAfterSeconds: 0, reservedAt: 0 });

    t += 10_000;
    expect(await rl.tryReserve(64, "2.2.2.2")).toEqual({ allowed: false, retryAfterSeconds: 3590 });

    t += 3_590_000;
    expect((await rl.tryReserve(64, "2.2.2.2")).allowed).toBe(true);
  });

  test("expired local netuid timestamp does not shadow a fresher Redis cooldown", async () => {
    let t = 0;
    const mock = createMockUpstashRedis();
    const rl = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 1,
      now: () => t,
      redis: mock.redis,
    });

    await rl.record(64);
    mock.store.set("taoradar:rl:netuid:64", String(4_000_000));
    t = 4_010_000;

    expect(await rl.tryReserve(64)).toEqual({ allowed: false, retryAfterSeconds: 3590 });
  });

  test("concurrent tryReserve on same netuid short-circuits locally before Redis without poisoning second IP", async () => {
    const mock = createMockUpstashRedis({ yieldTick: true });
    const rl = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      now: () => 1_000,
      redis: mock.redis,
    });

    const [first, second] = await Promise.all([
      rl.tryReserve(64, "1.1.1.1"),
      rl.tryReserve(64, "2.2.2.2"),
    ]);

    expect([first, second].filter((d) => d.allowed)).toHaveLength(1);
    expect([first, second].filter((d) => !d.allowed)).toEqual([{ allowed: false, retryAfterSeconds: 3600 }]);
    expect(mock.commandsLog).toHaveLength(2);
    expect((await rl.tryReserve(22, "2.2.2.2")).allowed).toBe(true);
  });

  test("concurrent tryReserve from same IP across different netuids short-circuits locally before Redis", async () => {
    const mock = createMockUpstashRedis({ yieldTick: true });
    const rl = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      now: () => 5_000,
      redis: mock.redis,
    });

    const [first, second] = await Promise.all([
      rl.tryReserve(64, "1.1.1.1"),
      rl.tryReserve(22, "1.1.1.1"),
    ]);

    expect([first, second].filter((d) => d.allowed)).toHaveLength(1);
    expect([first, second].filter((d) => !d.allowed)).toEqual([{ allowed: false, retryAfterSeconds: 60 }]);
    expect(mock.commandsLog).toHaveLength(2);
    expect((await rl.tryReserve(22, "2.2.2.2")).allowed).toBe(true);
  });

  test("concurrent tryReserve stays mutually exclusive even when Redis yields and fails", async () => {
    const fetchImpl = (async () => {
      await Promise.resolve();
      throw new Error("redis down");
    }) as unknown as typeof fetch;
    const rl = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      now: () => 2_000,
      redis: { url: "https://redis.example.upstash.io", token: "tok", fetchImpl },
    });

    const [a, b] = await Promise.all([rl.tryReserve(64, "1.1.1.1"), rl.tryReserve(64, "2.2.2.2")]);
    expect([a, b].filter((d) => d.allowed)).toHaveLength(1);
    expect([a, b].filter((d) => !d.allowed)).toHaveLength(1);

    const [c, d] = await Promise.all([rl.tryReserve(22, "3.3.3.3"), rl.tryReserve(23, "3.3.3.3")]);
    expect([c, d].filter((x) => x.allowed)).toHaveLength(1);
    expect([c, d].filter((x) => !x.allowed)).toHaveLength(1);
  });

  test("cross-instance Redis SET NX EX conflict rolls back newly acquired netuid key in Redis and locally", async () => {
    const mock = createMockUpstashRedis();
    const instanceA = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      now: () => 10_000,
      redis: mock.redis,
    });
    const instanceB = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      now: () => 20_000,
      redis: mock.redis,
    });
    const instanceC = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      now: () => 25_000,
      redis: mock.redis,
    });

    expect((await instanceA.tryReserve(64, "1.1.1.1")).allowed).toBe(true);

    const conflict = await instanceB.tryReserve(22, "1.1.1.1");
    expect(conflict).toEqual({ allowed: false, retryAfterSeconds: 50 });

    expect(mock.store.has("taoradar:rl:netuid:22")).toBe(false);
    expect(mock.store.get("taoradar:rl:ip:1.1.1.1")).toBe("10000");

    expect((await instanceC.tryReserve(22, "2.2.2.2")).allowed).toBe(true);
    await instanceC.release(22, "2.2.2.2");
    expect((await instanceB.tryReserve(22, "3.3.3.3")).allowed).toBe(true);
  });

  test("cross-instance Redis SET NX EX conflict rolls back newly acquired IP key in Redis and locally", async () => {
    const mock = createMockUpstashRedis();
    const instanceA = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      now: () => 10_000,
      redis: mock.redis,
    });
    const instanceB = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      now: () => 20_000,
      redis: mock.redis,
    });
    const instanceC = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      now: () => 25_000,
      redis: mock.redis,
    });

    expect((await instanceA.tryReserve(64, "1.1.1.1")).allowed).toBe(true);

    const conflict = await instanceB.tryReserve(64, "2.2.2.2");
    expect(conflict).toEqual({ allowed: false, retryAfterSeconds: 3590 });

    expect(mock.store.has("taoradar:rl:ip:2.2.2.2")).toBe(false);
    expect(mock.store.get("taoradar:rl:netuid:64")).toBe("10000");

    expect((await instanceC.tryReserve(22, "2.2.2.2")).allowed).toBe(true);
    await instanceC.release(22, "2.2.2.2");
    expect((await instanceB.tryReserve(23, "2.2.2.2")).allowed).toBe(true);
  });

  test("tryReserve fails closed when failClosedOnRedisError is enabled and degrades locally when disabled", async () => {
    const failingFetch = (async () => {
      throw new Error("redis unreachable");
    }) as unknown as typeof fetch;
    const redis: UpstashConfig = { url: "https://redis.example.upstash.io", token: "tok", fetchImpl: failingFetch };

    const failOpenRl = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      failClosedOnRedisError: false,
      now: () => 1_000,
      redis,
    });
    expect((await failOpenRl.tryReserve(64, "1.1.1.1")).allowed).toBe(true);
    expect((await failOpenRl.tryReserve(64, "2.2.2.2")).allowed).toBe(false);

    const failClosedRl = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      failClosedOnRedisError: true,
      now: () => 1_000,
      redis,
    });
    expect(await failClosedRl.tryReserve(64, "1.1.1.1")).toEqual({ allowed: false, retryAfterSeconds: 60 });
    expect(await failClosedRl.tryReserve(64, "1.1.1.1")).toEqual({ allowed: false, retryAfterSeconds: 60 });
  });

  test("release honors reservedAt so a stale release never deletes a newer active reservation", async () => {
    let t = 1_000;
    const mock = createMockUpstashRedis({ now: () => t });
    const rl = new ForceRefreshRateLimiter({
      cooldownSeconds: 3600,
      ipCooldownSeconds: 60,
      now: () => t,
      redis: mock.redis,
    });

    const first = await rl.tryReserve(64, "1.1.1.1");
    expect(first.allowed).toBe(true);
    expect(first.reservedAt).toBe(1_000);

    t += 61_000;
    const second = await rl.tryReserve(22, "1.1.1.1");
    expect(second.allowed).toBe(true);
    expect(second.reservedAt).toBe(62_000);

    await rl.release(64, "1.1.1.1", first.reservedAt);
    expect(mock.store.has("taoradar:rl:netuid:64")).toBe(false);
    expect(mock.store.get("taoradar:rl:ip:1.1.1.1")).toBe("62000");
    expect((await rl.tryReserve(23, "1.1.1.1")).allowed).toBe(false);

    await rl.release(22, "1.1.1.1", second.reservedAt);
    expect(mock.store.has("taoradar:rl:netuid:22")).toBe(false);
    expect(mock.store.has("taoradar:rl:ip:1.1.1.1")).toBe(false);
    expect((await rl.tryReserve(23, "1.1.1.1")).allowed).toBe(true);
  });
});

describe("IpWindowRateLimiter", () => {
  test("allows up to maxRequests within window, blocks (maxRequests + 1)th, and resets on next window", async () => {
    let t = 60_000;
    const limiter = new IpWindowRateLimiter({
      maxRequests: 3,
      windowSeconds: 60,
      keyPrefix: "cold",
      now: () => t,
    });

    expect(await limiter.consume("1.2.3.4")).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(await limiter.consume("1.2.3.4")).toEqual({ allowed: true, retryAfterSeconds: 0 });
    t += 15_000;
    expect(await limiter.consume("1.2.3.4")).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(await limiter.consume("1.2.3.4")).toEqual({ allowed: false, retryAfterSeconds: 45 });
    expect(await limiter.consume("5.6.7.8")).toEqual({ allowed: true, retryAfterSeconds: 0 });

    t = 120_000;
    expect(await limiter.consume("1.2.3.4")).toEqual({ allowed: true, retryAfterSeconds: 0 });
  });

  test("normalizes missing or blank IP to 'unknown' bucket so missing IP never bypasses limit", async () => {
    const limiter = new IpWindowRateLimiter({
      maxRequests: 2,
      windowSeconds: 60,
      keyPrefix: "feedback",
      now: () => 120_000,
    });

    expect((await limiter.consume(undefined)).allowed).toBe(true);
    expect((await limiter.consume("   ")).allowed).toBe(true);
    const blocked = await limiter.consume("");
    expect(blocked).toEqual({ allowed: false, retryAfterSeconds: 60 });
  });

  test("concurrent consume calls in same tick short-circuit locally before hitting Redis", async () => {
    const mock = createMockUpstashRedis({ yieldTick: true });
    const limiter = new IpWindowRateLimiter({
      maxRequests: 2,
      windowSeconds: 60,
      keyPrefix: "cold",
      now: () => 60_000,
      redis: mock.redis,
    });

    const results = await Promise.all([
      limiter.consume("9.9.9.9"),
      limiter.consume("9.9.9.9"),
      limiter.consume("9.9.9.9"),
    ]);

    expect(results.filter((r) => r.allowed)).toHaveLength(2);
    expect(results.filter((r) => !r.allowed)).toEqual([{ allowed: false, retryAfterSeconds: 60 }]);
    expect(mock.commandsLog).toHaveLength(4);
  });

  test("coordinates window quota via Redis INCR/EXPIRE pipeline across instances", async () => {
    let t = 60_000;
    const mock = createMockUpstashRedis({ now: () => t });
    const instanceA = new IpWindowRateLimiter({
      maxRequests: 2,
      windowSeconds: 60,
      keyPrefix: "feedback",
      now: () => t,
      redis: mock.redis,
    });
    const instanceB = new IpWindowRateLimiter({
      maxRequests: 2,
      windowSeconds: 60,
      keyPrefix: "feedback",
      now: () => t,
      redis: mock.redis,
    });

    expect((await instanceA.consume("203.0.113.9")).allowed).toBe(true);
    t = 70_000;
    expect((await instanceB.consume("203.0.113.9")).allowed).toBe(true);

    const blocked = await instanceA.consume("203.0.113.9");
    expect(blocked).toEqual({ allowed: false, retryAfterSeconds: 50 });

    const commandCountBefore = mock.commandsLog.length;
    expect(await instanceA.consume("203.0.113.9")).toEqual({ allowed: false, retryAfterSeconds: 50 });
    expect(mock.commandsLog.length).toBe(commandCountBefore);
  });
});
