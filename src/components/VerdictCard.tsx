import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import type { SubnetDueDiligenceReport } from "../../shared/schema";
import { formatRelativeAge } from "../lib/format";
import { METRIC_GLIDE } from "../lib/motion";
import { cn } from "../lib/utils";
import { NumberCounter } from "./ui/NumberCounter";

interface VerdictCardProps {
  report: SubnetDueDiligenceReport;
  className?: string;
}

const CACHE_LABEL: Record<SubnetDueDiligenceReport["cacheSource"], string> = {
  live: "Live snapshot",
  redis: "Redis cache",
  memory: "Memory cache",
  "local-file": "Local cache",
  prewarmed: "Pre-warmed",
};

function riskBarClass(level: SubnetDueDiligenceReport["risk"]["level"]) {
  switch (level) {
    case "LOW":
      return "bg-risk-low";
    case "MEDIUM":
      return "bg-risk-medium";
    case "HIGH":
      return "bg-risk-high";
  }
}

export function VerdictCard({ report, className }: VerdictCardProps) {
  const reducedMotion = useReducedMotion();
  const { risk, synthesis } = report;
  const barClass = riskBarClass(risk.level);

  const greenFlags =
    synthesis && synthesis.greenFlags.length > 0
      ? synthesis.greenFlags
      : risk.breakdown.filter((f) => f.delta < 0).map((f) => f.reason);

  const redFlags =
    synthesis && synthesis.redFlags.length > 0
      ? synthesis.redFlags
      : risk.breakdown.filter((f) => f.delta > 0).map((f) => f.reason);

  return (
    <article
      className={cn(
        "apple-card flex min-w-0 flex-col justify-between gap-6 p-5 sm:p-6",
        className,
      )}
    >
      {/* Top Subnet Identity */}
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md border border-[var(--border-card)] bg-surface px-2 py-0.5 font-mono text-[12px] font-semibold text-primary">
            SN{report.netuid}
          </span>
          <h2 className="truncate text-[20px] leading-tight font-semibold tracking-[-0.02em] text-primary sm:text-[22px]">
            {report.subnetName}
          </h2>
        </div>
        <p className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-secondary">
          <span>{CACHE_LABEL[report.cacheSource]}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3 stroke-[1.6]" aria-hidden="true" />
            <span>Updated {formatRelativeAge(report.generatedAt)}</span>
          </span>
        </p>
      </div>

      {/* Deterministic Score KPI (32px SemiBold tabular-nums) + Clean Progress Track */}
      <div className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-medium text-secondary">Deterministic Risk Score</p>
            <div className="mt-1 flex items-baseline gap-1.5">
              <NumberCounter
                value={risk.score}
                className="font-sans text-[32px] leading-none font-semibold tracking-[-0.03em] tabular-nums text-primary"
              />
              <span className="font-sans text-[14px] font-medium tabular-nums text-secondary">
                / 100
              </span>
            </div>
          </div>

          <span className="text-[12px] font-medium text-secondary">
            {risk.breakdown.length} active factor{risk.breakdown.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
            <motion.div
              initial={false}
              animate={{ scaleX: Math.max(0.02, Math.min(1, risk.score / 100)) }}
              transition={reducedMotion ? { duration: 0 } : METRIC_GLIDE}
              style={{ transformOrigin: "left" }}
              className={cn("h-full w-full rounded-full transition-colors duration-700", barClass)}
            />
          </div>
          <div className="flex justify-between font-sans text-[12px] font-medium tabular-nums text-secondary">
            <span>0 Safe</span>
            <span>35 Caution</span>
            <span>65 High</span>
            <span>100</span>
          </div>
        </div>
      </div>

      {/* Green vs Red Flags Split */}
      <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-card)] pt-4 sm:grid-cols-2 sm:gap-6">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-primary">
            <CheckCircle2 className="size-4 shrink-0 stroke-[1.6] text-risk-low" aria-hidden="true" />
            <span>Green Flags</span>
          </h3>
          {greenFlags.length === 0 ? (
            <p className="mt-1.5 text-[14px] leading-relaxed text-secondary">
              No green flags verified yet.
            </p>
          ) : (
            <ul className="mt-1.5 space-y-1.5 text-[14px] leading-relaxed text-primary/90">
              {greenFlags.map((flag, idx) => (
                <li key={idx} className="break-words">
                  {flag}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-primary">
            <XCircle className="size-4 shrink-0 stroke-[1.6] text-risk-high" aria-hidden="true" />
            <span>Red Flags</span>
          </h3>
          {redFlags.length === 0 ? (
            <p className="mt-1.5 text-[14px] leading-relaxed text-secondary">
              No red flags detected.
            </p>
          ) : (
            <ul className="mt-1.5 space-y-1.5 text-[14px] leading-relaxed text-primary/90">
              {redFlags.map((flag, idx) => (
                <li key={idx} className="break-words">
                  {flag}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </article>
  );
}

interface ScoreBreakdownCardProps {
  report: SubnetDueDiligenceReport;
  className?: string;
}

export function ScoreBreakdownCard({ report, className }: ScoreBreakdownCardProps) {
  const { risk } = report;

  return (
    <article
      className={cn("apple-card flex min-w-0 flex-col gap-4 p-5 sm:p-6", className)}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-primary sm:text-[16px]">
          Score Breakdown
        </h2>
        <span className="text-[12px] font-medium tabular-nums text-secondary">
          Base 50 · {risk.breakdown.length} factor{risk.breakdown.length === 1 ? "" : "s"}
        </span>
      </div>

      {risk.breakdown.length === 0 ? (
        <p className="py-4 text-[14px] leading-relaxed text-secondary">
          No risk modifiers triggered (neutral score 50).
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border-card)]">
          {risk.breakdown.map((factor, idx) => {
            const isRed = factor.delta > 0;
            return (
              <li
                key={`${factor.label}-${idx}`}
                className="flex items-start justify-between gap-4 py-3 first:pt-1 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-primary">{factor.label}</p>
                  <p className="mt-0.5 break-words text-[13px] leading-snug text-secondary">
                    {factor.reason}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 font-sans text-[14px] tabular-nums",
                    isRed ? "font-bold text-risk-high-text" : "font-semibold text-risk-low-text",
                  )}
                >
                  {isRed ? `+${factor.delta}` : factor.delta}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
