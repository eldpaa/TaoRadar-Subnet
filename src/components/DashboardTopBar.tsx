import { Menu } from "lucide-react";
import type { SubnetDirectoryItem, SubnetDueDiligenceReport } from "../../shared/schema";
import { formatRetryCooldown } from "../lib/format";
import { cn } from "../lib/utils";
import { DASHBOARD_VIEWS, type DashboardView } from "./BriefTabsRail";
import { MobileSubnetStrip, SpotlightSearchTrigger } from "./SubnetSelector";
import { ThemeToggle, type ThemeMode, type ThemeToggleOrigin } from "./ThemeToggle";
import { MotionLoader } from "./ui/MotionLoader";

interface DashboardTopBarProps {
  activeView: DashboardView;
  subnets: SubnetDirectoryItem[];
  prewarmedNetuids: number[];
  activeNetuid: number;
  report: SubnetDueDiligenceReport | null;
  loading: boolean;
  refreshing: boolean;
  cooldownLeft: number;
  onSelectSubnet: (netuid: number) => void;
  onRefreshLive: () => void;
  onOpenMobileDrawer: () => void;
  theme: ThemeMode;
  onToggleTheme: (origin: ThemeToggleOrigin) => void;
}

export function DashboardTopBar({
  activeView,
  subnets,
  prewarmedNetuids,
  activeNetuid,
  report,
  loading,
  refreshing,
  cooldownLeft,
  onSelectSubnet,
  onRefreshLive,
  onOpenMobileDrawer,
  theme,
  onToggleTheme,
}: DashboardTopBarProps) {
  const currentViewMeta =
    DASHBOARD_VIEWS.find((v) => v.id === activeView) ?? DASHBOARD_VIEWS[0]!;
  const refreshBlocked = refreshing || loading || cooldownLeft > 0;

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-card)] bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex h-[72px] w-full max-w-[1160px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: Mobile drawer trigger + Page Title + Active Subnet Context */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileDrawer}
            onPointerEnter={() => {
              void import("./MobileSidebarDrawer");
            }}
            onFocus={() => {
              void import("./MobileSidebarDrawer");
            }}
            aria-label="Open navigation menu"
            className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-card)] bg-card text-primary lg:hidden"
          >
            <Menu className="size-4 stroke-[1.75]" aria-hidden="true" />
          </button>

          <div className="flex min-w-0 items-center gap-3">
            <h1 className="truncate text-[20px] leading-tight font-semibold tracking-[-0.025em] text-primary sm:text-[24px]">
              {currentViewMeta.label}
            </h1>
            {report && (
              <span className="hidden items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-card px-2.5 py-1 text-[12px] font-medium text-secondary md:inline-flex">
                <span className="font-mono font-semibold text-primary">SN{report.netuid}</span>
                <span className="max-w-[120px] truncate">{report.subnetName}</span>
              </span>
            )}
          </div>
        </div>

        {/* Right: Apple Glass Search Capsule (no ⌘K) + Refresh + Mobile ThemeToggle */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <SpotlightSearchTrigger
            subnets={subnets}
            prewarmedNetuids={prewarmedNetuids}
            activeNetuid={activeNetuid}
            onSelectFromSearch={onSelectSubnet}
            className="sm:w-[310px] lg:w-[356px]"
          />

          <button
            type="button"
            disabled={refreshBlocked}
            onClick={onRefreshLive}
            aria-label="Refresh live subnet report"
            title={
              cooldownLeft > 0
                ? `Cooldown active (${formatRetryCooldown(cooldownLeft)})`
                : "Refresh live subnet data"
            }
            className={cn(
              "inline-flex size-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-[var(--border-card)] bg-card text-[13px] font-medium text-primary transition-colors duration-150 hover:border-secondary active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary sm:h-11 sm:w-auto sm:px-3.5",
            )}
          >
            <MotionLoader
              variant="orbit"
              size={16}
              speed={2}
              paused={!refreshing}
              decorative
            />
            <span className="hidden tabular-nums xl:inline">
              {refreshing
                ? "Refreshing"
                : cooldownLeft > 0
                  ? formatRetryCooldown(cooldownLeft)
                  : "Refresh"}
            </span>
          </button>

          <ThemeToggle theme={theme} onToggle={onToggleTheme} className="lg:hidden" />
        </div>
      </div>

      {/* Mobile 1-tap quick pre-warmed strip */}
      <MobileSubnetStrip
        subnets={subnets}
        prewarmedNetuids={prewarmedNetuids}
        activeNetuid={activeNetuid}
        loading={loading || refreshing}
        onSelect={onSelectSubnet}
      />
    </header>
  );
}
