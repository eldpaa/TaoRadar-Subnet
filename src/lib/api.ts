import {
  FeedbackResponseSchema,
  HealthResponseSchema,
  SubnetDueDiligenceReportSchema,
  SubnetsResponseSchema,
  type FeedbackRequest,
  type FeedbackResponse,
  type HealthResponse,
  type SubnetDueDiligenceReport,
  type SubnetsResponse,
} from "../../shared/schema";

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

async function requestJson<T>(
  url: string,
  init: RequestInit,
  parse: (data: unknown) => T,
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const res = await fetchImpl(url, init);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = undefined;
  }

  if (!res.ok) {
    const serverMsg =
      typeof body === "object" && body !== null && "error" in body && typeof (body as { error: unknown }).error === "string"
        ? (body as { error: string }).error
        : `Request failed (HTTP ${res.status})`;
    throw new ApiClientError(res.status, serverMsg);
  }

  return parse(body);
}

export function fetchSubnets(fetchImpl: typeof fetch = fetch): Promise<SubnetsResponse> {
  return requestJson("/api/subnets", { method: "GET" }, (d) => SubnetsResponseSchema.parse(d), fetchImpl);
}

export function fetchReport(
  netuid: number,
  options: { refresh?: boolean; signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<SubnetDueDiligenceReport> {
  const refresh = options.refresh ? "true" : "false";
  return requestJson(
    `/api/report?netuid=${encodeURIComponent(String(netuid))}&refresh=${refresh}`,
    { method: "GET", signal: options.signal },
    (d) => SubnetDueDiligenceReportSchema.parse(d),
    options.fetchImpl ?? fetch,
  );
}

export function submitFeedback(
  payload: FeedbackRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<FeedbackResponse> {
  return requestJson(
    "/api/feedback",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    (d) => FeedbackResponseSchema.parse(d),
    fetchImpl,
  );
}

export function fetchHealth(fetchImpl: typeof fetch = fetch): Promise<HealthResponse> {
  return requestJson("/api/health", { method: "GET" }, (d) => HealthResponseSchema.parse(d), fetchImpl);
}
