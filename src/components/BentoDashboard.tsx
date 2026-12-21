import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ExternalLink } from "lucide-react";
import type { ProviderExecutionMeta, SubnetDueDiligenceReport } from "../../shared/schema";
import { SPRING_SNAPPY } from "../lib/animation";
import { formatRetryCooldown } from "../lib/format";
import { TAP_FEEDBACK } from "../lib/motion";
import type { DashboardView } from "./BriefTabsRail";
import { EvidenceProofCard } from "./EvidenceProofCard";
import { OnChainHealthCard } from "./OnChainHealthCard";
import { RiskRosetteCard } from "./RiskRosetteCard";
import { SynthesisBriefCard } from "./SynthesisBriefCard";
import { ScoreBreakdownCard, VerdictCard } from "./VerdictCard";
import { DotMorphPill } from "./ui/DotMorphPill";
import { MethodologyMorphIcon } from "./ui/MethodologyMorphIcon";
import { MotionLoader } from "./ui/MotionLoader";

interface BentoDashboardProps {
  report: SubnetDueDiligenceReport;
  activeView: DashboardView;
  instantSwap: boolean;
  loading: boolean;
  refreshing: boolean;
  cooldownLeft: number;
  refreshError: string | null;
  detailsOpen: boolean;
  onRefreshLive: () => void;
  onOpenDetails: (triggerEl: HTMLButtonElement) => void;
}

const CORE_PROVIDER_IDS = new Set<ProviderExecutionMeta["id"]>([
  "subtensor-rpc",
  "SN22-Desearch",
  "SN64-Chutes",
]);

function providerDotClass(status: ProviderExecutionMeta["status"]) {
  switch (status) {
    case "ok":
    case "cached":
      return "bg-risk-low";
    case "skipped":
      return "bg-risk-medium";
    case "failed":
      return "bg-risk-high";
  }
}

