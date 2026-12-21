import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getConfig } from "../server/config";
import { FeedbackStore } from "../server/feedback";
import { createHttpHandlers } from "../server/http-handlers";
import {
  AllProvidersFailedError,
  RateLimitExceededError,
  type GenerateReportOptions,
} from "../server/orchestrator";
import { IpWindowRateLimiter } from "../server/rate-limit";
import {
  FeedbackResponseSchema,
  HealthResponseSchema,
  SubnetDueDiligenceReportSchema,
  SubnetsResponseSchema,
  type SubnetDueDiligenceReport,
} from "../shared/schema";

const sampleReport = (netuid: number, over: Partial<SubnetDueDiligenceReport> = {}): SubnetDueDiligenceReport => ({
  netuid,
  subnetName: "Chutes",
  generatedAt: "2026-12-11T00:00:00.000Z",
  cached: false,
  cacheSource: "live",
  subnetsUsed: [],
  providerMeta: [],
  warnings: [],
  risk: { score: 50, level: "MEDIUM", breakdown: [] },
  onChain: null,
  evidence: null,
  synthesis: null,
  ...over,
});

function setup(
  options: {
    generate?: (o: GenerateReportOptions) => Promise<SubnetDueDiligenceReport>;
    env?: Record<string, string | undefined>;
    feedbackLimiter?: IpWindowRateLimiter;
  } = {},
) {
  const generateFn = options.generate ?? (async (o: GenerateReportOptions) => sampleReport(o.netuid));
  const config = getConfig({ VERCEL: "1", ...options.env });
  const received: GenerateReportOptions[] = [];
  const handlers = createHttpHandlers({
    config,
    generate: async (o) => {
      received.push(o);
      return generateFn(o);
    },
    feedbackStore: new FeedbackStore({ config }),
    feedbackLimiter: options.feedbackLimiter,
  });
  return { handlers, received };
}

