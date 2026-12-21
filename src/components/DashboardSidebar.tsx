import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Pin, X } from "lucide-react";
import type { SubnetDirectoryItem, SubnetDueDiligenceReport } from "../../shared/schema";
import { TAP_FEEDBACK } from "../lib/motion";
import { cn } from "../lib/utils";
import { DASHBOARD_VIEWS, type DashboardView } from "./BriefTabsRail";
import { usePrewarmedSubnets } from "./SubnetSelector";
import { ThemeToggle, type ThemeMode, type ThemeToggleOrigin } from "./ThemeToggle";
import { AgentAvatar } from "./ui/AgentAvatar";
import { MethodologyMorphIcon } from "./ui/MethodologyMorphIcon";
import { NumberCounter } from "./ui/NumberCounter";

interface DashboardSidebarProps {
  theme: ThemeMode;
  onToggleTheme: (origin: ThemeToggleOrigin) => void;
  activeView: DashboardView;
  onSelectView: (view: DashboardView, source: "pointer" | "keyboard") => void;
  subnets: SubnetDirectoryItem[];
  prewarmedNetuids: number[];
  activeNetuid: number;
  report: SubnetDueDiligenceReport | null;
  orderedHistory: number[];
  isPinned: (netuid: number) => boolean;
  onTogglePin: (netuid: number) => void;
  onSelectSubnet: (netuid: number) => void;
  detailsOpen: boolean;
  onOpenDetails: (triggerEl: HTMLButtonElement) => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
}

