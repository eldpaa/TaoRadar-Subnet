import { useEffect, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Cpu,
  ExternalLink,
  Link2,
  ThumbsUp,
  UserCheck,
  UserX,
} from "lucide-react";
import type { ChutesSynthesisResult, FeedbackCounts } from "../../shared/schema";
import { submitFeedback } from "../lib/api";
import { FLUID_SPRING, SNAPPY_EASE_OUT, TAP_FEEDBACK } from "../lib/motion";
import { cn } from "../lib/utils";

interface SynthesisBriefCardProps {
  netuid: number;
  synthesis: ChutesSynthesisResult | null;
  expanded?: boolean;
  className?: string;
}

const VERDICT_META: Record<
  ChutesSynthesisResult["productVsNarrativeVerdict"],
  { label: string; badgeClass: string; dotClass: string }
> = {
  "verified-product": {
    label: "Verified Product",
    badgeClass: "border-risk-low/35 bg-risk-low/10 text-risk-low-text",
    dotClass: "bg-risk-low",
  },
  "early-stage": {
    label: "Early Stage",
    badgeClass: "border-[var(--border-card)] bg-surface text-primary",
    dotClass: "bg-secondary",
  },
  "narrative-heavy": {
    label: "Narrative-Heavy",
    badgeClass: "border-risk-high/35 bg-risk-high/10 font-bold text-risk-high-text",
    dotClass: "bg-risk-high",
  },
  "insufficient-data": {
    label: "Insufficient Data",
    badgeClass: "border-risk-medium/35 bg-risk-medium/10 text-risk-medium-text",
    dotClass: "bg-risk-medium",
  },
};

const FLIP_TO_YES_CLICK = 4;

