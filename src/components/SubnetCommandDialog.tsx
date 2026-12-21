import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CornerDownLeft, Search, Sparkles } from "lucide-react";
import type { SubnetDirectoryItem } from "../../shared/schema";
import { useElasticOverscroll } from "../hooks/useElasticOverscroll";
import { useFluidHover } from "../hooks/useFluidHover";
import { smoothSpring } from "../lib/animation";
import { cn } from "../lib/utils";
import { FluidHoverHighlight } from "./ui/FluidHoverHighlight";

interface SubnetCommandDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subnets: SubnetDirectoryItem[];
  prewarmedItems: SubnetDirectoryItem[];
  activeNetuid: number | null;
  onSelect: (netuid: number) => void;
}

interface CommandOption {
  id: string;
  netuid: number;
  label: string;
  subtitle?: string;
  kind: "direct" | "instant" | "directory";
}

export function SubnetCommandDialog({
  open,
  onOpenChange,
  subnets,
  prewarmedItems,
  activeNetuid,
  onSelect,
}: SubnetCommandDialogProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listScopeRef = useRef<HTMLDivElement | null>(null);
  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  const scrollContentRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const hover = useFluidHover(listScopeRef, { axis: "y" });

  useElasticOverscroll({
    scrollContainerRef: scrollBoxRef,
    contentRef: scrollContentRef,
    maxOffset: 24,
    enabled: open,
  });

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSelectedIndex(0);
      hover.setActiveIndex(null);
      return;
    }
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [open, hover.setActiveIndex]);

  const options = useMemo<CommandOption[]>(() => {
    const raw = query.trim();
    const cleaned = raw.toLowerCase().replace(/^sn\s*/, "");
    const items: CommandOption[] = [];
    const seen = new Set<number>();

    if (!cleaned) {
      for (const item of prewarmedItems) {
        seen.add(item.netuid);
        items.push({
          id: `instant-${item.netuid}`,
          netuid: item.netuid,
          label: item.name,
          subtitle: "Instant pre-warmed snapshot",
          kind: "instant",
        });
      }
      for (const item of subnets) {
        if (seen.has(item.netuid)) continue;
        seen.add(item.netuid);
        items.push({
          id: `dir-${item.netuid}`,
          netuid: item.netuid,
          label: item.name,
          kind: "directory",
        });
        if (items.length >= 14) break;
      }
      return items;
    }

    const numericMatch = /^(?:sn\s*)?(\d+)$/i.exec(raw);
    if (numericMatch?.[1]) {
      const id = Number(numericMatch[1]);
      if (id >= 1 && id <= 256) {
        const known = subnets.find((s) => s.netuid === id);
        seen.add(id);
        items.push({
          id: `direct-${id}`,
          netuid: id,
          label: known ? known.name : `Subnet ${id}`,
          subtitle: known?.prewarmed ? "Instant pre-warmed snapshot" : "Inspect live via Finney RPC",
          kind: "direct",
        });
      }
    }

    const tokens = cleaned.split(/\s+/).filter(Boolean);
    for (const s of subnets) {
      if (seen.has(s.netuid)) continue;
      const hay = `${s.netuid} ${s.name.toLowerCase()}`;
      if (tokens.every((tok) => hay.includes(tok))) {
        seen.add(s.netuid);
        items.push({
          id: `match-${s.netuid}`,
          netuid: s.netuid,
          label: s.name,
          subtitle: s.prewarmed ? "Instant pre-warmed snapshot" : undefined,
          kind: s.prewarmed ? "instant" : "directory",
        });
        if (items.length >= 12) break;
      }
    }

    return items;
  }, [query, subnets, prewarmedItems]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, options.length]);

  function commitSelection(netuid: number) {
    onOpenChange(false);
    onSelect(netuid);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (options.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = (selectedIndex + 1) % options.length;
      setSelectedIndex(next);
      hover.setActiveIndex(next);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const next = (selectedIndex - 1 + options.length) % options.length;
      setSelectedIndex(next);
      hover.setActiveIndex(next);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = options[selectedIndex] ?? options[0];
      if (chosen) commitSelection(chosen.netuid);
    }
  }

  const invalidNumber = useMemo(() => {
    const m = /^(?:sn\s*)?(\d+)$/i.exec(query.trim());
    if (!m?.[1]) return false;
    const id = Number(m[1]);
    return id < 1 || id > 256;
  }, [query]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal forceMount>
        <AnimatePresence>
          {open && (
            <Dialog.Overlay key="cmd-overlay" asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: smoothSpring.slow.exit }}
                transition={shouldReduceMotion ? { duration: 0.1 } : smoothSpring.slow}
                className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs"
              />
            </Dialog.Overlay>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {open && (
            <Dialog.Content key="cmd-content" asChild forceMount>
              <div className="pointer-events-none fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh] sm:pt-[15vh]">
                <motion.div
                  initial={
                    shouldReduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: -8, scale: 0.96, filter: "blur(3px)" }
                  }
                  animate={
                    shouldReduceMotion
                      ? { opacity: 1 }
                      : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }
                  }
                  exit={
                    shouldReduceMotion
                      ? { opacity: 0, transition: { duration: 0.08 } }
                      : {
                          opacity: 0,
                          y: -6,
                          scale: 0.97,
                          filter: "blur(2px)",
                          transition: smoothSpring.slow.exit,
                        }
                  }
                  transition={shouldReduceMotion ? { duration: 0.1 } : smoothSpring.slow}
                  className="apple-card pointer-events-auto flex max-h-[72dvh] w-full max-w-lg flex-col overflow-hidden"
                >
                  <Dialog.Title className="sr-only">Search Bittensor subnets</Dialog.Title>
                  <Dialog.Description className="sr-only">
                    Type a subnet name or NetUID from 1 to 256 to inspect due diligence.
                  </Dialog.Description>

                  <div className="flex items-center gap-3 border-b border-[var(--border-card)] px-4 py-3">
                    <Search className="size-4 shrink-0 stroke-[1.6] text-secondary" aria-hidden="true" />
                    <input
                      ref={inputRef}
                      type="search"
                      inputMode="search"
                      enterKeyHint="search"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Search subnet name or NetUID (1–256)..."
                      aria-label="Search subnet name or NetUID"
                      className="h-7 min-w-0 flex-1 bg-transparent text-[15px] leading-normal text-primary placeholder:text-secondary focus:outline-none"
                    />
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        aria-label="Close subnet search"
                        className="inline-flex h-[26px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-card)] bg-surface px-2 font-mono text-[11px] leading-none font-medium text-secondary transition-colors hover:border-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                      >
                        ESC
                      </button>
                    </Dialog.Close>
                  </div>

                  <div ref={scrollBoxRef} className="command-scroll overflow-y-auto overscroll-contain px-2 py-2.5">
                    <div ref={scrollContentRef}>
                      {invalidNumber ? (
                        <p role="alert" className="px-2 py-8 text-center text-[14px] font-bold text-risk-high-text">
                          NetUID must be between 1 and 256.
                        </p>
                      ) : options.length === 0 ? (
                        <p className="px-2 py-8 text-center text-[14px] leading-relaxed text-secondary">
                          No matching subnet name — enter a NetUID between 1 and 256 to inspect live.
                        </p>
                      ) : (
                        <div ref={listScopeRef} className="relative" {...hover.handlers}>
                          <FluidHoverHighlight hover={hover} className="rounded-xl" />

                          <p className="px-2 pt-0.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                            {query.trim() ? "Matching Subnets" : "Instant & Verified Subnets"}
                          </p>

                          <ul role="listbox" aria-label="Subnet results" className="relative z-10 space-y-0.5">
                            {options.map((opt, idx) => {
                              const isCurrent = activeNetuid === opt.netuid;
                              const isSelected = selectedIndex === idx;
                              return (
                                <li key={opt.id}>
                                  <button
                                    ref={(el) => hover.registerItem(idx, el)}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onClick={() => commitSelection(opt.netuid)}
                                    onMouseEnter={() => setSelectedIndex(idx)}
                                    className={cn(
                                      "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-left text-[14px] transition-colors",
                                      isSelected && hover.activeIndex === null
                                        ? "bg-surface"
                                        : "bg-transparent",
                                    )}
                                  >
                                    <span className="flex min-w-0 items-center gap-3">
                                      <span className="inline-flex w-14 shrink-0 items-center justify-center rounded-md border border-[var(--border-card)] bg-surface py-1 text-center font-mono text-[12px] leading-none font-semibold tabular-nums text-primary">
                                        SN{opt.netuid}
                                      </span>
                                      <span className="min-w-0">
                                        <span className="block truncate leading-snug font-medium text-primary">
                                          {opt.label}
                                        </span>
                                        {opt.subtitle && (
                                          <span className="mt-0.5 block truncate text-[12px] leading-snug text-secondary">
                                            {opt.subtitle}
                                          </span>
                                        )}
                                      </span>
                                    </span>

                                    <span className="flex shrink-0 items-center gap-2 text-[12px] text-secondary">
                                      {opt.kind === "direct" && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-btn-bg px-2.5 py-0.5 text-[11px] font-medium text-btn-fg">
                                          <Sparkles className="size-3 stroke-[1.6]" aria-hidden="true" />
                                          Inspect
                                        </span>
                                      )}
                                      {isCurrent && (
                                        <span className="text-[11px] font-semibold text-risk-low-text">
                                          Active
                                        </span>
                                      )}
                                      <ArrowRight className="size-3.5 stroke-[1.6] opacity-60" aria-hidden="true" />
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="hidden items-center justify-between border-t border-[var(--border-card)] bg-surface px-4 py-2.5 text-[12px] text-secondary sm:flex">
                    <span className="inline-flex items-center gap-2">
                      <kbd className="inline-flex h-[22px] items-center justify-center rounded-[6px] border border-[var(--border-card)] bg-card px-1.5 font-mono text-[11px] leading-none text-primary">
                        ↑↓
                      </kbd>
                      <span>Navigate</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CornerDownLeft className="size-3.5 stroke-[1.6]" aria-hidden="true" />
                      <span>Open brief</span>
                    </span>
                  </div>
                </motion.div>
              </div>
            </Dialog.Content>
          )}
        </AnimatePresence>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
