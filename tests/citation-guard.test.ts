import { describe, expect, test } from "bun:test";
import { getConfig } from "../server/config";
import {
  applyCitationGuard,
  createChutesSynthesisProvider,
  extractJsonObject,
} from "../server/providers/sn64-chutes";
import type { DesearchEvidenceBundle } from "../shared/schema";

const evidence: DesearchEvidenceBundle = {
  netuid: 64,
  queriesUsed: [],
  officialLinks: [
    { title: "Site", snippet: "", url: "https://chutes.ai", sourceType: "web" },
    { title: "Repo", snippet: "", url: "https://github.com/chutesai/chutes", sourceType: "github" },
  ],
  socialSignals: [
    { title: "Post", snippet: "", url: "https://x.com/chutes_ai/status/123", sourceType: "x" },
  ],
  fetchedAt: "2026-12-11T00:00:00.000Z",
};

describe("applyCitationGuard", () => {
  test("keeps URLs present in official links and social signals", () => {
    const r = applyCitationGuard(
      ["https://chutes.ai", "https://x.com/chutes_ai/status/123"],
      evidence,
    );
    expect(r.verifiedUrls).toEqual(["https://chutes.ai", "https://x.com/chutes_ai/status/123"]);
    expect(r.removedUrls).toEqual([]);
  });

  test("removes hallucinated URLs and invented subpaths", () => {
    const r = applyCitationGuard(
      ["https://made-up.example/whitepaper", "https://chutes.ai/secret-page", "https://github.com/chutesai/chutes"],
      evidence,
    );
    expect(r.verifiedUrls).toEqual(["https://github.com/chutesai/chutes"]);
    expect(r.removedUrls).toEqual(["https://made-up.example/whitepaper", "https://chutes.ai/secret-page"]);
  });

  test("rejects non-http schemes and malformed URLs", () => {
    const r = applyCitationGuard(["javascript:alert(1)", "data:text/html,hi", "file:///etc/passwd", "not a url"], evidence);
    expect(r.verifiedUrls).toEqual([]);
    expect(r.removedUrls).toHaveLength(4);
  });

  test("matches trailing slash / host case and returns the exact evidence URL, deduplicated", () => {
    const r = applyCitationGuard(["https://CHUTES.ai/", "https://chutes.ai", "https://chutes.ai/"], evidence);
    expect(r.verifiedUrls).toEqual(["https://chutes.ai"]);
  });

  test("returns nothing verified when evidence is null", () => {
    const r = applyCitationGuard(["https://chutes.ai"], null);
    expect(r.verifiedUrls).toEqual([]);
    expect(r.removedUrls).toEqual(["https://chutes.ai"]);
  });
});

describe("extractJsonObject", () => {
  test("returns raw JSON object", () => {
    expect(JSON.parse(extractJsonObject('{"a":1}') ?? "null")).toEqual({ a: 1 });
  });

  test("extracts from a fenced json block", () => {
    const text = 'Here you go:\n```json\n{"a": {"b": 2}}\n```\nDone.';
    expect(JSON.parse(extractJsonObject(text) ?? "null")).toEqual({ a: { b: 2 } });
  });

  test("extracts from prose-wrapped JSON", () => {
    const text = 'Sure! {"verdict":"early-stage","n":[1,2]} Hope that helps.';
    expect(JSON.parse(extractJsonObject(text) ?? "null")).toEqual({ verdict: "early-stage", n: [1, 2] });
  });

  test("returns null for non-JSON text, arrays, and empty input", () => {
    expect(extractJsonObject("no json here")).toBeNull();
    expect(extractJsonObject("[1,2,3]")).toBeNull();
    expect(extractJsonObject("")).toBeNull();
    expect(extractJsonObject("{ broken json ")).toBeNull();
  });
});

describe("createChutesSynthesisProvider boundary", () => {
  test("falls back on HTTP 503 and strips hallucinated citations end-to-end", async () => {
    const modelsTried: string[] = [];
    const fetchImpl = (async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { model: string };
      modelsTried.push(body.model);
      if (modelsTried.length === 1) return new Response("cold start", { status: 503 });
      const llmJson = JSON.stringify({
        plainSummary: "Chutes provides serverless TEE inference.",
        productVsNarrativeVerdict: "verified-product",
        teamPubliclyIdentified: true,
        greenFlags: ["Public repo"],
        redFlags: [],
        keyRisksBeforeStaking: ["Top miner concentration"],
        citationUrls: ["https://chutes.ai/", "https://hallucinated.example/fake"],
      });
      return Response.json({ choices: [{ message: { content: `\`\`\`json\n${llmJson}\n\`\`\`` } }] });
    }) as unknown as typeof fetch;

    const config = getConfig({ CHUTES_API_KEY: "test-key" });
    const provider = createChutesSynthesisProvider({ config, fetchImpl });
    const res = await provider({ netuid: 64, subnetName: "Chutes", onChain: null, evidence });

    expect(modelsTried).toEqual([config.chutesModel, config.chutesFallbackModel]);
    expect(res.meta.status).toBe("ok");
    expect(res.meta.latencyMs).toBeGreaterThanOrEqual(0);
    expect(res.synthesis?.modelUsed).toBe(config.chutesFallbackModel);
    expect(res.synthesis?.citationUrls).toEqual(["https://chutes.ai"]);
    expect(res.warnings.some((w) => w.includes("Citation guard removed 1 URL"))).toBe(true);
  });
});
