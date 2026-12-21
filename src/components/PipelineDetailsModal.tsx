import { useMemo, useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, CheckCircle2, MinusCircle, SlidersHorizontal, X, XCircle } from "lucide-react";
import type { ProviderExecutionMeta, SubnetDueDiligenceReport } from "../../shared/schema";
import { useElasticOverscroll } from "../hooks/useElasticOverscroll";
import { formatRelativeAge } from "../lib/format";
import { LUXURIOUS_SPRING, TAP_FEEDBACK } from "../lib/motion";

export interface ModalOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
  borderRadius: number;
  paddingLeft?: number;
}

interface PipelineDetailsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  report: SubnetDueDiligenceReport;
  origin: ModalOriginRect;
}

const RISK_RULES = [
  { factor: "Top-3 miner emission > 60%", delta: "+20" },
  { factor: "Top-3 validator stake > 70%", delta: "+10" },
  { factor: "Active neurons < 20% capacity", delta: "+10" },
  { factor: "No verified GitHub or docs link", delta: "+15" },
  { factor: "Team identity unverified", delta: "+10" },
  { factor: "Narrative-heavy verdict", delta: "+15" },
  { factor: "On-chain metrics unavailable", delta: "+5" },
  { factor: "Verified website + GitHub/docs", delta: "-15" },
  { factor: "Verified working product verdict", delta: "-15" },
  { factor: "Decentralized miner emission (< 35%)", delta: "-10" },
  { factor: "Strong active neurons (>= 70%)", delta: "-5" },
];

const LIQUID_EASE = [0.16, 1, 0.3, 1] as const;

function ProviderIcon({ status }: { status: ProviderExecutionMeta["status"] }) {
  switch (status) {
    case "ok":
    case "cached":
      return <CheckCircle2 className="size-4 shrink-0 stroke-[1.6] text-risk-low" aria-hidden="true" />;
    case "skipped":
      return <MinusCircle className="size-4 shrink-0 stroke-[1.6] text-risk-medium" aria-hidden="true" />;
    case "failed":
      return <XCircle className="size-4 shrink-0 stroke-[1.6] text-risk-high" aria-hidden="true" />;
  }
}