export function BentoDashboard({
  report,
  activeView,
  instantSwap,
  loading,
  refreshing,
  cooldownLeft,
  refreshError,
  detailsOpen,
  onRefreshLive,
  onOpenDetails,
}: BentoDashboardProps) {
  const reducedMotion = useReducedMotion();
  const skipMotion = Boolean(reducedMotion || instantSwap);
  const refreshBlocked = refreshing || loading || cooldownLeft > 0;
  const coreProviders = report.providerMeta.filter((p) => CORE_PROVIDER_IDS.has(p.id));
  const explorerUrl =
    report.onChain?.explorerSubnetUrl ?? `https://taostats.io/subnets/${report.netuid}`;

  return (
    <div className="space-y-4">
      {refreshError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-risk-high/40 bg-card px-4 py-3 text-[13px] font-bold text-risk-high-text"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 stroke-[1.6]" aria-hidden="true" />
          <span>{refreshError}</span>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeView}
          id={`dashboard-view-${activeView}`}
          initial={skipMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={skipMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={skipMotion ? { duration: 0 } : SPRING_SNAPPY}
          className="space-y-4"
        >
          {activeView === "overview" && (
            <>
              {/* Band 1: Asymmetrical 2:1 (Verdict 8 cols | Sterile Risk Rosette 4 cols) */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                <VerdictCard report={report} className="xl:col-span-8" />
                <RiskRosetteCard report={report} className="xl:col-span-4" />
              </div>

              {/* Band 2: Core Telemetry 7:5 (On-Chain KPIs + Thresholds | Score Breakdown) */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                <OnChainHealthCard
                  netuid={report.netuid}
                  onChain={report.onChain}
                  className="xl:col-span-7"
                />
                <ScoreBreakdownCard report={report} className="xl:col-span-5" />
              </div>

              {/* Band 3: Intelligence Split 6:6 (SN22 Public Evidence | SN64 30s Brief) */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                <EvidenceProofCard evidence={report.evidence} className="xl:col-span-6" />
                <SynthesisBriefCard
                  netuid={report.netuid}
                  synthesis={report.synthesis}
                  className="xl:col-span-6"
                />
              </div>

              {/* Band 4: Dual-Pane Telemetry & Direct Explorer Card (Ethbeat Footer Band ATM) */}
              <section
                aria-label="Pipeline telemetry and direct verification"
                className="apple-card grid grid-cols-1 divide-y divide-[var(--border-card)] md:grid-cols-12 md:divide-x md:divide-y-0"
              >
                <div className="flex flex-col justify-between gap-4 p-5 sm:p-6 md:col-span-7">
                  <div className="space-y-2">
                    <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-primary sm:text-[16px]">
                      Pipeline Telemetry &amp; Scoring Rubric
                    </h2>
                    <p className="max-w-[56ch] text-[14px] leading-relaxed text-secondary">
                      Every score is computed deterministically from Finney Subtensor state and
                      grounded evidence never invented by an LLM.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {coreProviders.map((provider) => (
                        <DotMorphPill
                          key={provider.id}
                          dotClassName={providerDotClass(provider.status)}
                        >
                          <span>{provider.id}</span>
                          <span className="text-secondary">
                            {provider.status === "ok" ? `${provider.latencyMs}ms` : provider.status}
                          </span>
                        </DotMorphPill>
                      ))}
                    </div>
                  </div>

                  <div>
                    <motion.button
                      type="button"
                      onPointerEnter={() => {
                        void import("./PipelineDetailsModal");
                      }}
                      onFocus={() => {
                        void import("./PipelineDetailsModal");
                      }}
                      onClick={(e) => onOpenDetails(e.currentTarget)}
                      whileTap={TAP_FEEDBACK}
                      className="inline-flex h-10 cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border-card)] bg-surface px-4 text-[13px] font-medium text-primary transition-colors duration-150 hover:border-secondary"
                    >
                      <MethodologyMorphIcon open={detailsOpen} />
                      <span>Inspect Pipeline &amp; Formula</span>
                    </motion.button>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-4 p-5 sm:p-6 md:col-span-5">
                  <div className="space-y-1.5">
                    <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-primary sm:text-[16px]">
                      Verify Independently On-Chain
                    </h2>
                    <p className="text-[14px] leading-relaxed text-secondary">
                      Cross-check SN{report.netuid} emissions, validator stake, and coldkey
                      activity directly on the Bittensor explorer.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center gap-2 rounded-xl bg-btn-bg px-4 text-[13px] font-medium text-btn-fg transition-opacity duration-150 hover:opacity-90 active:scale-[0.97]"
                    >
                      <span>Open on Taostats</span>
                      <ExternalLink className="size-3.5 stroke-[1.75]" aria-hidden="true" />
                    </a>

                    <motion.button
                      type="button"
                      disabled={refreshBlocked}
                      onClick={onRefreshLive}
                      whileTap={refreshBlocked ? undefined : TAP_FEEDBACK}
                      title={
                        cooldownLeft > 0
                          ? `Cooldown active (${formatRetryCooldown(cooldownLeft)})`
                          : "Refresh live subnet data"
                      }
                      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-card)] bg-surface px-3.5 text-[13px] font-medium text-primary transition-colors hover:border-secondary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <MotionLoader
                        variant="orbit"
                        size={14}
                        speed={2}
                        paused={!refreshing}
                        decorative
                      />
                      <span className="tabular-nums">
                        {refreshing
                          ? "Refreshing..."
                          : cooldownLeft > 0
                            ? formatRetryCooldown(cooldownLeft)
                            : "Refresh Live"}
                      </span>
                    </motion.button>
                  </div>
                </div>
              </section>
            </>
          )}

          {activeView === "onchain" && (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <OnChainHealthCard
                netuid={report.netuid}
                onChain={report.onChain}
                className="xl:col-span-8"
              />
              <RiskRosetteCard report={report} className="xl:col-span-4" />
            </div>
          )}

          {activeView === "evidence" && (
            <EvidenceProofCard evidence={report.evidence} expanded />
          )}

          {activeView === "brief" && (
            <SynthesisBriefCard
              netuid={report.netuid}
              synthesis={report.synthesis}
              expanded
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
