import { describe, expect, test } from "bun:test";
import { ApiClientError, fetchHealth, fetchReport, fetchSubnets, submitFeedback } from "../src/lib/api";
import { formatRelativeAge, formatRetryCooldown, truncateAddress } from "../src/lib/format";

const mockFetch = (
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): typeof fetch =>
  (async (input: string | URL | Request, init?: RequestInit) =>
    handler(String(input), init)) as unknown as typeof fetch;

const validReport = {
  netuid: 64,
  subnetName: "Chutes",
  generatedAt: "2026-12-11T00:00:00.000Z",
  cached: true,
  cacheSource: "prewarmed",
  subnetsUsed: [],
  providerMeta: [],
  warnings: [],
  risk: { score: 60, level: "MEDIUM", breakdown: [] },
  onChain: null,
  evidence: null,
  synthesis: null,
};

describe("src/lib/api HTTP helpers", () => {
  test("fetchSubnets parses /api/subnets payload", async () => {
    const f = mockFetch((url) => {
      expect(url).toBe("/api/subnets");
      return Response.json({
        subnets: [{ netuid: 64, name: "Chutes", prewarmed: true }],
        prewarmedNetuids: [64],
      });
    });
    const res = await fetchSubnets(f);
    expect(res.prewarmedNetuids).toEqual([64]);
    expect(res.subnets[0]?.name).toBe("Chutes");
  });

  test("fetchReport encodes netuid and refresh query params", async () => {
    const urls: string[] = [];
    const f = mockFetch((url) => {
      urls.push(url);
      return Response.json(validReport);
    });
    const r1 = await fetchReport(64, { fetchImpl: f });
    const r2 = await fetchReport(64, { refresh: true, fetchImpl: f });
    expect(r1.subnetName).toBe("Chutes");
    expect(r2.netuid).toBe(64);
    expect(urls).toEqual(["/api/report?netuid=64&refresh=false", "/api/report?netuid=64&refresh=true"]);
  });

  test("fetchReport throws ApiClientError with server message on non-2xx", async () => {
    const f = mockFetch(() => Response.json({ error: "All providers failed" }, { status: 503 }));
    const err = await fetchReport(64, { fetchImpl: f }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect((err as ApiClientError).status).toBe(503);
    expect((err as ApiClientError).message).toBe("All providers failed");
  });

  test("submitFeedback sends POST /api/feedback and parses counts", async () => {
    let sentMethod = "";
    let sentBody = "";
    const f = mockFetch((url, init) => {
      expect(url).toBe("/api/feedback");
      sentMethod = init?.method ?? "";
      sentBody = String(init?.body ?? "");
      return Response.json({ ok: true, counts: { helpful: 3, total: 4 } });
    });
    const res = await submitFeedback({ netuid: 64, helpful: true, note: "Clear" }, f);
    expect(sentMethod).toBe("POST");
    expect(JSON.parse(sentBody)).toEqual({ netuid: 64, helpful: true, note: "Clear" });
    expect(res.counts).toEqual({ helpful: 3, total: 4 });
  });

  test("fetchHealth parses /api/health", async () => {
    const f = mockFetch(() =>
      Response.json({
        ok: true,
        providers: {
          rpc: true,
          sn22Configured: false,
          sn64Configured: false,
          redisConfigured: false,
          taostatsConfigured: false,
        },
      }),
    );
    const h = await fetchHealth(f);
    expect(h.ok).toBe(true);
    expect(h.providers.rpc).toBe(true);
  });
});

describe("UI formatting helpers", () => {
  test("truncateAddress shortens SS58 addresses and keeps short strings intact", () => {
    expect(truncateAddress("5FRYKhbmfXPDoHdUUDMx27E3HuMvAzwjzFMMq3rNurUhAyS9")).toBe("5FRYKh...hAyS9");
    expect(truncateAddress("short")).toBe("short");
  });

  test("formatRetryCooldown formats seconds into human-readable minutes/seconds", () => {
    expect(formatRetryCooldown(45)).toBe("45s");
    expect(formatRetryCooldown(125)).toBe("2m 5s");
    expect(formatRetryCooldown(3600)).toBe("60m");
    expect(formatRetryCooldown(0)).toBe("0s");
  });

  test("formatRelativeAge formats timestamps cleanly", () => {
    const now = Date.parse("2026-12-11T12:00:00.000Z");
    expect(formatRelativeAge("2026-12-11T11:59:40.000Z", now)).toBe("just now");
    expect(formatRelativeAge("2026-12-11T11:45:00.000Z", now)).toBe("15m ago");
    expect(formatRelativeAge("2026-12-11T09:00:00.000Z", now)).toBe("3h ago");
    expect(formatRelativeAge("2026-12-09T12:00:00.000Z", now)).toBe("2d ago");
    expect(formatRelativeAge("not-a-date", now)).toBe("Unknown time");
  });
});