export function PipelineDetailsModal({
  open,
  onOpenChange,
  report,
  origin,
}: PipelineDetailsModalProps) {
  const reducedMotion = useReducedMotion();
  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  const scrollContentRef = useRef<HTMLDivElement | null>(null);

  useElasticOverscroll({
    scrollContainerRef: scrollBoxRef,
    contentRef: scrollContentRef,
    maxOffset: 26,
    enabled: open,
  });

  // Compute exact open modal target box so enter & exit morph symmetrically to/from the trigger button rect.
  const openBox = useMemo(() => {
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 820;
    const width = Math.min(576, Math.max(280, vw - 32));
    const height = Math.min(720, Math.round(vh * 0.84));
    return {
      left: Math.round((vw - width) / 2),
      top: Math.round((vh - height) / 2),
      width,
      height,
      borderRadius: 16,
    };
  }, [open, origin]);

  // Fit the traveling header title + icon cleanly inside the trigger button width without clipping.
  const closedTitleScale = useMemo(
    () => Math.max(0.62, Math.min(0.84, (origin.width - 24) / 285)),
    [origin.width],
  );

  const shellMorphTransition = reducedMotion
    ? { duration: 0.15 }
    : {
        duration: 0.68,
        ease: LIQUID_EASE,
      };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal forceMount>
        <AnimatePresence>
          {open && (
            <Dialog.Overlay key="methodology-overlay" asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={reducedMotion ? { duration: 0.15 } : LUXURIOUS_SPRING}
                className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs"
              />
            </Dialog.Overlay>
          )}
        </AnimatePresence>

        <AnimatePresence custom={origin}>
          {open && (
            <Dialog.Content key="methodology-content" asChild forceMount>
              <motion.div
                custom={origin}
                variants={{
                  initial: (o: ModalOriginRect) =>
                    reducedMotion
                      ? { ...openBox, opacity: 0 }
                      : {
                          left: o.left,
                          top: o.top,
                          width: o.width,
                          height: o.height,
                          borderRadius: o.borderRadius,
                          opacity: 0,
                        },
                  animate: {
                    left: openBox.left,
                    top: openBox.top,
                    width: openBox.width,
                    height: openBox.height,
                    borderRadius: openBox.borderRadius,
                    opacity: 1,
                    transition: reducedMotion
                      ? { duration: 0.15 }
                      : {
                          duration: 0.68,
                          ease: LIQUID_EASE,
                          opacity: { duration: 0.12, ease: "easeOut" },
                        },
                  },
                  exit: (o: ModalOriginRect) =>
                    reducedMotion
                      ? { opacity: 0, transition: { duration: 0.15 } }
                      : {
                          left: [openBox.left, o.left, o.left],
                          top: o.top,
                          width: o.width,
                          height: o.height,
                          borderRadius: o.borderRadius,
                          opacity: 0,
                          transition: {
                            duration: 0.68,
                            ease: LIQUID_EASE,
                            left: {
                              duration: 0.68,
                              times: [0, 0.28, 1],
                              ease: [LIQUID_EASE, "linear"],
                            },
                            opacity: { duration: 0.24, delay: 0.44, ease: "easeOut" },
                          },
                        },
                }}
                initial="initial"
                animate="animate"
                exit="exit"
                style={{ willChange: "left, top, width, height, border-radius, opacity" }}
                className="fixed z-[60] flex flex-col overflow-hidden border border-[var(--border-card)] bg-card text-primary outline-none"
              >
                {/* Shared Header Layer: Title + Logo travel symmetrically out of & back into the small button */}
                <motion.div
                  custom={origin}
                  variants={{
                    initial: (o: ModalOriginRect) =>
                      reducedMotion
                        ? { height: 84, paddingLeft: 20, paddingRight: 20 }
                        : {
                            height: o.height,
                            paddingLeft: o.paddingLeft ?? 12,
                            paddingRight: o.paddingLeft ?? 12,
                          },
                    animate: {
                      height: 84,
                      paddingLeft: 20,
                      paddingRight: 20,
                      transition: shellMorphTransition,
                    },
                    exit: (o: ModalOriginRect) =>
                      reducedMotion
                        ? {}
                        : {
                            height: o.height,
                            paddingLeft: o.paddingLeft ?? 12,
                            paddingRight: o.paddingLeft ?? 12,
                            transition: shellMorphTransition,
                          },
                  }}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="relative flex shrink-0 items-center"
                >
                  <div className="min-w-0 flex-1 pr-14 sm:pr-12">
                    <motion.div
                      initial={
                        reducedMotion
                          ? { scale: 1, y: -9 }
                          : { scale: closedTitleScale, y: 0 }
                      }
                      animate={{
                        scale: 1,
                        y: -9,
                        transition: shellMorphTransition,
                      }}
                      exit={
                        reducedMotion
                          ? undefined
                          : {
                              scale: closedTitleScale,
                              y: 0,
                              transition: shellMorphTransition,
                            }
                      }
                      style={{ transformOrigin: "left center", willChange: "transform" }}
                      className="inline-flex max-w-full items-center"
                    >
                      <Dialog.Title className="flex min-w-0 items-center gap-2 text-[14px] leading-snug font-semibold tracking-[-0.015em] text-primary sm:text-[16px]">
                        <SlidersHorizontal
                          className="size-4 shrink-0 stroke-[1.6] text-secondary"
                          aria-hidden="true"
                        />
                        <span className="truncate">Pipeline Telemetry &amp; Risk Formula</span>
                      </Dialog.Title>
                    </motion.div>

                    <motion.div
                      initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
                      animate={{
                        opacity: 1,
                        transition: reducedMotion
                          ? { duration: 0 }
                          : { duration: 0.22, delay: 0.14, ease: "easeOut" },
                      }}
                      exit={{
                        opacity: 0,
                        transition: reducedMotion
                          ? { duration: 0 }
                          : { duration: 0.14, ease: "easeOut" },
                      }}
                      className="pointer-events-none absolute right-16 bottom-4 left-5 truncate"
                    >
                      <Dialog.Description className="truncate text-[13px] text-secondary">
                        SN{report.netuid} {report.subnetName} · {report.cacheSource} · updated{" "}
                        {formatRelativeAge(report.generatedAt)}
                      </Dialog.Description>
                    </motion.div>
                  </div>

                  <motion.div
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.9 }}
                    animate={{
                      opacity: 1,
                      scale: 1,
                      transition: reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.2, delay: 0.16, ease: "easeOut" },
                    }}
                    exit={{
                      opacity: 0,
                      scale: 0.9,
                      transition: reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.12, ease: "easeOut" },
                    }}
                    className="absolute top-1/2 right-5 -translate-y-1/2"
                  >
                    <Dialog.Close asChild>
                      <motion.button
                        type="button"
                        aria-label="Close telemetry modal"
                        whileTap={TAP_FEEDBACK}
                        className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-card)] bg-surface text-secondary transition-colors hover:border-secondary hover:text-primary"
                      >
                        <X className="size-4 stroke-[1.6]" />
                      </motion.button>
                    </Dialog.Close>
                  </motion.div>

                  <motion.span
                    aria-hidden="true"
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
                    animate={{
                      opacity: 1,
                      transition: reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.22, delay: 0.14, ease: "easeOut" },
                    }}
                    exit={{
                      opacity: 0,
                      transition: reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.14, ease: "easeOut" },
                    }}
                    className="pointer-events-none absolute right-0 bottom-0 left-0 h-px bg-[var(--border-card)]"
                  />
                </motion.div>

                {/* Scrollable Body Layer: fixed open width prevents text reflow while outer card morphs */}
                <motion.div
                  initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
                  animate={{
                    opacity: 1,
                    transition: reducedMotion
                      ? { duration: 0 }
                      : { duration: 0.24, delay: 0.14, ease: "easeOut" },
                  }}
                  exit={{
                    opacity: 0,
                    transition: reducedMotion
                      ? { duration: 0 }
                      : { duration: 0.16, ease: "easeOut" },
                  }}
                  className="min-h-0 flex-1 overflow-hidden"
                >
                  <div
                    ref={scrollBoxRef}
                    style={{ width: openBox.width }}
                    className="modal-scroll h-full overflow-y-auto overscroll-contain p-5"
                  >
                    <div ref={scrollContentRef} className="space-y-6">
                      {report.warnings.length > 0 && (
                        <section className="rounded-xl border border-[var(--border-card)] p-4">
                          <h3 className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-risk-medium-text">
                            <AlertTriangle className="size-3.5 stroke-[1.6]" aria-hidden="true" />
                            <span>Partial Pipeline Notices ({report.warnings.length})</span>
                          </h3>
                          <ul className="mt-2 space-y-1 text-[13px] leading-relaxed text-primary/90">
                            {report.warnings.map((w, idx) => (
                              <li key={idx} className="break-words">
                                • {w}
                              </li>
                            ))}
                          </ul>
                        </section>
                      )}

                      <section>
                        <h3 className="text-[12px] font-semibold uppercase tracking-wider text-secondary">
                          Executed Providers
                        </h3>
                        <ul className="mt-2 divide-y divide-[var(--border-card)]">
                          {report.providerMeta.map((provider) => (
                            <li
                              key={provider.id}
                              className="flex items-start justify-between gap-4 py-3 first:pt-1 text-[14px]"
                            >
                              <div className="flex min-w-0 items-start gap-3">
                                <span className="mt-0.5">
                                  <ProviderIcon status={provider.status} />
                                </span>
                                <div className="min-w-0">
                                  <p className="font-medium text-primary">{provider.id}</p>
                                  {provider.note && (
                                    <p className="mt-0.5 break-words text-[12px] leading-normal text-secondary">
                                      {provider.note}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-[12px] text-secondary">
                                {provider.status === "ok" ? `${provider.latencyMs}ms` : provider.status}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>

                      <section className="border-t border-[var(--border-card)] pt-5">
                        <h3 className="text-[12px] font-semibold uppercase tracking-wider text-secondary">
                          Deterministic Risk Rubric (Base 50, Clamped 0–100)
                        </h3>
                        <p className="mt-1 text-[13px] leading-relaxed text-secondary">
                          Scores are never invented by an LLM. Every point derives from verifiable
                          on-chain metrics and grounded evidence rules (0–34 Safe, 35–64 Caution,
                          65–100 High).
                        </p>
                        <ul className="mt-3 divide-y divide-[var(--border-card)]">
                          {RISK_RULES.map((rule) => {
                            const isRisk = rule.delta.startsWith("+");
                            return (
                              <li
                                key={rule.factor}
                                className="flex items-center justify-between gap-4 py-2 text-[13px]"
                              >
                                <span className="text-primary/90">{rule.factor}</span>
                                <span
                                  className={`font-mono ${
                                    isRisk ? "font-bold text-risk-high-text" : "font-semibold text-risk-low-text"
                                  }`}
                                >
                                  {rule.delta}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            </Dialog.Content>
          )}
        </AnimatePresence>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
