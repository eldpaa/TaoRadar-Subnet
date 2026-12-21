import { describe, expect, test } from "bun:test";
import { calculateRiskAssessment } from "../server/risk-engine";
import type {
  ChutesSynthesisResult,
  DesearchEvidenceBundle,
  EvidenceItem,
  SubnetOnChainMetrics,
} from "../shared/schema";

const web: EvidenceItem = { title: "Site", snippet: "", url: "https://example.com", sourceType: "web" };
const github: EvidenceItem = { title: "Repo", snippet: "", url: "https://github.com/example/repo", sourceType: "github" };
const docs: EvidenceItem = { title: "Docs", snippet: "", url: "https://docs.example.com", sourceType: "docs" };

function onChain(over: Partial<SubnetOnChainMetrics> = {}): SubnetOnChainMetrics {
  return {
    netuid: 1,
    activeNeurons: 100,
    maxNeurons: 256,
    explorerSubnetUrl: "https://taostats.io/subnets/1",
    source: "subtensor-rpc",
    fetchedAt: "2026-12-11T00:00:00.000Z",
    ...over,
  };
}

function evidence(officialLinks: EvidenceItem[]): DesearchEvidenceBundle {
  return { netuid: 1, queriesUsed: [], officialLinks, socialSignals: [], fetchedAt: "2026-12-11T00:00:00.000Z" };
}

function synthesis(over: Partial<ChutesSynthesisResult> = {}): ChutesSynthesisResult {
  return {
    plainSummary: "s",
    productVsNarrativeVerdict: "early-stage",
    teamPubliclyIdentified: true,
    greenFlags: [],
    redFlags: [],
    keyRisksBeforeStaking: [],
    citationUrls: [],
    modelUsed: "m",
    ...over,
  };
}

describe("calculateRiskAssessment", () => {
  test("website only (no GitHub/docs) adds +15 and nothing else on neutral data", () => {
    const r = calculateRiskAssessment({ onChain: onChain(), evidence: evidence([web]), synthesis: synthesis() });
    expect(r.score).toBe(65);
    expect(r.breakdown.map((b) => b.delta)).toEqual([15]);
    expect(r.breakdown[0]?.reason).toBe("No public GitHub or docs link verified");
  });

  test("worst case clamps to 100 with all six red factors", () => {
    const r = calculateRiskAssessment({
      onChain: onChain({
        topMinerEmissionSharePct: 90,
        topValidatorStakeSharePct: 95,
        activeNeurons: 10,
        maxNeurons: 256,
      }),
      evidence: evidence([]),
      synthesis: synthesis({ teamPubliclyIdentified: false, productVsNarrativeVerdict: "narrative-heavy" }),
    });
    expect(r.score).toBe(100);
    expect(r.level).toBe("HIGH");
    expect(r.breakdown.map((b) => b.delta)).toEqual([20, 10, 10, 15, 10, 15]);
    expect(r.breakdown[0]?.reason).toBe("High miner emission concentration (>60% in top 3)");
    expect(r.breakdown[1]?.reason).toBe("High validator stake concentration (>70% in top 3)");
    expect(r.breakdown[2]?.reason).toBe("Low active neuron participation (<20% capacity)");
    expect(r.breakdown[4]?.reason).toBe("Team/founder public background not verified");
    expect(r.breakdown[5]?.reason).toBe("Evidence leans narrative-heavy over working product");
  });

  test("best case applies all four green factors => 5 LOW", () => {
    const r = calculateRiskAssessment({
      onChain: onChain({ topMinerEmissionSharePct: 20, activeNeurons: 200, maxNeurons: 256 }),
      evidence: evidence([web, github]),
      synthesis: synthesis({ productVsNarrativeVerdict: "verified-product" }),
    });
    expect(r.score).toBe(5);
    expect(r.level).toBe("LOW");
    expect(r.breakdown.map((b) => b.delta)).toEqual([-15, -15, -10, -5]);
  });

  test("onChain null adds +5 with the unavailable reason", () => {
    const r = calculateRiskAssessment({ onChain: null, evidence: evidence([web, docs]), synthesis: synthesis() });
    expect(r.score).toBe(40);
    expect(r.breakdown.map((b) => b.reason)).toContain(
      "On-chain metrics temporarily unavailable — verify manually",
    );
  });

  test("maxNeurons = 0 yields no neuron factor and no NaN", () => {
    const r = calculateRiskAssessment({
      onChain: onChain({ activeNeurons: 0, maxNeurons: 0 }),
      evidence: evidence([github]),
      synthesis: null,
    });
    expect(Number.isNaN(r.score)).toBe(false);
    expect(r.breakdown.some((b) => b.reason.includes("neuron participation"))).toBe(false);
  });

  test("null evidence counts as no verified links (+15)", () => {
    const r = calculateRiskAssessment({ onChain: onChain(), evidence: null, synthesis: null });
    expect(r.score).toBe(65);
  });

  test("level thresholds: 30 LOW, 35 MEDIUM, 60 MEDIUM, 65 HIGH", () => {
    const s30 = calculateRiskAssessment({
      onChain: onChain({ activeNeurons: 200, maxNeurons: 256 }),
      evidence: evidence([web, github]),
      synthesis: null,
    });
    expect(s30.score).toBe(30);
    expect(s30.level).toBe("LOW");

    const s35 = calculateRiskAssessment({ onChain: onChain(), evidence: evidence([web, github]), synthesis: null });
    expect(s35.score).toBe(35);
    expect(s35.level).toBe("MEDIUM");

    const s60 = calculateRiskAssessment({
      onChain: onChain({ activeNeurons: 200, maxNeurons: 256 }),
      evidence: evidence([]),
      synthesis: null,
    });
    expect(s60.score).toBe(60);
    expect(s60.level).toBe("MEDIUM");

    const s65 = calculateRiskAssessment({ onChain: onChain(), evidence: evidence([]), synthesis: null });
    expect(s65.score).toBe(65);
    expect(s65.level).toBe("HIGH");
  });
});
