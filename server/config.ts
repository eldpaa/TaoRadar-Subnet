export interface ServerConfig {
  desearchApiKey?: string;
  chutesApiKey?: string;
  chutesModel: string;
  chutesFallbackModel: string;
  subtensorRpcUrl: string;
  upstashRedisRestUrl?: string;
  upstashRedisRestToken?: string;
  taostatsApiKey?: string;
  thirdSubnetProvider?: string;
  thirdSubnetApiKey?: string;
  cacheTtlSeconds: number;
  forceRefreshCooldownSeconds: number;
  isVercel: boolean;
}

type Env = Record<string, string | undefined>;

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number(clean(value));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export function getConfig(env: Env = process.env): ServerConfig {
  return {
    desearchApiKey: clean(env.DESEARCH_API_KEY),
    chutesApiKey: clean(env.CHUTES_API_KEY),
    chutesModel: clean(env.CHUTES_MODEL) ?? "google/gemma-4-26B-A4B-it-TEE",
    chutesFallbackModel: clean(env.CHUTES_FALLBACK_MODEL) ?? "deepseek-ai/DeepSeek-V3-0324-TEE",
    subtensorRpcUrl: clean(env.SUBTENSOR_RPC_URL) ?? "wss://entrypoint-finney.opentensor.ai:443",
    upstashRedisRestUrl: clean(env.UPSTASH_REDIS_REST_URL)?.replace(/\/+$/, ""),
    upstashRedisRestToken: clean(env.UPSTASH_REDIS_REST_TOKEN),
    taostatsApiKey: clean(env.TAOSTATS_API_KEY),
    thirdSubnetProvider: clean(env.THIRD_SUBNET_PROVIDER),
    thirdSubnetApiKey: clean(env.THIRD_SUBNET_API_KEY),
    cacheTtlSeconds: positiveInt(env.CACHE_TTL_SECONDS, 28800),
    forceRefreshCooldownSeconds: positiveInt(env.FORCE_REFRESH_COOLDOWN_SECONDS, 3600),
    isVercel: env.VERCEL === "1",
  };
}

export function getPublicProviderHealth(config: ServerConfig) {
  return {
    rpc: true,
    sn22Configured: Boolean(config.desearchApiKey),
    sn64Configured: Boolean(config.chutesApiKey),
    redisConfigured: Boolean(config.upstashRedisRestUrl && config.upstashRedisRestToken),
    taostatsConfigured: Boolean(config.taostatsApiKey),
  };
}
