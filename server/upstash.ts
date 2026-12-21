import type { ServerConfig } from "./config.js";

const DEFAULT_TIMEOUT_MS = 2500;

export interface UpstashConfig {
  url: string;
  token: string;
  fetchImpl?: typeof fetch;
}

export function toUpstashConfig(
  config: Pick<ServerConfig, "upstashRedisRestUrl" | "upstashRedisRestToken">,
  fetchImpl?: typeof fetch,
): UpstashConfig | undefined {
  return config.upstashRedisRestUrl && config.upstashRedisRestToken
    ? { url: config.upstashRedisRestUrl, token: config.upstashRedisRestToken, fetchImpl }
    : undefined;
}

export async function withAbortTimeout<T>(
  timeoutMs: number,
  fn: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fn(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

export async function runUpstashCommand(
  config: UpstashConfig | undefined,
  command: string[],
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<unknown> {
  if (!config) return undefined;
  try {
    return await withAbortTimeout(timeoutMs, async (signal) => {
      const res = await (config.fetchImpl ?? fetch)(config.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(command),
        signal,
      });
      if (!res.ok) return undefined;
      return ((await res.json()) as { result?: unknown }).result;
    });
  } catch {
    return undefined;
  }
}

export async function runUpstashPipeline(
  config: UpstashConfig | undefined,
  commands: string[][],
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<unknown[] | undefined> {
  if (!config || commands.length === 0) return undefined;
  try {
    return await withAbortTimeout(timeoutMs, async (signal) => {
      const res = await (config.fetchImpl ?? fetch)(`${config.url}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(commands),
        signal,
      });
      if (!res.ok) return undefined;
      const body = (await res.json()) as { result?: unknown }[];
      return Array.isArray(body) ? body.map((item) => item?.result) : undefined;
    });
  } catch {
    return undefined;
  }
}
