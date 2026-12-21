import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Search } from "lucide-react";
import type { SubnetDirectoryItem } from "../../shared/schema";
import { EASE_OUT, SPRING_SNAPPY } from "../lib/animation";
import { cn } from "../lib/utils";

const loadSubnetCommandDialog = () => import("./SubnetCommandDialog");
const SubnetCommandDialog = lazy(() =>
  loadSubnetCommandDialog().then((m) => ({ default: m.SubnetCommandDialog })),
);

export const FALLBACK_PREWARMED: SubnetDirectoryItem[] = [
  { netuid: 64, name: "Chutes", prewarmed: true },
  { netuid: 22, name: "Desearch", prewarmed: true },
  { netuid: 50, name: "Synth", prewarmed: true },
  { netuid: 8, name: "Vanta", prewarmed: true },
  { netuid: 4, name: "Targon", prewarmed: true },
];

export function usePrewarmedSubnets(
  subnets: SubnetDirectoryItem[],
  prewarmedNetuids: number[],
): SubnetDirectoryItem[] {
  return useMemo(() => {
    if (subnets.length === 0) return FALLBACK_PREWARMED;
    const byId = new Map(subnets.map((s) => [s.netuid, s]));
    const ids =
      prewarmedNetuids.length > 0 ? prewarmedNetuids : FALLBACK_PREWARMED.map((s) => s.netuid);
    return ids.map((id) => byId.get(id) ?? { netuid: id, name: `Subnet ${id}`, prewarmed: true });
  }, [subnets, prewarmedNetuids]);
}

interface SpotlightSearchTriggerProps {
  subnets: SubnetDirectoryItem[];
  prewarmedNetuids: number[];
  activeNetuid: number | null;
  onSelectFromSearch: (netuid: number) => void;
  className?: string;
}

export function SpotlightSearchTrigger({
  subnets,
  prewarmedNetuids,
  activeNetuid,
  onSelectFromSearch,
  className,
}: SpotlightSearchTriggerProps) {
  const [commandOpen, setCommandOpen] = useState(false);
  const [dialogMounted, setDialogMounted] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const prewarmedItems = usePrewarmedSubnets(subnets, prewarmedNetuids);

  const preloadDialog = () => {
    void loadSubnetCommandDialog();
  };

  useEffect(() => {
    if (commandOpen) setDialogMounted(true);
  }, [commandOpen]);

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if (
        e.key === "/" &&
        !commandOpen &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commandOpen]);

  return (
    <>
      {/* Compact circular glass search trigger on mobile (< sm) so View title never truncates */}
      <motion.button
        type="button"
        onClick={() => setCommandOpen(true)}
        onPointerEnter={preloadDialog}
        onFocus={preloadDialog}
        whileTap={
          shouldReduceMotion
            ? undefined
            : { scale: 0.96, transition: { duration: 0.09, ease: EASE_OUT } }
        }
        transition={shouldReduceMotion ? { duration: 0 } : SPRING_SNAPPY}
        aria-haspopup="dialog"
        aria-expanded={commandOpen}
        aria-label="Search subnet or NetUID (1 to 256)"
        className="spotlight-capsule inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary sm:hidden"
      >
        <Search className="size-4 stroke-[1.7]" aria-hidden="true" />
      </motion.button>

      {/* Full Apple Spotlight Glass Capsule on sm+ (zero ⌘K badge, full untruncated copy) */}
      <motion.button
        type="button"
        onClick={() => setCommandOpen(true)}
        onPointerEnter={preloadDialog}
        onFocus={preloadDialog}
        whileTap={
          shouldReduceMotion
            ? undefined
            : { scale: 0.97, transition: { duration: 0.09, ease: EASE_OUT } }
        }
        transition={shouldReduceMotion ? { duration: 0 } : SPRING_SNAPPY}
        aria-haspopup="dialog"
        aria-expanded={commandOpen}
        aria-label="Search subnet or NetUID (1 to 256)"
        className={cn(
          "spotlight-capsule hidden h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-full p-1.5 pl-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary sm:flex",
          className,
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Search
            className="spotlight-capsule-icon size-4 shrink-0 stroke-[1.6] text-secondary transition-colors duration-150"
            aria-hidden="true"
          />
          <span className="spotlight-capsule-placeholder truncate text-[13px] font-normal text-secondary transition-colors duration-150 sm:text-[14px]">
            Search subnet or NetUID...
          </span>
        </span>

        <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-btn-bg px-3.5 text-[12px] font-medium text-btn-fg">
          <span>Search</span>
          <ArrowRight
            className="spotlight-capsule-arrow size-3.5 stroke-[1.75]"
            aria-hidden="true"
          />
        </span>
      </motion.button>

      {(dialogMounted || commandOpen) && (
        <Suspense fallback={null}>
          <SubnetCommandDialog
            open={commandOpen}
            onOpenChange={setCommandOpen}
            subnets={subnets}
            prewarmedItems={prewarmedItems}
            activeNetuid={activeNetuid}
            onSelect={onSelectFromSearch}
          />
        </Suspense>
      )}
    </>
  );
}

interface MobileSubnetStripProps {
  subnets: SubnetDirectoryItem[];
  prewarmedNetuids: number[];
  activeNetuid: number;
  loading: boolean;
  onSelect: (netuid: number) => void;
}

export function MobileSubnetStrip({
  subnets,
  prewarmedNetuids,
  activeNetuid,
  loading,
  onSelect,
}: MobileSubnetStripProps) {
  const prewarmedItems = usePrewarmedSubnets(subnets, prewarmedNetuids);

  return (
    <div
      aria-label="Quick pre-warmed subnets"
      className="no-scrollbar flex items-center gap-2 overflow-x-auto border-b border-[var(--border-card)] bg-canvas px-4 py-2.5 lg:hidden"
    >
      {prewarmedItems.map((item) => {
        const isActive = item.netuid === activeNetuid;
        return (
          <button
            key={item.netuid}
            type="button"
            disabled={loading && isActive}
            onClick={() => onSelect(item.netuid)}
            aria-pressed={isActive}
            className={cn(
              "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors duration-150 active:scale-[0.97]",
              isActive
                ? "border-transparent bg-btn-bg text-btn-fg"
                : "border-[var(--border-card)] bg-card text-secondary hover:text-primary",
            )}
          >
            <span className="font-mono text-[11px] opacity-80">SN{item.netuid}</span>
            <span>{item.name}</span>
          </button>
        );
      })}
    </div>
  );
}
