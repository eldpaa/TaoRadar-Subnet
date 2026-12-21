import type { OnChainProvider, ProviderFactoryOptions } from "./types.js";

export function createTaostatsProvider({ config }: ProviderFactoryOptions): OnChainProvider {
  return async () => {
    const note = config.taostatsApiKey
      ? "Taostats provider slot reserved for Sprint 3 activation"
      : "TAOSTATS_API_KEY not configured (MVP uses free Subtensor RPC)";
    return { metrics: null, meta: { id: "taostats-api", status: "skipped", latencyMs: 0, note }, warnings: [] };
  };
}
