import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Activity, Check, Copy, ExternalLink } from "lucide-react";
import type { SubnetOnChainMetrics } from "../../shared/schema";
import { truncateAddress } from "../lib/format";
import { METRIC_GLIDE, TAP_FEEDBACK } from "../lib/motion";
import { cn } from "../lib/utils";
import { NumberCounter } from "./ui/NumberCounter";

const TAO_FORMAT: Intl.NumberFormatOptions = {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
};
const PCT_FORMAT: Intl.NumberFormatOptions = {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
};

interface OnChainHealthCardProps {
  netuid: number;
  onChain: SubnetOnChainMetrics | null;
  className?: string;
}

function isFiniteMetric(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value);
}

interface ThresholdMeterProps {
  label: string;
  value: number | undefined;
  thresholdPct: number;
  tone: "safe" | "caution" | "danger" | "neutral";
}

function ThresholdMeter({ label, value, thresholdPct, tone }: ThresholdMeterProps) {
  const reducedMotion = useReducedMotion();
  const clamped = isFiniteMetric(value) ? Math.max(0, Math.min(100, value)) : 0;
  const barColor =
    tone === "danger"
      ? "bg-risk-high"
      : tone === "caution"
        ? "bg-risk-medium"
        : tone === "safe"
          ? "bg-risk-low"
          : "bg-primary";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <span className="font-medium text-secondary">{label}</span>
        <span className="inline-flex items-center gap-2 font-sans font-semibold tabular-nums text-primary">
          {isFiniteMetric(value) ? (
            <NumberCounter value={value} suffix="%" format={PCT_FORMAT} />
          ) : (
            "Unavailable"
          )}
          <span className="text-[11px] font-medium text-secondary">
            limit {thresholdPct}%
          </span>
        </span>
      </div>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-surface">
        <motion.div
          initial={false}
          animate={{ scaleX: clamped / 100 }}
          transition={reducedMotion ? { duration: 0 } : METRIC_GLIDE}
          style={{ transformOrigin: "left" }}
          className={cn("h-full w-full rounded-full transition-colors duration-700", barColor)}
        />
        {/* Crisp 1px threshold marker notch */}
        <span
          aria-hidden="true"
          style={{ left: `${thresholdPct}%` }}
          className="pointer-events-none absolute top-0 bottom-0 w-px bg-primary/45"
        />
      </div>
    </div>
  );
}

