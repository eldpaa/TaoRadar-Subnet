import { Activity, Cpu, Globe, LayoutGrid } from "lucide-react";
import { motion } from "framer-motion";
import { SPRING_DEFAULT } from "../lib/animation";
import { cn } from "../lib/utils";

export type DashboardView = "overview" | "onchain" | "evidence" | "brief";
export type BriefTab = DashboardView;

export const DASHBOARD_VIEWS: {
  id: DashboardView;
  label: string;
  shortLabel: string;
  Icon: typeof LayoutGrid;
}[] = [
  { id: "overview", label: "Overview", shortLabel: "Overview", Icon: LayoutGrid },
  { id: "onchain", label: "On-Chain Health", shortLabel: "On-Chain", Icon: Activity },
  { id: "evidence", label: "Evidence & Code", shortLabel: "Evidence", Icon: Globe },
  { id: "brief", label: "AI Brief (SN64)", shortLabel: "Brief", Icon: Cpu },
];

export const BRIEF_TABS = DASHBOARD_VIEWS;

export function getTabIndex(tab: DashboardView): number {
  return DASHBOARD_VIEWS.findIndex((t) => t.id === tab);
}

interface MobileBriefDockProps {
  activeTab: DashboardView;
  visible?: boolean;
  onChange: (nextTab: DashboardView, source: "pointer" | "keyboard") => void;
}

export function MobileBriefDock({
  activeTab,
  visible = true,
  onChange,
}: MobileBriefDockProps) {
  return (
    <nav
      aria-label="Mobile dashboard sections"
      aria-hidden={!visible}
      className={cn(
        "apple-dock safe-bottom fixed right-0 bottom-0 left-0 z-40 border-t border-[var(--border-card)] transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] lg:hidden",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-full opacity-0",
      )}
    >
      <div role="tablist" className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-2 pt-2">
        {DASHBOARD_VIEWS.map(({ id, shortLabel, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`dashboard-view-${id}`}
              onClick={() => onChange(id, "pointer")}
              className={cn(
                "relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[12px] font-medium transition-colors duration-150",
                isActive ? "text-primary" : "text-secondary",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-brief-tab-pill"
                  transition={SPRING_DEFAULT}
                  className="absolute inset-0 rounded-xl bg-surface"
                />
              )}
              <Icon className="relative z-10 size-4 stroke-[1.6]" aria-hidden="true" />
              <span className="relative z-10 truncate">{shortLabel}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
