import type {
  ChutesSynthesisResult,
  DesearchEvidenceBundle,
  RiskAssessment,
  RiskFactor,
  SubnetOnChainMetrics,
} from "../shared/schema.js";

export interface RiskInput {
  onChain: SubnetOnChainMetrics | null;
  evidence: DesearchEvidenceBundle | null;
  synthesis: ChutesSynthesisResult | null;
}

const BASE_SCORE = 50;

export function calculateRiskAssessment({ onChain, evidence, synthesis }: RiskInput): RiskAssessment {
  const breakdown: RiskFactor[] = [];
  const add = (label: string, delta: number, reason: string) => breakdown.push({ label, delta, reason });

  const hasCapacity = onChain !== null && onChain.maxNeurons > 0;
  const participation = hasCapacity ? onChain.activeNeurons / onChain.maxNeurons : undefined;

  if (onChain?.topMinerEmissionSharePct !== undefined && onChain.topMinerEmissionSharePct > 60) {
    add("Miner emission concentration", 20, "High miner emission concentration (>60% in top 3)");
  }
  if (onChain?.topValidatorStakeSharePct !== undefined && onChain.topValidatorStakeSharePct > 70) {
    add("Validator stake concentration", 10, "High validator stake concentration (>70% in top 3)");
  }
  if (participation !== undefined && participation < 0.2) {
    add("Neuron participation", 10, "Low active neuron participation (<20% capacity)");
  }

  const links = evidence?.officialLinks ?? [];
  const hasWeb = links.some((l) => l.sourceType === "web");
  const hasTechnical = links.some((l) => l.sourceType === "github" || l.sourceType === "docs");

  if (!hasTechnical) {
    add("Public GitHub/docs", 15, "No public GitHub or docs link verified");
  }
  if (synthesis?.teamPubliclyIdentified === false) {
    add("Team identity", 10, "Team/founder public background not verified");
  }
  if (synthesis?.productVsNarrativeVerdict === "narrative-heavy") {
    add("Narrative vs product", 15, "Evidence leans narrative-heavy over working product");
  }
  if (onChain === null) {
    add("On-chain data", 5, "On-chain metrics temporarily unavailable — verify manually");
  }

  if (hasWeb && hasTechnical) {
    add("Public footprint", -15, "Public website & technical docs/GitHub verified");
  }
  if (synthesis?.productVsNarrativeVerdict === "verified-product") {
    add("Working product", -15, "Working product/API footprint evidenced");
  }
  if (onChain?.topMinerEmissionSharePct !== undefined && onChain.topMinerEmissionSharePct < 35) {
    add("Miner decentralization", -10, "Healthy decentralized miner emission distribution");
  }
  if (participation !== undefined && participation >= 0.7) {
    add("Neuron participation", -5, "Strong active neuron participation");
  }

  const raw = BASE_SCORE + breakdown.reduce((sum, f) => sum + f.delta, 0);
  const score = Math.min(100, Math.max(0, raw));
  const level = score >= 65 ? "HIGH" : score >= 35 ? "MEDIUM" : "LOW";

  return { score, level, breakdown };
}
