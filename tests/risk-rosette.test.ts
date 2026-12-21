import { describe, expect, test } from "bun:test";
import type { SubnetDueDiligenceReport } from "../shared/schema";
import { deriveRosetteAxes } from "../src/lib/risk-rosette";

function makeReport(overrides: Partial<SubnetDueDiligenceReport> = {}): SubnetDueDiligenceReport {
  return {
    netuid: 64,
    subnetName: "Chutes",
    generatedAt: "2026-12-13T10:00:00.000Z",
    cached: true,
    cacheSource: "prewarmed",
    subnetsUsed: ["SN22", "SN64"],
    providerMeta: [],
    warnings: [],
    risk: { score: 25, level: "LOW", breakdown: [] },
    onChain: {
      netuid: 64,
      subnetName: "Chutes",
      ownerAddress: "5FRYKhbmfXPDoHdUUDMx27E3HuMvAzwjzFMMq3rNurUhAyS9",
      activeNeurons: 256,
      maxNeurons: 256,
      emissionSharePct: 3.4,
      totalStakeTao: 186446,
      topMinerEmissionSharePct: 24.5,
      topValidatorStakeSharePct: 44.0,
      explorerSubnetUrl: "https://taostats.io/subnets/64",
      source: "subtensor-rpc",
      fetchedAt: "2026-12-13T10:00:00.000Z",
    },
    evidence: {
      netuid: 64,
      queriesUsed: [],
      officialLinks: [
        { title: "GitHub", snippet: "", url: "https://github.com/chutes", sourceType: "github" },
        { title: "Site", snippet: "", url: "https://chutes.ai", sourceType: "web" },
      ],
      socialSignals: [],
      fetchedAt: "2026-12-13T10:00:00.000Z",
    },
    synthesis: null,
    ...overrides,
  };
}

describe("deriveRosetteAxes", () => {
  test("maps all four axes to safe on healthy decentralized subnet with verified proof", () => {
    const axes = deriveRosetteAxes(makeReport());
    expect(axes.map((a) => a.status)).toEqual(["safe", "safe", "safe", "safe"]);
    expect(axes[0].valueLabel).toBe("24.5%");
    expect(axes[1].valueLabel).toBe("44.0%");
    expect(axes[2].valueLabel).toBe("2 verified");
    expect(axes[3].valueLabel).toBe("100%");
  });

  test("maps high concentration, missing evidence, and low neurons to danger", () => {
    const axes = deriveRosetteAxes(
      makeReport({
        onChain: {
          netuid: 99,
          activeNeurons: 12,
          maxNeurons: 256,
          topMinerEmissionSharePct: 81.2,
          topValidatorStakeSharePct: 92.4,
          explorerSubnetUrl: "https://taostats.io/subnets/99",
          source: "subtensor-rpc",
          fetchedAt: "2026-12-13T10:00:00.000Z",
        },
        evidence: null,
      }),
    );
    expect(axes.map((a) => a.status)).toEqual(["danger", "danger", "danger", "danger"]);
  });

  test("maps mid-range concentration, web-only evidence, and medium neurons to caution", () => {
    const axes = deriveRosetteAxes(
      makeReport({
        onChain: {
          netuid: 50,
          activeNeurons: 128,
          maxNeurons: 256,
          topMinerEmissionSharePct: 48.0,
          topValidatorStakeSharePct: 62.0,
          explorerSubnetUrl: "https://taostats.io/subnets/50",
          source: "subtensor-rpc",
          fetchedAt: "2026-12-13T10:00:00.000Z",
        },
        evidence: {
          netuid: 50,
          queriesUsed: [],
          officialLinks: [{ title: "Site", snippet: "", url: "https://example.com", sourceType: "web" }],
          socialSignals: [],
          fetchedAt: "2026-12-13T10:00:00.000Z",
        },
      }),
    );
    expect(axes.map((a) => a.status)).toEqual(["caution", "caution", "caution", "caution"]);
  });

  test("gracefully marks on-chain axes unavailable when onChain is null", () => {
    const axes = deriveRosetteAxes(makeReport({ onChain: null }));
    expect(axes[0].status).toBe("unavailable");
    expect(axes[1].status).toBe("unavailable");
    expect(axes[2].status).toBe("safe");
    expect(axes[3].status).toBe("unavailable");
  });
});
