import type { ProviderExecutionMeta } from "../../shared/schema.js";
import type { ProviderFactoryOptions, ThirdSubnetProvider } from "./types.js";

export function createThirdSubnetProvider({ config }: ProviderFactoryOptions): ThirdSubnetProvider {
  return async () => {
    const meta: ProviderExecutionMeta = {
      id: "SN-Third",
      status: "skipped",
      latencyMs: 0,
      note: config.thirdSubnetProvider
        ? `Third subnet "${config.thirdSubnetProvider}" configured but not implemented yet`
        : "Third subnet slot not configured",
    };
    return { extraSignals: [], meta, warnings: [] };
  };
}
