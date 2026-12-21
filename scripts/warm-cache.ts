import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_PREWARMED_DIR } from "../server/cache";
import { PREWARMED_NETUIDS } from "../server/data/subnet-directory";
import { createReportOrchestrator } from "../server/orchestrator";
import type { SubnetDueDiligenceReport } from "../shared/schema";

const requested = process.argv.slice(2).map(Number);
const netuids = requested.length > 0 ? requested : PREWARMED_NETUIDS;

async function main(): Promise<number> {
  mkdirSync(DEFAULT_PREWARMED_DIR, { recursive: true });
  const generate = createReportOrchestrator();
  let failures = 0;

  for (const netuid of netuids) {
    try {
      const live = await generate({ netuid, refresh: true, bypassCache: true });
      const report: SubnetDueDiligenceReport = { ...live, cached: true, cacheSource: "prewarmed" };
      const path = join(DEFAULT_PREWARMED_DIR, `sn-${netuid}.json`);
      writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`);

      const providers = report.providerMeta.map((m) => `${m.id}=${m.status}`).join(" ");
      console.log(`SN${netuid} ${report.subnetName} | risk ${report.risk.score} ${report.risk.level} | ${providers}`);
    } catch (error) {
      failures++;
      console.error(`SN${netuid} FAILED: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(`\nWrote ${netuids.length - failures}/${netuids.length} files to ${DEFAULT_PREWARMED_DIR}`);
  return failures === 0 ? 0 : 1;
}

process.exit(await main());
