import { getConfig, getPublicProviderHealth } from "../server/config";
import { AllProvidersFailedError, InvalidNetuidError, generateDueDiligenceReport } from "../server/orchestrator";

const arg = process.argv[2] ?? "64";
const netuid = Number(arg);

async function main(): Promise<number> {
  const config = getConfig();
  console.log(`Waskita smoke test — SN${arg}`);
  console.log("Provider config (booleans only):", getPublicProviderHealth(config));

  try {
    const report = await generateDueDiligenceReport({ netuid, refresh: true, bypassCache: true });

    console.log("\n=== SUMMARY ===");
    console.log(`Subnet:       SN${report.netuid} ${report.subnetName}`);
    console.log(`Risk:         ${report.risk.score}/100 (${report.risk.level})`);
    console.log(`Subnets used: ${report.subnetsUsed.join(", ") || "(none)"}`);
    console.log("Providers:");
    for (const m of report.providerMeta) {
      console.log(`  - ${m.id}: ${m.status} (${m.latencyMs}ms)${m.note ? ` — ${m.note}` : ""}`);
    }
    if (report.warnings.length > 0) {
      console.log("Warnings:");
      for (const w of report.warnings) console.log(`  - ${w}`);
    }

    console.log("\n=== FULL REPORT JSON ===");
    console.log(JSON.stringify(report, null, 2));
    return 0;
  } catch (error) {
    if (error instanceof InvalidNetuidError) {
      console.error(error.message);
    } else if (error instanceof AllProvidersFailedError) {
      console.error(`\n${error.message}`);
      for (const m of error.providerMeta) console.error(`  - ${m.id}: ${m.status} — ${m.note ?? ""}`);
      for (const w of error.warnings) console.error(`  ! ${w}`);
    } else {
      console.error("Unexpected error:", error instanceof Error ? error.message : error);
    }
    return 1;
  }
}

const code = await main();
process.exit(code);