export function SynthesisBriefCard({
  netuid,
  synthesis,
  expanded = false,
  className,
}: SynthesisBriefCardProps) {
  const reducedMotion = useReducedMotion();
  const [submitting, setSubmitting] = useState(false);
  const [vote, setVote] = useState<boolean | null>(null);
  const [selectedButton, setSelectedButton] = useState<"yes" | "no" | null>(null);
  const [counts, setCounts] = useState<FeedbackCounts | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [swapped, setSwapped] = useState(false);
  const [dodgeCount, setDodgeCount] = useState(0);

  const allYes = dodgeCount >= FLIP_TO_YES_CLICK;

  useEffect(() => {
    setVote(null);
    setSelectedButton(null);
    setCounts(null);
    setFeedbackError(null);
    setSwapped(false);
    setDodgeCount(0);
  }, [netuid]);

  function handleNoClick() {
    if (submitting || vote === true) return;
    if (allYes) {
      void handleFeedback(true, "no");
      return;
    }
    const nextCount = dodgeCount + 1;
    setDodgeCount(nextCount);
    if (nextCount < FLIP_TO_YES_CLICK) {
      setSwapped((prev) => !prev);
    }
  }

  async function handleFeedback(helpful: boolean, slot: "yes" | "no") {
    if (submitting) return;
    setSubmitting(true);
    setFeedbackError(null);
    try {
      const res = await submitFeedback({ netuid, helpful });
      setVote(helpful);
      setSelectedButton(slot);
      setCounts(res.counts);
    } catch (error) {
      setFeedbackError(error instanceof Error ? error.message : "Could not record feedback");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <article
      className={cn("apple-card flex min-w-0 flex-col justify-between gap-5 p-5 sm:p-6", className)}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-primary sm:text-[16px]">
            <Cpu className="size-4 shrink-0 stroke-[1.6] text-secondary" aria-hidden="true" />
            <span>30-Second Brief (SN64)</span>
          </h2>

          {synthesis && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold",
                VERDICT_META[synthesis.productVsNarrativeVerdict].badgeClass,
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  VERDICT_META[synthesis.productVsNarrativeVerdict].dotClass,
                )}
                aria-hidden="true"
              />
              <span>{VERDICT_META[synthesis.productVsNarrativeVerdict].label}</span>
            </span>
          )}
        </div>

        {synthesis === null ? (
          <div className="space-y-2 py-2">
            <p className="text-[15px] font-semibold text-primary">
              SN64 Chutes synthesis unavailable
            </p>
            <p className="max-w-[60ch] text-[14px] leading-relaxed text-secondary">
              The LLM synthesis step was skipped or timed out. Deterministic risk scoring and
              on-chain metrics remain independently verifiable in the Bento cards.
            </p>
          </div>
        ) : (
          <div
            className={cn(
              "grid grid-cols-1 gap-5",
              expanded && "lg:grid-cols-12 lg:gap-8",
            )}
          >
            <div className={cn("space-y-4", expanded && "lg:col-span-7")}>
              <div className="flex flex-wrap items-center gap-3 text-[13px] text-secondary">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {synthesis.teamPubliclyIdentified ? (
                    <>
                      <UserCheck className="size-4 stroke-[1.6] text-risk-low" aria-hidden="true" />
                      <span>Team Publicly Identified</span>
                    </>
                  ) : (
                    <>
                      <UserX className="size-4 stroke-[1.6] text-risk-medium" aria-hidden="true" />
                      <span>Team Identity Unverified</span>
                    </>
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <span className="max-w-full truncate font-mono text-[12px] text-secondary">
                  {synthesis.modelUsed}
                </span>
              </div>

              <p className="max-w-[65ch] break-words text-[15px] leading-[1.6] text-primary">
                {synthesis.plainSummary}
              </p>
            </div>

            <div
              className={cn(
                "space-y-5 border-t border-[var(--border-card)] pt-5",
                expanded && "lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7",
              )}
            >
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-secondary">
                  <AlertCircle className="size-3.5 stroke-[1.6] text-risk-medium" aria-hidden="true" />
                  <span>Key Risks Before Staking</span>
                </h3>
                {synthesis.keyRisksBeforeStaking.length === 0 ? (
                  <p className="text-[14px] leading-relaxed text-secondary">
                    No additional risks highlighted.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-[14px] leading-relaxed text-primary/90">
                    {synthesis.keyRisksBeforeStaking.map((riskItem, idx) => (
                      <li key={idx} className="break-words">
                        • {riskItem}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2 border-t border-[var(--border-card)] pt-4">
                <h3 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-secondary">
                  <Link2 className="size-3.5 stroke-[1.6] text-secondary" aria-hidden="true" />
                  <span>Verified Citations ({synthesis.citationUrls.length})</span>
                </h3>
                {synthesis.citationUrls.length === 0 ? (
                  <p className="text-[14px] leading-relaxed text-secondary">
                    No verified source URLs attached.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {synthesis.citationUrls.map((url) => (
                      <li key={url} className="min-w-0">
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="eth-link inline-flex max-w-full items-center gap-1.5 font-mono text-[12px] text-primary underline decoration-[var(--border-card)] underline-offset-4 transition-colors duration-150"
                        >
                          <span className="truncate">{url}</span>
                          <ExternalLink className="size-3.5 shrink-0 stroke-[1.6] text-secondary" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <footer className="border-t border-[var(--border-card)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-secondary">Was this brief helpful?</span>
          <LayoutGroup id={`brief-feedback-${netuid}`}>
            <div className="relative flex items-center gap-2">
              {(swapped ? (["no", "yes"] as const) : (["yes", "no"] as const)).map((kind) =>
                kind === "yes" ? (
                  <motion.button
                    key="yes"
                    type="button"
                    layout={reducedMotion ? false : "position"}
                    transition={{ layout: FLUID_SPRING }}
                    disabled={submitting || (vote === true && selectedButton !== "yes")}
                    onClick={() => handleFeedback(true, "yes")}
                    aria-pressed={vote === true && selectedButton === "yes"}
                    whileTap={TAP_FEEDBACK}
                    className={cn(
                      "relative z-0 inline-flex h-9 min-w-[76px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors disabled:cursor-default disabled:opacity-50",
                      vote === true && selectedButton === "yes"
                        ? "border-risk-low/40 bg-risk-low/10 text-risk-low-text"
                        : "border-[var(--border-card)] bg-surface text-primary hover:border-secondary",
                    )}
                  >
                    <ThumbsUp className="size-3.5 shrink-0 stroke-[1.6]" aria-hidden="true" />
                    <span>Yes</span>
                  </motion.button>
                ) : (
                  <motion.button
                    key="no"
                    type="button"
                    layout={reducedMotion ? false : "position"}
                    transition={{ layout: FLUID_SPRING }}
                    disabled={submitting || (vote === true && selectedButton !== "no")}
                    onClick={handleNoClick}
                    aria-pressed={allYes && vote === true && selectedButton === "no"}
                    whileTap={TAP_FEEDBACK}
                    className={cn(
                      "relative z-10 inline-flex h-9 min-w-[76px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors disabled:cursor-default disabled:opacity-50",
                      allYes && vote === true && selectedButton === "no"
                        ? "border-risk-low/40 bg-risk-low/10 text-risk-low-text"
                        : "border-[var(--border-card)] bg-surface text-primary hover:border-secondary",
                    )}
                  >
                    <motion.span
                      initial={false}
                      animate={{ rotate: allYes ? 0 : 180 }}
                      transition={reducedMotion ? { duration: 0 } : FLUID_SPRING}
                      className="inline-flex shrink-0"
                      aria-hidden="true"
                    >
                      <ThumbsUp className="size-3.5 stroke-[1.6]" />
                    </motion.span>
                    <span className="relative inline-flex overflow-hidden">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                          key={allYes ? "converted-yes" : "no-label"}
                          initial={
                            reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.92 }
                          }
                          animate={
                            reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }
                          }
                          exit={
                            reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.92 }
                          }
                          transition={reducedMotion ? { duration: 0.15 } : SNAPPY_EASE_OUT}
                          className="inline-block"
                        >
                          {allYes ? "Yes" : "No"}
                        </motion.span>
                      </AnimatePresence>
                    </span>
                  </motion.button>
                ),
              )}
            </div>
          </LayoutGroup>
        </div>

        {counts && (
          <p role="status" className="mt-2.5 font-mono text-[12px] text-secondary">
            Feedback recorded for SN{netuid} ({counts.helpful}/{counts.total} marked helpful).
          </p>
        )}
        {feedbackError && (
          <p role="alert" className="mt-2.5 text-[13px] font-bold text-risk-high-text">
            {feedbackError}
          </p>
        )}
      </footer>
    </article>
  );
}