export function OnChainHealthCard({ netuid, onChain, className }: OnChainHealthCardProps) {
  const reducedMotion = useReducedMotion();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setCopied(false);
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [netuid]);

  async function handleCopyOwner(address: string) {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 2000);
    } catch {
      setCopied(false);
    }
  }

  const fallbackSubnetUrl = `https://taostats.io/subnets/${netuid}`;
  const neuronPct =
    onChain && onChain.maxNeurons > 0
      ? Math.min(100, Math.round((onChain.activeNeurons / onChain.maxNeurons) * 100))
      : null;

  const minerTone =
    onChain && isFiniteMetric(onChain.topMinerEmissionSharePct)
      ? onChain.topMinerEmissionSharePct > 60
        ? "danger"
        : onChain.topMinerEmissionSharePct < 35
          ? "safe"
          : "caution"
      : "neutral";

  const validatorTone =
    onChain && isFiniteMetric(onChain.topValidatorStakeSharePct)
      ? onChain.topValidatorStakeSharePct > 70
        ? "danger"
        : onChain.topValidatorStakeSharePct <= 50
          ? "safe"
          : "caution"
      : "neutral";

  return (
    <article
      className={cn("apple-card flex min-w-0 flex-col gap-5 p-5 sm:p-6", className)}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-primary sm:text-[16px]">
          <Activity className="size-4 shrink-0 stroke-[1.6] text-secondary" aria-hidden="true" />
          <span className="truncate">On-Chain Health</span>
        </h2>

        <a
          href={onChain?.explorerSubnetUrl ?? fallbackSubnetUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="eth-link inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-secondary underline decoration-[var(--border-card)] underline-offset-4 transition-colors duration-150"
        >
          <span>Taostats</span>
          <ExternalLink className="size-3.5 stroke-[1.6]" aria-hidden="true" />
        </a>
      </div>

      {onChain === null ? (
        <div className="flex flex-1 flex-col justify-center space-y-3 py-4">
          <p className="text-[15px] font-semibold text-primary">
            On-chain metrics temporarily unavailable
          </p>
          <p className="max-w-[60ch] text-[14px] leading-relaxed text-secondary">
            Subtensor RPC timed out or could not decode chain state. Verify stake, emissions, and
            owner wallet transactions directly on Taostats.
          </p>
          <a
            href={fallbackSubnetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 w-fit items-center gap-2 rounded-xl border border-[var(--border-card)] bg-surface px-4 text-[13px] font-medium text-primary transition-colors hover:border-secondary active:scale-[0.97]"
          >
            <span>Open SN{netuid} on Taostats</span>
            <ExternalLink className="size-3.5 stroke-[1.6]" aria-hidden="true" />
          </a>
        </div>
      ) : (
        <>
          {/* 2x2 KPI Grid (24-28px SemiBold tabular-nums) */}
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 rounded-xl border border-[var(--border-card)] bg-surface p-4">
              <dt className="text-[12px] font-medium text-secondary">Pool Stake</dt>
              <dd className="mt-1 truncate font-sans text-[24px] leading-tight font-semibold tracking-[-0.025em] tabular-nums text-primary sm:text-[26px]">
                {isFiniteMetric(onChain.totalStakeTao) ? (
                  <NumberCounter value={onChain.totalStakeTao} prefix="τ " format={TAO_FORMAT} />
                ) : (
                  "Unavailable"
                )}
              </dd>
            </div>

            <div className="min-w-0 rounded-xl border border-[var(--border-card)] bg-surface p-4">
              <dt className="text-[12px] font-medium text-secondary">Network Emission Share</dt>
              <dd className="mt-1 truncate font-sans text-[24px] leading-tight font-semibold tracking-[-0.025em] tabular-nums text-primary sm:text-[26px]">
                {isFiniteMetric(onChain.emissionSharePct) ? (
                  <NumberCounter
                    value={onChain.emissionSharePct}
                    suffix="%"
                    format={PCT_FORMAT}
                  />
                ) : (
                  "Unavailable"
                )}
              </dd>
            </div>

            <div className="min-w-0 rounded-xl border border-[var(--border-card)] bg-surface p-4">
              <dt className="flex items-center gap-1.5 text-[12px] font-medium text-secondary">
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    minerTone === "danger"
                      ? "bg-risk-high"
                      : minerTone === "safe"
                        ? "bg-risk-low"
                        : minerTone === "caution"
                          ? "bg-risk-medium"
                          : "bg-secondary",
                  )}
                  aria-hidden="true"
                />
                <span>Top 3 Miner Emission</span>
              </dt>
              <dd
                className={cn(
                  "mt-1 truncate font-sans text-[24px] leading-tight tracking-[-0.025em] tabular-nums sm:text-[26px]",
                  minerTone === "danger"
                    ? "font-bold text-risk-high-text"
                    : minerTone === "safe"
                      ? "font-semibold text-risk-low-text"
                      : "font-semibold text-primary",
                )}
              >
                {isFiniteMetric(onChain.topMinerEmissionSharePct) ? (
                  <NumberCounter
                    value={onChain.topMinerEmissionSharePct}
                    suffix="%"
                    format={PCT_FORMAT}
                  />
                ) : (
                  "Unavailable"
                )}
              </dd>
            </div>

            <div className="min-w-0 rounded-xl border border-[var(--border-card)] bg-surface p-4">
              <dt className="flex items-center gap-1.5 text-[12px] font-medium text-secondary">
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    validatorTone === "danger"
                      ? "bg-risk-high"
                      : validatorTone === "safe"
                        ? "bg-risk-low"
                        : validatorTone === "caution"
                          ? "bg-risk-medium"
                          : "bg-secondary",
                  )}
                  aria-hidden="true"
                />
                <span>Top 3 Validator Stake</span>
              </dt>
              <dd
                className={cn(
                  "mt-1 truncate font-sans text-[24px] leading-tight tracking-[-0.025em] tabular-nums sm:text-[26px]",
                  validatorTone === "danger"
                    ? "font-bold text-risk-high-text"
                    : "font-semibold text-primary",
                )}
              >
                {isFiniteMetric(onChain.topValidatorStakeSharePct) ? (
                  <NumberCounter
                    value={onChain.topValidatorStakeSharePct}
                    suffix="%"
                    format={PCT_FORMAT}
                  />
                ) : (
                  "Unavailable"
                )}
              </dd>
            </div>
          </dl>

          {/* Honest On-Chain Concentration & Capacity Meters */}
          <div className="space-y-3.5 border-t border-[var(--border-card)] pt-4">
            <ThresholdMeter
              label="Miner Emission Concentration (Top 3)"
              value={onChain.topMinerEmissionSharePct}
              thresholdPct={60}
              tone={minerTone}
            />
            <ThresholdMeter
              label="Validator Stake Concentration (Top 3)"
              value={onChain.topValidatorStakeSharePct}
              thresholdPct={70}
              tone={validatorTone}
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="font-medium text-secondary">Active Neurons</span>
                <span className="inline-flex items-center font-sans font-semibold tabular-nums text-primary">
                  {neuronPct !== null ? (
                    <>
                      <NumberCounter value={onChain.activeNeurons} />
                      <span className="mx-1 text-secondary">/</span>
                      <NumberCounter value={onChain.maxNeurons} />
                      <span className="ml-2 text-[12px] font-medium text-secondary">
                        (<NumberCounter value={neuronPct} suffix="%" />)
                      </span>
                    </>
                  ) : (
                    "Unavailable"
                  )}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                <motion.div
                  initial={false}
                  animate={{ scaleX: (neuronPct ?? 0) / 100 }}
                  transition={reducedMotion ? { duration: 0 } : METRIC_GLIDE}
                  style={{ transformOrigin: "left" }}
                  className="h-full w-full rounded-full bg-primary"
                />
              </div>
            </div>
          </div>

          {/* Subnet Owner Coldkey (JetBrains Mono) */}
          <div className="space-y-2 border-t border-[var(--border-card)] pt-4">
            <p className="text-[12px] font-medium text-secondary">Subnet Owner Coldkey</p>
            {onChain.ownerAddress ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <code
                  title={onChain.ownerAddress}
                  className="truncate font-mono text-[13px] font-medium text-primary"
                >
                  {truncateAddress(onChain.ownerAddress)}
                </code>

                <div className="flex shrink-0 items-center gap-2">
                  <motion.button
                    type="button"
                    onClick={() => handleCopyOwner(onChain.ownerAddress!)}
                    aria-label="Copy owner address"
                    whileTap={TAP_FEEDBACK}
                    className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border-card)] bg-surface px-3 text-[12px] font-medium text-primary transition-colors hover:border-secondary"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      {copied ? (
                        <motion.span
                          key="copied"
                          initial={{ opacity: 0, scale: 0.94 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.94 }}
                          transition={{ duration: 0.14 }}
                          className="inline-flex items-center gap-1.5 text-risk-low-text"
                        >
                          <Check className="size-3.5 stroke-[1.75]" />
                          <span>Copied</span>
                        </motion.span>
                      ) : (
                        <motion.span
                          key="copy"
                          initial={{ opacity: 0, scale: 0.94 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.94 }}
                          transition={{ duration: 0.14 }}
                          className="inline-flex items-center gap-1.5"
                        >
                          <Copy className="size-3.5 stroke-[1.6] text-secondary" />
                          <span>Copy</span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>

                  {onChain.explorerOwnerUrl && (
                    <a
                      href={onChain.explorerOwnerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-card)] bg-surface px-3 text-[12px] font-medium text-primary transition-colors hover:border-secondary"
                    >
                      <span>Account</span>
                      <ExternalLink className="size-3.5 stroke-[1.6] text-secondary" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-secondary">Owner address unavailable from RPC.</p>
            )}
          </div>
        </>
      )}
    </article>
  );
}
