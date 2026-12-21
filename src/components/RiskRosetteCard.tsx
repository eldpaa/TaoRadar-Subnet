import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { SubnetDueDiligenceReport } from "../../shared/schema";
import { METRIC_GLIDE } from "../lib/motion";
import { deriveRosetteAxes, type RosetteAxis, type RosetteStatus } from "../lib/risk-rosette";
import { cn } from "../lib/utils";
import { NumberCounter } from "./ui/NumberCounter";

interface RiskRosetteCardProps {
  report: SubnetDueDiligenceReport;
  className?: string;
}

const STATUS_COLOR: Record<RosetteStatus, { stroke: string; dot: string; text: string; label: string }> = {
  safe: {
    stroke: "var(--risk-low)",
    dot: "bg-risk-low",
    text: "text-risk-low-text",
    label: "Safe",
  },
  caution: {
    stroke: "var(--risk-medium)",
    dot: "bg-risk-medium",
    text: "text-risk-medium-text",
    label: "Caution",
  },
  danger: {
    stroke: "var(--risk-high)",
    dot: "bg-risk-high",
    text: "font-bold text-risk-high-text",
    label: "High risk",
  },
  unavailable: {
    stroke: "var(--text-secondary)",
    dot: "bg-secondary/60",
    text: "text-secondary",
    label: "Unavailable",
  },
};

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, radius: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, radius, startAngle);
  const end = polarToCartesian(cx, cy, radius, endAngle);
  const largeArcFlag = endAngle - startAngle > 180 ? "1" : "0";
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const QUADRANTS: { id: RosetteAxis["id"]; startAngle: number; endAngle: number }[] = [
  { id: "miner", startAngle: 8, endAngle: 82 },
  { id: "validator", startAngle: 98, endAngle: 172 },
  { id: "evidence", startAngle: 188, endAngle: 262 },
  { id: "neurons", startAngle: 278, endAngle: 352 },
];

export function RiskRosetteCard({ report, className }: RiskRosetteCardProps) {
  const reducedMotion = useReducedMotion();
  const axes = useMemo(() => deriveRosetteAxes(report), [report]);
  const defaultFocus = useMemo(
    () => axes.find((a) => a.status === "danger")?.id ?? axes[0].id,
    [axes],
  );
  const [activeId, setActiveId] = useState<RosetteAxis["id"]>(defaultFocus);

  useEffect(() => {
    setActiveId(defaultFocus);
  }, [report.netuid, defaultFocus]);

  const activeAxis = axes.find((a) => a.id === activeId) ?? axes[0];
  const activeMeta = STATUS_COLOR[activeAxis.status];

  return (
    <article
      aria-label="Four-axis subnet risk rosette"
      className={cn("apple-card flex min-w-0 flex-col justify-between gap-4 p-5 sm:p-6", className)}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-primary sm:text-[16px]">
          Risk Profile
        </h2>
        <span className="text-[12px] font-medium text-secondary">4 dimensions</span>
      </div>

      {/* SmoothUI AIContextMeter-inspired 4-Segment Clean Ring */}
      <div className="flex flex-col items-center gap-4 sm:flex-row xl:flex-col">
        <div className="relative flex shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 180 180"
            className="size-[152px] select-none"
            role="img"
            aria-label={`Risk ring for SN${report.netuid}: ${axes
              .map((a) => `${a.shortLabel} ${a.status}`)
              .join(", ")}`}
          >
            {/* Subtle full monochrome track */}
            <circle
              cx="90"
              cy="90"
              r="66"
              fill="none"
              stroke="var(--border-card)"
              strokeOpacity={0.55}
              strokeWidth="6"
            />

            {/* Four clean rounded arc segments */}
            {QUADRANTS.map((q) => {
              const axis = axes.find((a) => a.id === q.id)!;
              const palette = STATUS_COLOR[axis.status];
              const isActive = activeId === q.id;
              const arcPath = describeArc(90, 90, 66, q.startAngle, q.endAngle);

              return (
                <g
                  key={q.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${axis.label}: ${axis.valueLabel} (${palette.label})`}
                  aria-pressed={isActive}
                  onMouseEnter={() => setActiveId(q.id)}
                  onFocus={() => setActiveId(q.id)}
                  onClick={() => setActiveId(q.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveId(q.id);
                    }
                  }}
                  className="cursor-pointer outline-none"
                >
                  {/* Wide transparent hit area for comfortable pointer & touch selection */}
                  <path d={arcPath} fill="none" stroke="transparent" strokeWidth="18" />
                  <motion.path
                    d={arcPath}
                    fill="none"
                    stroke={palette.stroke}
                    strokeLinecap="round"
                    initial={false}
                    animate={{
                      strokeWidth: isActive ? 8.5 : 6,
                      opacity: isActive ? 1 : 0.45,
                    }}
                    transition={reducedMotion ? { duration: 0 } : METRIC_GLIDE}
                  />
                </g>
              );
            })}
          </svg>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <NumberCounter
              value={report.risk.score}
              className="font-sans text-[28px] leading-none font-semibold tracking-[-0.03em] tabular-nums text-primary"
            />
            <span className="mt-1 text-[11px] font-medium text-secondary">/ 100</span>
          </div>
        </div>

        {/* 2x2 Quadrant Selector Pills */}
        <div className="grid w-full grid-cols-2 gap-2">
          {axes.map((axis) => {
            const meta = STATUS_COLOR[axis.status];
            const isActive = activeId === axis.id;
            return (
              <button
                key={axis.id}
                type="button"
                onMouseEnter={() => setActiveId(axis.id)}
                onClick={() => setActiveId(axis.id)}
                aria-pressed={isActive}
                className={cn(
                  "flex cursor-pointer flex-col rounded-xl border px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary",
                  isActive
                    ? "border-secondary/60 bg-surface"
                    : "border-[var(--border-card)] bg-card hover:bg-surface/60",
                )}
              >
                <span className="flex items-center gap-1.5 text-[12px] font-medium text-secondary">
                  <span className={cn("size-1.5 shrink-0 rounded-full", meta.dot)} aria-hidden="true" />
                  <span className="truncate">{axis.shortLabel}</span>
                </span>
                <span className="mt-0.5 truncate font-sans text-[13px] font-semibold tabular-nums text-primary">
                  {axis.valueLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Quadrant Readout Strip */}
      <div
        aria-live="polite"
        className="rounded-xl border border-[var(--border-card)] bg-surface px-3 py-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-semibold text-primary">{activeAxis.label}</span>
          <span className={cn("text-[12px] font-semibold", activeMeta.text)}>
            {activeMeta.label}
          </span>
        </div>
        <p className="mt-0.5 text-[12px] leading-snug text-secondary">{activeAxis.detail}</p>
      </div>
    </article>
  );
}
