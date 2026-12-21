import type { SubnetDueDiligenceReport } from "../../shared/schema";

export type RosetteStatus = "safe" | "caution" | "danger" | "unavailable";

export interface RosetteAxis {
  id: "miner" | "validator" | "evidence" | "neurons";
  label: string;
  shortLabel: string;
  status: RosetteStatus;
  valueLabel: string;
  detail: string;
}

function isFiniteNum(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value);
}

export function deriveRosetteAxes(
  report: SubnetDueDiligenceReport,
): [RosetteAxis, RosetteAxis, RosetteAxis, RosetteAxis] {
  const { onChain, evidence } = report;

  // 1. Miner Decentralization (Top-3 miner emission share)
  const minerPct = onChain?.topMinerEmissionSharePct;
  let minerAxis: RosetteAxis;
  if (isFiniteNum(minerPct)) {
    const status: RosetteStatus = minerPct > 60 ? "danger" : minerPct < 35 ? "safe" : "caution";
    const detail =
      status === "danger"
        ? "High miner emission concentration (>60% in top 3)"
        : status === "safe"
          ? "Decentralized miner emission (<35% in top 3)"
          : "Moderate miner emission concentration (35–60% in top 3)";
    minerAxis = {
      id: "miner",
      label: "Miner Decentralization",
      shortLabel: "Miners",
      status,
      valueLabel: `${minerPct.toFixed(1)}%`,
      detail,
    };
  } else {
    minerAxis = {
      id: "miner",
      label: "Miner Decentralization",
      shortLabel: "Miners",
      status: "unavailable",
      valueLabel: "N/A",
      detail: "Top-3 miner emission metric unavailable from RPC",
    };
  }

  // 2. Validator Stake Distribution (Top-3 validator stake share)
  const valPct = onChain?.topValidatorStakeSharePct;
  let validatorAxis: RosetteAxis;
  if (isFiniteNum(valPct)) {
    const status: RosetteStatus = valPct > 70 ? "danger" : valPct <= 50 ? "safe" : "caution";
    const detail =
      status === "danger"
        ? "High validator stake concentration (>70% in top 3)"
        : status === "safe"
          ? "Balanced top-3 validator stake distribution (<=50%)"
          : "Elevated top-3 validator stake share (51–70%)";
    validatorAxis = {
      id: "validator",
      label: "Validator Stake",
      shortLabel: "Validators",
      status,
      valueLabel: `${valPct.toFixed(1)}%`,
      detail,
    };
  } else {
    validatorAxis = {
      id: "validator",
      label: "Validator Stake",
      shortLabel: "Validators",
      status: "unavailable",
      valueLabel: "N/A",
      detail: "Top-3 validator stake metric unavailable from RPC",
    };
  }

  // 3. Public Code & Documentation Proof (SN22 Evidence)
  const links = evidence?.officialLinks ?? [];
  const hasCodeOrDocs = links.some((l) => l.sourceType === "github" || l.sourceType === "docs");
  const hasWeb = links.some((l) => l.sourceType === "web");
  let evidenceAxis: RosetteAxis;
  if (hasCodeOrDocs && hasWeb) {
    evidenceAxis = {
      id: "evidence",
      label: "Code & Docs Proof",
      shortLabel: "Code Proof",
      status: "safe",
      valueLabel: `${links.length} verified`,
      detail: "Public GitHub/docs and official website verified via SN22",
    };
  } else if (hasCodeOrDocs) {
    evidenceAxis = {
      id: "evidence",
      label: "Code & Docs Proof",
      shortLabel: "Code Proof",
      status: "safe",
      valueLabel: `${links.length} link${links.length === 1 ? "" : "s"}`,
      detail: "Public GitHub repository or documentation verified via SN22",
    };
  } else if (hasWeb) {
    evidenceAxis = {
      id: "evidence",
      label: "Code & Docs Proof",
      shortLabel: "Code Proof",
      status: "caution",
      valueLabel: "Web only",
      detail: "Official website found, but no public GitHub or docs verified",
    };
  } else {
    evidenceAxis = {
      id: "evidence",
      label: "Code & Docs Proof",
      shortLabel: "Code Proof",
      status: "danger",
      valueLabel: "Unverified",
      detail:
        evidence === null
          ? "No public GitHub or docs verified in this snapshot (+15 risk)"
          : "No official website, GitHub, or docs found via SN22 (+15 risk)",
    };
  }

  // 4. Active Neuron Participation
  let neuronsAxis: RosetteAxis;
  if (onChain && onChain.maxNeurons > 0) {
    const pct = Math.min(100, Math.round((onChain.activeNeurons / onChain.maxNeurons) * 100));
    const status: RosetteStatus = pct >= 70 ? "safe" : pct < 20 ? "danger" : "caution";
    const detail =
      status === "safe"
        ? `Strong active neuron participation (${onChain.activeNeurons}/${onChain.maxNeurons})`
        : status === "danger"
          ? `Low active neuron participation (${onChain.activeNeurons}/${onChain.maxNeurons})`
          : `Moderate neuron capacity utilization (${onChain.activeNeurons}/${onChain.maxNeurons})`;
    neuronsAxis = {
      id: "neurons",
      label: "Neuron Participation",
      shortLabel: "Neurons",
      status,
      valueLabel: `${pct}%`,
      detail,
    };
  } else {
    neuronsAxis = {
      id: "neurons",
      label: "Neuron Participation",
      shortLabel: "Neurons",
      status: "unavailable",
      valueLabel: "N/A",
      detail: "Active neuron capacity unavailable from RPC",
    };
  }

  return [minerAxis, validatorAxis, evidenceAxis, neuronsAxis];
}
