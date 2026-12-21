import {
  ChutesSynthesisSchema,
  type ChutesSynthesisResult,
  type DesearchEvidenceBundle,
} from "../../shared/schema.js";
import { withAbortTimeout } from "../upstash.js";
import {
  createMetaTracker,
  type ProviderFactoryOptions,
  type SynthesisProvider,
  type SynthesisProviderInput,
} from "./types.js";

const CHUTES_URL = "https://llm.chutes.ai/v1/chat/completions";
const CHUTES_TIMEOUT_MS = 20_000;
const RETRYABLE_STATUS = new Set([502, 503, 504]);

function canonicalUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.hash = "";
    const path = u.pathname.replace(/\/+$/, "");
    return `${u.protocol}//${u.host}${path}${u.search}`;
  } catch {
    return null;
  }
}

export function applyCitationGuard(
  citationUrls: string[],
  evidence: DesearchEvidenceBundle | null,
): { verifiedUrls: string[]; removedUrls: string[] } {
  const allowed = new Map<string, string>();
  for (const item of [...(evidence?.officialLinks ?? []), ...(evidence?.socialSignals ?? [])]) {
    const key = canonicalUrl(item.url);
    if (key && !allowed.has(key)) allowed.set(key, item.url);
  }

  const verified = new Set<string>();
  const removed: string[] = [];
  for (const url of citationUrls) {
    const key = canonicalUrl(url);
    const match = key ? allowed.get(key) : undefined;
    if (match) verified.add(match);
    else removed.push(url);
  }
  return { verifiedUrls: [...verified], removedUrls: removed };
}

function tryParseJsonObject(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function jsonCandidates(rawText: string): string[] {
  const text = rawText.trim();
  if (!text) return [];
  const candidates: string[] = [text];
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fenced?.[1]) candidates.push(fenced[1].trim());
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first !== -1 && last > first) candidates.push(text.slice(first, last + 1));
  return candidates;
}

export function extractJsonObject(rawText: string): string | null {
  return jsonCandidates(rawText).find((c) => tryParseJsonObject(c) !== null) ?? null;
}

function extractParsedJsonObject(rawText: string): Record<string, unknown> | null {
  for (const candidate of jsonCandidates(rawText)) {
    const parsed = tryParseJsonObject(candidate);
    if (parsed !== null) return parsed;
  }
  return null;
}

