import type {
  ChutesSynthesisResult,
  DesearchEvidenceBundle,
  EvidenceItem,
  ProviderExecutionMeta,
  SubnetOnChainMetrics,
} from "../../shared/schema.js";
import type { ServerConfig } from "../config.js";

export interface OnChainProviderResult {
  metrics: SubnetOnChainMetrics | null;
  meta: ProviderExecutionMeta;
  warnings: string[];
}
export type OnChainProvider = (input: { netuid: number }) => Promise<OnChainProviderResult>;

export interface EvidenceProviderInput {
  netuid: number;
  subnetName: string;
  officialWebsiteHint?: string;
}
export interface EvidenceProviderResult {
  bundle: DesearchEvidenceBundle | null;
  meta: ProviderExecutionMeta;
  warnings: string[];
}
export type EvidenceProvider = (input: EvidenceProviderInput) => Promise<EvidenceProviderResult>;

export interface SynthesisProviderInput {
  netuid: number;
  subnetName: string;
  onChain: SubnetOnChainMetrics | null;
  evidence: DesearchEvidenceBundle | null;
}
export interface SynthesisProviderResult {
  synthesis: ChutesSynthesisResult | null;
  meta: ProviderExecutionMeta;
  warnings: string[];
}
export type SynthesisProvider = (input: SynthesisProviderInput) => Promise<SynthesisProviderResult>;

export interface ThirdSubnetProviderResult {
  extraSignals: EvidenceItem[];
  meta: ProviderExecutionMeta;
  warnings: string[];
}
export type ThirdSubnetProvider = (input: {
  netuid: number;
  subnetName: string;
}) => Promise<ThirdSubnetProviderResult>;

export interface ProviderFactoryOptions {
  config: ServerConfig;
  fetchImpl?: typeof fetch;
}

export function createMetaTracker(id: ProviderExecutionMeta["id"]) {
  const started = performance.now();
  const elapsedMs = () => Math.max(0, Math.round(performance.now() - started));
  const meta = (status: ProviderExecutionMeta["status"], note?: string): ProviderExecutionMeta => ({
    id,
    status,
    latencyMs: elapsedMs(),
    note,
  });
  return { elapsedMs, meta };
}