function SidebarContent({
  theme,
  onToggleTheme,
  activeView,
  onSelectView,
  subnets,
  prewarmedNetuids,
  activeNetuid,
  report,
  orderedHistory,
  isPinned,
  onTogglePin,
  onSelectSubnet,
  detailsOpen,
  onOpenDetails,
  onCloseMobile,
  isMobileDrawer = false,
}: Omit<DashboardSidebarProps, "mobileOpen" | "onMobileOpenChange"> & {
  onCloseMobile?: () => void;
  isMobileDrawer?: boolean;
}) {
  const prewarmedItems = usePrewarmedSubnets(subnets, prewarmedNetuids);
  const subnetById = useMemo(
    () => new Map(subnets.map((item) => [item.netuid, item])),
    [subnets],
  );

  const evidenceCount = report?.evidence
    ? report.evidence.officialLinks.length + report.evidence.socialSignals.length
    : 0;

  function renderViewMeta(viewId: DashboardView) {
    if (!report) return null;
    switch (viewId) {
      case "overview":
        return (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 font-sans text-[12px] font-semibold tabular-nums",
              report.risk.level === "LOW" && "text-risk-low-text",
              report.risk.level === "MEDIUM" && "text-risk-medium-text",
              report.risk.level === "HIGH" && "font-bold text-risk-high-text",
            )}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                report.risk.level === "LOW" && "bg-risk-low",
                report.risk.level === "MEDIUM" && "bg-risk-medium",
                report.risk.level === "HIGH" && "bg-risk-high",
              )}
              aria-hidden="true"
            />
            <NumberCounter value={report.risk.score} />
          </span>
        );
      case "onchain":
        return (
          <span className="font-sans text-[12px] font-medium tabular-nums text-secondary">
            {report.onChain ? <NumberCounter value={report.onChain.activeNeurons} /> : "—"}
          </span>
        );
      case "evidence":
        return (
          <span className="font-sans text-[12px] font-medium tabular-nums text-secondary">
            <NumberCounter value={evidenceCount} />
          </span>
        );
      case "brief":
        return (
          <span
            className={cn(
              "size-2 rounded-full",
              report.synthesis ? "bg-risk-low" : "bg-risk-medium",
            )}
            aria-hidden="true"
          />
        );
    }
  }

  return (
    <div className="flex h-full flex-col bg-card text-primary">
      {/* Top Row: Brand + Theme Toggle (Ethbeat position) */}
      <div className="flex h-[72px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border-card)] px-4">
        <button
          type="button"
          onClick={() => {
            onSelectView("overview", "pointer");
            onCloseMobile?.();
          }}
          className="flex min-w-0 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-lg"
        >
          <AgentAvatar seed="Harper" size={36} theme={theme} />
          <span className="min-w-0">
            <span className="block truncate text-[15px] leading-tight font-semibold tracking-[-0.015em] text-primary">
              Waskita
            </span>
            <span className="block truncate text-[11px] leading-tight font-medium text-secondary">
              Subnet Risk Radar
            </span>
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {!isMobileDrawer && <ThemeToggle theme={theme} onToggle={onToggleTheme} />}
          {isMobileDrawer && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation drawer"
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border-card)] bg-surface text-primary"
            >
              <X className="size-4 stroke-[1.6]" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Navigation Body */}
      <div className="modal-scroll flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-6">
        {/* Primary Views */}
        <nav aria-label="Dashboard sections" className="space-y-1">
          {DASHBOARD_VIEWS.map(({ id, label, Icon }) => {
            const isActive = activeView === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => {
                  onSelectView(id, "pointer");
                  onCloseMobile?.();
                }}
                className={cn(
                  "sidebar-nav-item flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 text-[14px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary",
                  isActive
                    ? "bg-surface font-semibold text-primary"
                    : "font-medium text-secondary",
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={cn(
                      "size-4 shrink-0 stroke-[1.6]",
                      isActive ? "text-primary" : "text-secondary",
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">{label}</span>
                </span>
                {renderViewMeta(id)}
              </button>
            );
          })}
        </nav>

        {/* Quick Subnets (5 Pre-Warmed) */}
        <div>
          <p className="mb-1.5 px-2.5 text-[12px] font-medium text-secondary">Quick subnets</p>
          <ul className="space-y-0.5">
            {prewarmedItems.map((item) => {
              const isActive = item.netuid === activeNetuid;
              return (
                <li key={item.netuid}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSubnet(item.netuid);
                      onCloseMobile?.();
                    }}
                    className={cn(
                      "sidebar-nav-item flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary",
                      isActive
                        ? "bg-surface font-semibold text-primary"
                        : "font-medium text-secondary",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="w-9 shrink-0 text-left font-mono text-[11px] font-medium text-secondary">
                        SN{item.netuid}
                      </span>
                      <span className="truncate">{item.name}</span>
                    </span>
                    {isActive && (
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-primary"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Recently Viewed + Browser-Local Pin (Ethbeat signature pattern) */}
        <div>
          <p className="mb-1.5 px-2.5 text-[12px] font-medium text-secondary">Recently viewed</p>
          {orderedHistory.length === 0 ? (
            <p className="px-2.5 text-[12px] leading-relaxed text-secondary">
              Pin a subnet to keep it here. Saved only in this browser.
            </p>
          ) : (
            <>
              <ul className="space-y-0.5">
                {orderedHistory.map((netuid) => {
                  const item = subnetById.get(netuid);
                  const label = item?.name ?? `Subnet ${netuid}`;
                  const pinned = isPinned(netuid);
                  const isActive = netuid === activeNetuid;
                  return (
                    <li key={netuid} className="group flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSubnet(netuid);
                          onCloseMobile?.();
                        }}
                        className={cn(
                          "sidebar-nav-item flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary",
                          isActive
                            ? "bg-surface font-semibold text-primary"
                            : "font-medium text-secondary",
                        )}
                      >
                        <span className="w-8 shrink-0 text-left font-mono text-[11px] text-secondary">
                          SN{netuid}
                        </span>
                        <span className="truncate">{label}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onTogglePin(netuid)}
                        aria-label={pinned ? `Unpin SN${netuid}` : `Pin SN${netuid}`}
                        aria-pressed={pinned}
                        title={pinned ? "Unpin subnet" : "Pin to top"}
                        className={cn(
                          "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary",
                          pinned
                            ? "text-primary opacity-100"
                            : "text-secondary opacity-50 hover:bg-surface hover:text-primary hover:opacity-100",
                        )}
                      >
                        <Pin
                          className={cn("size-3.5 stroke-[1.6]", pinned && "fill-current")}
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 px-2.5 text-[11px] leading-snug text-secondary">
                Pin a subnet to keep it here. Saved only in this browser.
              </p>
            </>
          )}
        </div>
      </div>

      {/* Footer: Finney Mainnet + Methodology Morph Button */}
      <div className="shrink-0 space-y-2.5 border-t border-[var(--border-card)] p-3">
        <div className="flex items-center justify-between px-1.5">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] font-medium text-secondary">
            <span className="size-1.5 rounded-full bg-risk-low" aria-hidden="true" />
            <span>Finney Mainnet</span>
          </span>
          {report && report.subnetsUsed.length > 0 && (
            <span className="font-mono text-[11px] text-secondary">
              {report.subnetsUsed.join("+")}
            </span>
          )}
        </div>

        <motion.button
          type="button"
          disabled={!report}
          onPointerEnter={() => {
            void import("./PipelineDetailsModal");
          }}
          onFocus={() => {
            void import("./PipelineDetailsModal");
          }}
          onClick={(e) => {
            onOpenDetails(e.currentTarget);
          }}
          whileTap={TAP_FEEDBACK}
          className="flex h-9 w-full cursor-pointer items-center justify-between rounded-lg border border-[var(--border-card)] bg-surface px-3 text-[13px] font-medium text-primary transition-colors duration-150 hover:border-secondary disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
        >
          <span>Methodology</span>
          <MethodologyMorphIcon open={detailsOpen} />
        </motion.button>
      </div>
    </div>
  );
}

const MobileSidebarDrawer = lazy(() =>
  import("./MobileSidebarDrawer").then((m) => ({ default: m.MobileSidebarDrawer })),
);

export function DashboardSidebar(props: DashboardSidebarProps) {
  const [drawerMounted, setDrawerMounted] = useState(props.mobileOpen);

  useEffect(() => {
    if (props.mobileOpen) setDrawerMounted(true);
  }, [props.mobileOpen]);

  return (
    <>
      {/* Desktop Sticky Sidebar (240px, Ethbeat shell) */}
      <aside
        aria-label="Primary dashboard sidebar"
        className="sticky top-0 hidden h-dvh w-[240px] shrink-0 border-r border-[var(--border-card)] bg-card lg:block"
      >
        <SidebarContent {...props} />
      </aside>

      {/* Mobile Slide-Over Drawer (lazy-loaded with Radix Dialog on first open) */}
      {(drawerMounted || props.mobileOpen) && (
        <Suspense fallback={null}>
          <MobileSidebarDrawer
            open={props.mobileOpen}
            onOpenChange={props.onMobileOpenChange}
            lockOpen={props.detailsOpen}
          >
            <SidebarContent
              {...props}
              isMobileDrawer
              onCloseMobile={() => props.onMobileOpenChange(false)}
            />
          </MobileSidebarDrawer>
        </Suspense>
      )}
    </>
  );
}