const get = (path: string, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${path}`, { headers });
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/feedback", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("GET /api/subnets", () => {
  test("returns the directory and prewarmed netuids", async () => {
    const res = await setup().handlers.handleSubnets(get("/api/subnets"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = SubnetsResponseSchema.parse(await res.json());
    expect(body.prewarmedNetuids).toEqual([64, 22, 50, 8, 4]);
    expect(body.subnets.find((s) => s.netuid === 64)?.name).toBe("Chutes");
  });
});

describe("GET /api/health", () => {
  test("reports booleans and never leaks secret values", async () => {
    const { handlers } = setup({
      env: {
        DESEARCH_API_KEY: "desearch-secret-123",
        CHUTES_API_KEY: "chutes-secret-456",
        UPSTASH_REDIS_REST_URL: "https://redis.example.io",
        UPSTASH_REDIS_REST_TOKEN: "upstash-secret-789",
      },
    });
    const res = await handlers.handleHealth(get("/api/health"));
    const text = await res.text();
    expect(res.status).toBe(200);
    const body = HealthResponseSchema.parse(JSON.parse(text));
    expect(body.providers).toEqual({
      rpc: true,
      sn22Configured: true,
      sn64Configured: true,
      redisConfigured: true,
      taostatsConfigured: false,
    });
    for (const secret of ["desearch-secret-123", "chutes-secret-456", "upstash-secret-789"]) {
      expect(text).not.toContain(secret);
    }
  });
});

describe("GET /api/report", () => {
  test("rejects invalid or missing netuid with 400", async () => {
    const { handlers } = setup();
    for (const q of ["?netuid=abc", "?netuid=999", "?netuid=0", "", "?netuid=64&refresh=maybe"]) {
      const res = await handlers.handleReport(get(`/api/report${q}`));
      expect(res.status).toBe(400);
      expect(typeof ((await res.json()) as { error: string }).error).toBe("string");
    }
  });

  test("returns a valid report and forwards refresh flag + rightmost trusted forwarded IP", async () => {
    const { handlers, received } = setup();
    const res = await handlers.handleReport(
      get("/api/report?netuid=64&refresh=true", { "x-forwarded-for": "9.9.9.9, 10.0.0.1" }),
    );
    expect(res.status).toBe(200);
    SubnetDueDiligenceReportSchema.parse(await res.json());
    expect(received[0]).toEqual({ netuid: 64, refresh: true, clientIp: "10.0.0.1" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  test("resolves client IP precedence on Vercel and ignores spoofable edge headers off-Vercel", async () => {
    const cases: Array<{
      env?: Record<string, string | undefined>;
      headers: Record<string, string>;
      expectedIp: string;
    }> = [
      {
        headers: {
          "x-forwarded-for": "9.9.9.9, 8.8.8.8",
          "x-real-ip": "7.7.7.7",
          "cf-connecting-ip": "6.6.6.6",
          "x-vercel-forwarded-for": "1.1.1.1, 203.0.113.42",
        },
        expectedIp: "203.0.113.42",
      },
      {
        headers: {
          "x-forwarded-for": "9.9.9.9, 8.8.8.8",
          "x-real-ip": "7.7.7.7",
          "cf-connecting-ip": "2001:db8::1",
        },
        expectedIp: "2001:db8::1",
      },
      {
        headers: {
          "x-forwarded-for": "9.9.9.9, 8.8.8.8",
          "x-real-ip": "198.51.100.17",
        },
        expectedIp: "198.51.100.17",
      },
      {
        env: { VERCEL: undefined },
        headers: {
          "x-vercel-forwarded-for": "203.0.113.42",
          "cf-connecting-ip": "2001:db8::1",
          "x-forwarded-for": "9.9.9.9, 10.0.0.2",
        },
        expectedIp: "10.0.0.2",
      },
      {
        headers: { "x-forwarded-for": "1.2.3.4, unknown" },
        expectedIp: "unknown",
      },
      {
        headers: { "x-forwarded-for": "evil:key:inject, not-an-ip" },
        expectedIp: "unknown",
      },
      {
        headers: { "x-real-ip": "0000:0000:0000:0000:0000:0000:0000:0000:0000:0000" },
        expectedIp: "unknown",
      },
      {
        headers: {},
        expectedIp: "unknown",
      },
    ];

    for (const tc of cases) {
      const { handlers, received } = setup({ env: tc.env });
      const res = await handlers.handleReport(get("/api/report?netuid=64", tc.headers));
      expect(res.status).toBe(200);
      expect(received[0]?.clientIp).toBe(tc.expectedIp);
    }
  });

  test("maps RateLimitExceededError to HTTP 429 with Retry-After and no-store", async () => {
    const { handlers } = setup({
      generate: async () => {
        throw new RateLimitExceededError(42, "Too many uncached subnet requests from this IP; please retry shortly");
      },
    });
    const res = await handlers.handleReport(get("/api/report?netuid=64"));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("42");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      error: "Too many uncached subnet requests from this IP; please retry shortly",
      retryAfterSeconds: 42,
    });
  });

  test("passes a rate-limited cached report through as HTTP 200", async () => {
    const { handlers } = setup({
      generate: async (o) =>
        sampleReport(o.netuid, { cached: true, cacheSource: "memory", rateLimited: true, retryAfterSeconds: 1200 }),
    });
    const res = await handlers.handleReport(get("/api/report?netuid=64&refresh=true"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as SubnetDueDiligenceReport;
    expect(body.rateLimited).toBe(true);
    expect(body.retryAfterSeconds).toBe(1200);
  });

  test("returns 503 with diagnostics when every provider failed", async () => {
    const meta = [{ id: "subtensor-rpc" as const, status: "failed" as const, latencyMs: 1, note: "down" }];
    const { handlers } = setup({
      generate: async () => {
        throw new AllProvidersFailedError(meta, ["rpc down"]);
      },
    });
    const res = await handlers.handleReport(get("/api/report?netuid=64"));
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: string; warnings: string[]; providerMeta: unknown[] };
    expect(body.warnings).toEqual(["rpc down"]);
    expect(body.providerMeta).toEqual(meta);
  });

  test("returns a generic 500 without leaking internals for unexpected errors", async () => {
    const { handlers } = setup({
      generate: async () => {
        throw new Error("secret stack detail");
      },
    });
    const res = await handlers.handleReport(get("/api/report?netuid=64"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret stack detail");
  });
});

describe("POST /api/feedback", () => {
  test("rejects invalid payloads with 400", async () => {
    const { handlers } = setup();
    const bad: unknown[] = [
      { netuid: 64 },
      { netuid: 999, helpful: true },
      { netuid: true, helpful: true },
      { netuid: "64", helpful: true },
      { netuid: 64, helpful: "yes" },
      null,
      [],
      "not json{",
    ];
    for (const body of bad) {
      expect((await handlers.handleFeedback(post(body))).status).toBe(400);
    }
  });

  test("counts helpful and total votes per netuid", async () => {
    const { handlers } = setup();
    const first = await handlers.handleFeedback(post({ netuid: 64, helpful: true }));
    expect(FeedbackResponseSchema.parse(await first.json()).counts).toEqual({ helpful: 1, total: 1 });
    const second = await handlers.handleFeedback(post({ netuid: 64, helpful: false, note: "Need owner tx" }));
    expect(FeedbackResponseSchema.parse(await second.json()).counts).toEqual({ helpful: 1, total: 2 });
    const other = await handlers.handleFeedback(post({ netuid: 22, helpful: true }));
    expect(FeedbackResponseSchema.parse(await other.json()).counts).toEqual({ helpful: 1, total: 1 });
  });

  test("rejects empty POST body (null request.body) with 400", async () => {
    const { handlers } = setup();
    const res = await handlers.handleFeedback(
      new Request("http://localhost/api/feedback", { method: "POST" }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Request body must be valid JSON" });
  });

  test("returns 413 when payload exceeds 4096 bytes via Content-Length or raw body stream", async () => {
    const { handlers } = setup();

    const validJson = JSON.stringify({ netuid: 64, helpful: true });
    const exactPayload = validJson + " ".repeat(4096 - validJson.length);
    expect(new TextEncoder().encode(exactPayload).byteLength).toBe(4096);
    expect((await handlers.handleFeedback(post(exactPayload))).status).toBe(200);

    const withHeader = await handlers.handleFeedback(
      post({ netuid: 64, helpful: true }, { "content-length": "4097" }),
    );
    expect(withHeader.status).toBe(413);
    expect(withHeader.headers.get("cache-control")).toBe("no-store");
    expect(await withHeader.json()).toEqual({ error: "Feedback payload too large (max 4096 bytes)" });

    const oversizedRaw = JSON.stringify({ netuid: 64, helpful: true, note: "x".repeat(4200) });
    const rawReq = post(oversizedRaw);
    expect(rawReq.headers.get("content-length")).toBeNull();
    const withoutHeader = await handlers.handleFeedback(rawReq);
    expect(withoutHeader.status).toBe(413);
    expect(withoutHeader.headers.get("cache-control")).toBe("no-store");
    expect(await withoutHeader.json()).toEqual({ error: "Feedback payload too large (max 4096 bytes)" });

    let cancelled = false;
    let pulls = 0;
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          pulls += 1;
          if (pulls === 1) {
            controller.enqueue(new TextEncoder().encode("a".repeat(2500)));
          } else if (pulls === 2) {
            controller.enqueue(new TextEncoder().encode("b".repeat(2000)));
          } else {
            controller.enqueue(new TextEncoder().encode("c".repeat(2000)));
            controller.close();
          }
        },
        cancel() {
          cancelled = true;
        },
      },
      { highWaterMark: 0 },
    );
    const chunkedReq = new Request("http://localhost/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: stream,
    });
    const chunkedRes = await handlers.handleFeedback(chunkedReq);
    expect(chunkedRes.status).toBe(413);
    expect(chunkedRes.headers.get("cache-control")).toBe("no-store");
    expect(cancelled).toBe(true);
    expect(pulls).toBe(2);
  });

  test("enforces per-IP rate limiting on POST /api/feedback and buckets missing IPs under 'unknown'", async () => {
    const now = 1_700_000_000_000;
    const feedbackLimiter = new IpWindowRateLimiter({
      maxRequests: 2,
      windowSeconds: 60,
      keyPrefix: "feedback",
      now: () => now,
    });
    const { handlers } = setup({ feedbackLimiter });

    const ipHeaders = { "x-vercel-forwarded-for": "198.51.100.10" };
    expect((await handlers.handleFeedback(post({ netuid: 64, helpful: true }, ipHeaders))).status).toBe(200);
    expect((await handlers.handleFeedback(post({ netuid: 64, helpful: false }, ipHeaders))).status).toBe(200);

    let bodyPulled = false;
    const untouchedStream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          bodyPulled = true;
          controller.enqueue(new TextEncoder().encode("x".repeat(10000)));
          controller.close();
        },
      },
      { highWaterMark: 0 },
    );
    const blockedReq = new Request("http://localhost/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", ...ipHeaders },
      body: untouchedStream,
    });
    const blocked = await handlers.handleFeedback(blockedReq);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("40");
    expect(blocked.headers.get("cache-control")).toBe("no-store");
    expect((await blocked.json()) as { retryAfterSeconds: number }).toMatchObject({ retryAfterSeconds: 40 });
    expect(bodyPulled).toBe(false);
    expect(blockedReq.bodyUsed).toBe(false);

    const otherIp = await handlers.handleFeedback(
      post({ netuid: 64, helpful: true }, { "x-vercel-forwarded-for": "198.51.100.11" }),
    );
    expect(otherIp.status).toBe(200);

    expect((await handlers.handleFeedback(post({ netuid: 64, helpful: true }))).status).toBe(200);
    expect((await handlers.handleFeedback(post({ netuid: 64, helpful: false }))).status).toBe(200);
    const unknownBlocked = await handlers.handleFeedback(post({ netuid: 64, helpful: true }));
    expect(unknownBlocked.status).toBe(429);
    expect(unknownBlocked.headers.get("retry-after")).toBe("40");
  });
});

describe("FeedbackStore filesystem safety", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "taoradar-http-"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  test("writes nothing to disk on Vercel", async () => {
    const config = getConfig({ VERCEL: "1" });
    const store = new FeedbackStore({ config, cacheDir: join(root, ".cache") });
    await store.record({ netuid: 64, helpful: true, note: "hi" });
    expect(existsSync(join(root, ".cache"))).toBe(false);
  });

  test("persists atomically locally when not on Vercel and survives a new instance", async () => {
    const config = getConfig({});
    const dir = join(root, ".cache");
    await new FeedbackStore({ config, cacheDir: dir }).record({ netuid: 64, helpful: true });
    expect(existsSync(join(dir, "feedback.json"))).toBe(true);
    expect(readdirSync(dir).filter((f) => f.endsWith(".tmp"))).toEqual([]);
    const counts = await new FeedbackStore({ config, cacheDir: dir }).record({ netuid: 64, helpful: false });
    expect(counts).toEqual({ helpful: 1, total: 2 });
  });
});
