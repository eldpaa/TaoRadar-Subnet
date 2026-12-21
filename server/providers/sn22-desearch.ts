import type { DesearchEvidenceBundle, EvidenceItem } from "../../shared/schema.js";
import { createMetaTracker, type EvidenceProvider, type ProviderFactoryOptions } from "./types.js";

const DESEARCH_BASE = "https://api.desearch.ai";
const TOTAL_TIMEOUT_MS = 12_000;
const EXTRACT_MIN_REMAINING_MS = 3_500;
const MAX_OFFICIAL = 6;
const MAX_SOCIAL = 8;
const MAX_SNIPPET = 350;
const MAX_EXTRACT = 4_000;

type Json = Record<string, unknown>;

function asRecord(v: unknown): Json | undefined {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : undefined;
}

function firstString(item: Json, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = item[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

function pickArray(body: unknown): unknown[] {
  if (Array.isArray(body)) return body;
  const rec = asRecord(body);
  if (!rec) return [];
  for (const key of ["results", "data", "tweets", "organic_results", "items"]) {
    const value = rec[key];
    if (Array.isArray(value)) return value;
    const nested = asRecord(value);
    if (nested) {
      const inner = pickArray(nested);
      if (inner.length) return inner;
    }
  }
  return [];
}

function safeHttpUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function classifySource(url: string): EvidenceItem["sourceType"] {
  const { hostname, pathname } = new URL(url);
  const host = hostname.replace(/^www\./, "").toLowerCase();
  if (host === "x.com" || host === "twitter.com" || host.endsWith(".x.com")) return "x";
  if (host === "reddit.com" || host.endsWith(".reddit.com")) return "reddit";
  if (host === "github.com" || host.endsWith(".github.com") || host.endsWith(".github.io")) return "github";
  if (
    host.startsWith("docs.") ||
    host.endsWith("readthedocs.io") ||
    host.endsWith("gitbook.io") ||
    /\/docs?(\/|$)/i.test(pathname)
  ) {
    return "docs";
  }
  return "web";
}

function toEvidenceItem(raw: unknown): EvidenceItem | null {
  const item = asRecord(raw);
  if (!item) return null;
  const url = safeHttpUrl(firstString(item, ["url", "link", "twitterUrl", "twitter_url"]));
  if (!url) return null;

  const user = asRecord(item.user) ?? asRecord(item.author);
  const title =
    firstString(item, ["title"]) ??
    (user ? firstString(user, ["name", "username"]) : undefined) ??
    new URL(url).hostname;
  const snippet = firstString(item, ["snippet", "content", "passage", "description", "text"]) ?? "";
  const publishedAt = firstString(item, ["published_date", "date", "created_at", "timestamp"]);

  return {
    title: truncate(title, 160),
    snippet: truncate(snippet, MAX_SNIPPET),
    url,
    sourceType: classifySource(url),
    ...(publishedAt ? { publishedAt } : {}),
  };
}

function toItems(body: unknown): EvidenceItem[] {
  return pickArray(body).map(toEvidenceItem).filter((i): i is EvidenceItem => i !== null);
}

function dedupe(items: EvidenceItem[]): EvidenceItem[] {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(i.url) ? false : (seen.add(i.url), true)));
}

function extractText(body: unknown): string | undefined {
  if (typeof body === "string") return body;
  const rec = asRecord(body);
  if (!rec) return undefined;
  return firstString(rec, ["text", "content", "markdown", "data", "cleaned_text"]);
}