function buildMessages(input: SynthesisProviderInput) {
  const { netuid, subnetName, onChain, evidence } = input;
  const allowedUrls = [...(evidence?.officialLinks ?? []), ...(evidence?.socialSignals ?? [])].map((i) => i.url);

  const evidenceBlock = evidence
    ? JSON.stringify(
        {
          officialLinks: evidence.officialLinks.map(({ title, snippet, url, sourceType }) => ({ title, snippet, url, sourceType })),
          socialSignals: evidence.socialSignals.map(({ title, snippet, url, sourceType }) => ({ title, snippet, url, sourceType })),
          extractedDocSnippet: evidence.extractedDocSnippet ?? null,
        },
        null,
        1,
      )
    : "null (no web/social evidence could be retrieved)";

  const onChainBlock = onChain
    ? JSON.stringify(
        {
          activeNeurons: onChain.activeNeurons,
          maxNeurons: onChain.maxNeurons,
          totalStakeTao: onChain.totalStakeTao ?? null,
          topMinerEmissionSharePct: onChain.topMinerEmissionSharePct ?? null,
          topValidatorStakeSharePct: onChain.topValidatorStakeSharePct ?? null,
        },
        null,
        1,
      )
    : "null (on-chain metrics unavailable)";

  const system = [
    "You are a cautious crypto due-diligence analyst for Bittensor dTAO subnets.",
    "Use ONLY the evidence provided. Never invent facts, numbers, people, or URLs.",
    "If evidence is thin, say so and use verdict \"insufficient-data\".",
    "Respond with STRICT JSON only (no markdown) with exactly these keys:",
    '{"plainSummary": string (max 120 words, plain language),',
    ' "productVsNarrativeVerdict": "verified-product" | "early-stage" | "narrative-heavy" | "insufficient-data",',
    ' "teamPubliclyIdentified": boolean,',
    ' "greenFlags": string[], "redFlags": string[], "keyRisksBeforeStaking": string[],',
    ' "citationUrls": string[]}',
    "citationUrls MUST be copied verbatim from the allowed URL list. Never add other URLs.",
  ].join("\n");

  const user = [
    `Subnet: SN${netuid} ${subnetName}`,
    `On-chain metrics:\n${onChainBlock}`,
    `Evidence (from SN22 Desearch):\n${evidenceBlock}`,
    `Allowed URLs:\n${allowedUrls.length ? allowedUrls.join("\n") : "(none)"}`,
  ].join("\n\n");

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

class RetryableChutesError extends Error {}

async function callChutes(
  fetchImpl: typeof fetch,
  apiKey: string,
  model: string,
  messages: ReturnType<typeof buildMessages>,
): Promise<string> {
  try {
    return await withAbortTimeout(CHUTES_TIMEOUT_MS, async (signal) => {
      const res = await fetchImpl(CHUTES_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages, temperature: 0.2, max_tokens: 1200, stream: false }),
        signal,
      });
      if (!res.ok) {
        const msg = `Chutes HTTP ${res.status} (model ${model})`;
        throw RETRYABLE_STATUS.has(res.status) ? new RetryableChutesError(msg) : new Error(msg);
      }
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const content = body.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        throw new Error(`Chutes returned empty content (model ${model})`);
      }
      return content;
    });
  } catch (error) {
    if (error instanceof RetryableChutesError) throw error;
    if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
      throw new RetryableChutesError(`Chutes timed out after ${CHUTES_TIMEOUT_MS / 1000}s (model ${model})`);
    }
    throw error;
  }
}

export function createChutesSynthesisProvider({ config, fetchImpl = fetch }: ProviderFactoryOptions): SynthesisProvider {
  return async (input) => {
    const { meta } = createMetaTracker("SN64-Chutes");
    const warnings: string[] = [];

    if (!config.chutesApiKey) {
      const note = "CHUTES_API_KEY not configured — SN64 synthesis skipped";
      return { synthesis: null, meta: meta("skipped", note), warnings: [note] };
    }

    const messages = buildMessages(input);
    let modelUsed = config.chutesModel;
    let content: string;
    try {
      try {
        content = await callChutes(fetchImpl, config.chutesApiKey, config.chutesModel, messages);
      } catch (error) {
        if (!(error instanceof RetryableChutesError) || config.chutesFallbackModel === config.chutesModel) throw error;
        warnings.push(`${error.message}; retried with fallback model ${config.chutesFallbackModel}`);
        modelUsed = config.chutesFallbackModel;
        content = await callChutes(fetchImpl, config.chutesApiKey, config.chutesFallbackModel, messages);
      }
    } catch (error) {
      const note = error instanceof Error ? error.message : "Unknown SN64 error";
      return { synthesis: null, meta: meta("failed", note), warnings: [...warnings, `SN64 synthesis unavailable: ${note}`] };
    }

    const rawObj = extractParsedJsonObject(content);
    const parsed = rawObj ? ChutesSynthesisSchema.safeParse(rawObj) : null;
    if (!parsed?.success) {
      const note = "SN64 output was not valid synthesis JSON";
      return { synthesis: null, meta: meta("failed", note), warnings: [...warnings, note] };
    }

    const { verifiedUrls, removedUrls } = applyCitationGuard(parsed.data.citationUrls, input.evidence);
    if (removedUrls.length > 0) {
      warnings.push(`Citation guard removed ${removedUrls.length} URL(s) not found in SN22 evidence`);
    }

    const synthesis: ChutesSynthesisResult = { ...parsed.data, citationUrls: verifiedUrls, modelUsed };
    return { synthesis, meta: meta("ok", `model ${modelUsed}`), warnings };
  };
}
