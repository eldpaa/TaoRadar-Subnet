import { Buffer } from "node:buffer";
import { isIP } from "node:net";
import {
  FeedbackRequestSchema,
  ReportQuerySchema,
  type HealthResponse,
  type SubnetDueDiligenceReport,
  type SubnetsResponse,
} from "../shared/schema.js";
import { getConfig, getPublicProviderHealth, type ServerConfig } from "./config.js";
import { PREWARMED_NETUIDS, SUBNET_DIRECTORY } from "./data/subnet-directory.js";
import { FeedbackStore } from "./feedback.js";
import {
  AllProvidersFailedError,
  InvalidNetuidError,
  RateLimitExceededError,
  createReportOrchestrator,
  type GenerateReportOptions,
} from "./orchestrator.js";
import { IpWindowRateLimiter } from "./rate-limit.js";
import { toUpstashConfig } from "./upstash.js";

const MAX_FEEDBACK_BODY_BYTES = 4096;
const MAX_IP_LENGTH = 45;
const NO_STORE = { "Cache-Control": "no-store" };
const STATIC_JSON_HEADERS = { "Content-Type": "application/json", ...NO_STORE };
const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true });

export interface HttpHandlerDeps {
  config?: ServerConfig;
  generate?: (options: GenerateReportOptions) => Promise<SubnetDueDiligenceReport>;
  feedbackStore?: FeedbackStore;
  feedbackLimiter?: IpWindowRateLimiter;
}

export type Handler = (request: Request) => Promise<Response>;

class PayloadTooLargeError extends Error {
  constructor(maxBytes: number) {
    super(`Feedback payload too large (max ${maxBytes} bytes)`);
    this.name = "PayloadTooLargeError";
  }
}

const json = (body: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...NO_STORE, ...extraHeaders } });

const errorResponse = (
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
  extraHeaders: Record<string, string> = {},
) => json({ error, ...extra }, status, extraHeaders);

const rateLimitResponse = (message: string, retryAfterSeconds: number) =>
  errorResponse(
    429,
    message,
    { retryAfterSeconds },
    { "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))) },
  );

function extractRightmostTokenIp(headerValue: string | null): string | undefined {
  if (!headerValue) return undefined;
  const lastComma = headerValue.lastIndexOf(",");
  const candidate = (lastComma === -1 ? headerValue : headerValue.slice(lastComma + 1)).trim();
  if (!candidate || candidate.length > MAX_IP_LENGTH || isIP(candidate) === 0) {
    return undefined;
  }
  return candidate;
}

function clientIp(request: Request, isVercel: boolean): string {
  if (isVercel) {
    const edgeIp =
      extractRightmostTokenIp(request.headers.get("x-vercel-forwarded-for")) ??
      extractRightmostTokenIp(request.headers.get("cf-connecting-ip"));
    if (edgeIp) return edgeIp;
  }
  return (
    extractRightmostTokenIp(request.headers.get("x-real-ip")) ??
    extractRightmostTokenIp(request.headers.get("x-forwarded-for")) ??
    "unknown"
  );
}

async function readBoundedBytes(request: Request, maxBytes: number): Promise<Uint8Array> {
  const rawContentLength = request.headers.get("content-length");
  if (rawContentLength !== null && rawContentLength.trim() !== "") {
    const contentLength = Number(rawContentLength);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      throw new PayloadTooLargeError(maxBytes);
    }
  }

  if (!request.body) {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength > maxBytes) {
      throw new PayloadTooLargeError(maxBytes);
    }
    return bytes;
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new PayloadTooLargeError(maxBytes);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (chunks.length === 1) return chunks[0]!;
  return Buffer.concat(chunks, totalBytes);
}

function withErrorBoundary(handler: Handler, fallbackMessage: string): Handler {
  return async (request) => {
    try {
      return await handler(request);
    } catch {
      return errorResponse(500, fallbackMessage);
    }
  };
}

export function createHttpHandlers(deps: HttpHandlerDeps = {}) {
  const config = deps.config ?? getConfig();
  const generate = deps.generate ?? createReportOrchestrator({ config });
  const feedbackStore = deps.feedbackStore ?? new FeedbackStore({ config });
  const feedbackLimiter =
    deps.feedbackLimiter ??
    new IpWindowRateLimiter({
      maxRequests: 10,
      windowSeconds: 60,
      keyPrefix: "feedback",
      redis: toUpstashConfig(config),
    });

  const subnetsBody: SubnetsResponse = { subnets: SUBNET_DIRECTORY, prewarmedNetuids: PREWARMED_NETUIDS };
  const subnetsPayload = JSON.stringify(subnetsBody);
  const healthBody: HealthResponse = { ok: true, providers: getPublicProviderHealth(config) };
  const healthPayload = JSON.stringify(healthBody);

  const handleSubnets = withErrorBoundary(
    async () => new Response(subnetsPayload, { status: 200, headers: STATIC_JSON_HEADERS }),
    "Internal error while loading subnets",
  );

  const handleHealth = withErrorBoundary(
    async () => new Response(healthPayload, { status: 200, headers: STATIC_JSON_HEADERS }),
    "Internal error while checking health",
  );

  const handleReport = withErrorBoundary(async (request) => {
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const query = ReportQuerySchema.safeParse(params);
    if (!query.success) return errorResponse(400, "Invalid query: netuid must be an integer 1..256 and refresh true|false");

    try {
      const report = await generate({
        netuid: query.data.netuid,
        refresh: query.data.refresh,
        clientIp: clientIp(request, config.isVercel),
      });
      return json(report);
    } catch (error) {
      if (error instanceof InvalidNetuidError) return errorResponse(400, error.message);
      if (error instanceof RateLimitExceededError) {
        return rateLimitResponse(error.message, error.retryAfterSeconds);
      }
      if (error instanceof AllProvidersFailedError) {
        return errorResponse(503, error.message, { warnings: error.warnings, providerMeta: error.providerMeta });
      }
      throw error;
    }
  }, "Internal error while generating the report");

  const handleFeedback = withErrorBoundary(async (request) => {
    const decision = await feedbackLimiter.consume(clientIp(request, config.isVercel));
    if (!decision.allowed) {
      return rateLimitResponse("Too many feedback requests; please retry shortly", decision.retryAfterSeconds);
    }

    let bytes: Uint8Array;
    try {
      bytes = await readBoundedBytes(request, MAX_FEEDBACK_BODY_BYTES);
    } catch (error) {
      if (error instanceof PayloadTooLargeError) {
        return errorResponse(413, error.message);
      }
      throw error;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(UTF8_DECODER.decode(bytes));
    } catch {
      return errorResponse(400, "Request body must be valid JSON");
    }

    const parsed = FeedbackRequestSchema.safeParse(payload);
    if (!parsed.success) return errorResponse(400, "Invalid feedback payload");

    const counts = await feedbackStore.record(parsed.data);
    return json({ ok: true, counts });
  }, "Internal error while recording feedback");

  return { handleSubnets, handleHealth, handleReport, handleFeedback };
}

let shared: ReturnType<typeof createHttpHandlers> | undefined;
const handlers = () => (shared ??= createHttpHandlers());

export const handleSubnets: Handler = (request) => handlers().handleSubnets(request);
export const handleHealth: Handler = (request) => handlers().handleHealth(request);
export const handleReport: Handler = (request) => handlers().handleReport(request);
export const handleFeedback: Handler = (request) => handlers().handleFeedback(request);