export function createDesearchEvidenceProvider({ config, fetchImpl = fetch }: ProviderFactoryOptions): EvidenceProvider {
  return async ({ netuid, subnetName, officialWebsiteHint }) => {
    const { elapsedMs, meta } = createMetaTracker("SN22-Desearch");

    if (!config.desearchApiKey) {
      const note = "DESEARCH_API_KEY not configured — SN22 evidence skipped";
      return { bundle: null, meta: meta("skipped", note), warnings: [note] };
    }

    const apiKey = config.desearchApiKey;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TOTAL_TIMEOUT_MS);
    const warnings: string[] = [];

    const get = async (path: string, params: Record<string, string>): Promise<unknown> => {
      const url = `${DESEARCH_BASE}${path}?${new URLSearchParams(params).toString()}`;
      const res = await fetchImpl(url, { headers: { Authorization: apiKey }, signal: controller.signal });
      if (!res.ok) throw new Error(`Desearch ${path} HTTP ${res.status}`);
      const type = res.headers.get("content-type") ?? "";
      return type.includes("json") ? res.json() : res.text();
    };

    const webQuery = `Bittensor subnet ${netuid} ${subnetName} github docs website`;
    const socialQuery = `Bittensor SN${netuid} OR "subnet ${netuid}" ${subnetName}`;
    const hintedUrl = safeHttpUrl(officialWebsiteHint);

    try {
      const [webResult, socialResult, hintedExtractResult] = await Promise.allSettled([
        get("/web", { query: webQuery, start: "0" }),
        get("/twitter", { query: socialQuery, count: "8", sort: "Top" }),
        hintedUrl ? get("/web/extract", { url: hintedUrl, format: "text" }) : Promise.resolve(undefined),
      ]);

      const queriesUsed: string[] = [];
      let webItems: EvidenceItem[] = [];
      let socialItems: EvidenceItem[] = [];

      if (webResult.status === "fulfilled") {
        queriesUsed.push(webQuery);
        webItems = toItems(webResult.value);
      } else {
        warnings.push(`SN22 web search failed: ${webResult.reason instanceof Error ? webResult.reason.message : "unknown error"}`);
      }
      if (socialResult.status === "fulfilled") {
        queriesUsed.push(socialQuery);
        socialItems = toItems(socialResult.value);
      } else {
        warnings.push(`SN22 social search failed: ${socialResult.reason instanceof Error ? socialResult.reason.message : "unknown error"}`);
      }

      if (webResult.status === "rejected" && socialResult.status === "rejected") {
        const note = "Both Desearch queries failed";
        return { bundle: null, meta: meta("failed", note), warnings };
      }

      const isSocial = (i: EvidenceItem) => i.sourceType === "x" || i.sourceType === "reddit";
      const officialLinks = dedupe(webItems.filter((i) => !isSocial(i))).slice(0, MAX_OFFICIAL);
      const socialSignals = dedupe([...socialItems, ...webItems.filter(isSocial)]).slice(0, MAX_SOCIAL);

      let extractedDocSnippet: string | undefined;
      if (hintedUrl) {
        if (hintedExtractResult.status === "fulfilled") {
          const text = extractText(hintedExtractResult.value);
          if (text) {
            extractedDocSnippet = truncate(text, MAX_EXTRACT);
            queriesUsed.push(`extract ${hintedUrl}`);
          }
        } else {
          warnings.push(
            `SN22 page extract skipped: ${hintedExtractResult.reason instanceof Error ? hintedExtractResult.reason.message : "unknown error"}`,
          );
        }
      } else {
        const remainingMs = TOTAL_TIMEOUT_MS - elapsedMs();
        const extractTarget =
          officialLinks.find((i) => i.sourceType === "docs")?.url ??
          officialLinks.find((i) => i.sourceType === "web")?.url;
        if (extractTarget && remainingMs > EXTRACT_MIN_REMAINING_MS) {
          try {
            const text = extractText(await get("/web/extract", { url: extractTarget, format: "text" }));
            if (text) {
              extractedDocSnippet = truncate(text, MAX_EXTRACT);
              queriesUsed.push(`extract ${extractTarget}`);
            }
          } catch (error) {
            warnings.push(`SN22 page extract skipped: ${error instanceof Error ? error.message : "unknown error"}`);
          }
        }
      }

      const bundle: DesearchEvidenceBundle = {
        netuid,
        queriesUsed,
        officialLinks,
        socialSignals,
        ...(extractedDocSnippet ? { extractedDocSnippet } : {}),
        fetchedAt: new Date().toISOString(),
      };
      return { bundle, meta: meta("ok"), warnings };
    } catch (error) {
      const note = error instanceof Error ? error.message : "Unknown SN22 error";
      return { bundle: null, meta: meta("failed", note), warnings: [...warnings, `SN22 evidence unavailable: ${note}`] };
    } finally {
      clearTimeout(timer);
    }
  };
}
