import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useReducedMotion } from "framer-motion";
import { AlertTriangle, RotateCcw } from "lucide-react";
import type { SubnetDirectoryItem, SubnetDueDiligenceReport } from "../shared/schema";
import { BentoDashboard } from "./components/BentoDashboard";
import { MobileBriefDock, type DashboardView } from "./components/BriefTabsRail";
import { DashboardSidebar } from "./components/DashboardSidebar";
import { DashboardTopBar } from "./components/DashboardTopBar";
import type { ModalOriginRect } from "./components/PipelineDetailsModal";
import { ReportSkeleton } from "./components/ReportSkeleton";
import { FALLBACK_PREWARMED } from "./components/SubnetSelector";
import type { ThemeMode, ThemeToggleOrigin } from "./components/ThemeToggle";
import { SmoothButton } from "./components/ui/SmoothButton";
import { useElasticOverscroll } from "./hooks/useElasticOverscroll";
import { useRecentSubnets } from "./hooks/useRecentSubnets";
import { fetchReport, fetchSubnets } from "./lib/api";

const loadPipelineDetailsModal = () => import("./components/PipelineDetailsModal");
const PipelineDetailsModal = lazy(() =>
  loadPipelineDetailsModal().then((m) => ({ default: m.PipelineDetailsModal })),
);

const DEFAULT_NETUID = 64;
const THEME_STORAGE_KEY = "waskita:theme";

function readInitialTheme(): ThemeMode {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [subnets, setSubnets] = useState<SubnetDirectoryItem[]>(FALLBACK_PREWARMED);
  const [prewarmedNetuids, setPrewarmedNetuids] = useState<number[]>([]);
  const [activeNetuid, setActiveNetuid] = useState<number>(DEFAULT_NETUID);
  const [activeView, setActiveView] = useState<DashboardView>("overview");
  const [instantSwap, setInstantSwap] = useState<boolean>(false);
  const [report, setReport] = useState<SubnetDueDiligenceReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [switching, setSwitching] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [cooldownLeft, setCooldownLeft] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState<boolean>(false);
  const [detailsMounted, setDetailsMounted] = useState<boolean>(false);
  const [detailsOrigin, setDetailsOrigin] = useState<ModalOriginRect>({
    left: 12,
    top: 840,
    width: 215,
    height: 36,
    borderRadius: 8,
    paddingLeft: 12,
  });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);
  const detailsTriggerRef = useRef<HTMLButtonElement | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const skeletonTimerRef = useRef<number | null>(null);
  const themeTransitionSeqRef = useRef<number>(0);
  const mainRef = useRef<HTMLElement | null>(null);
  const reducedMotion = useReducedMotion();

  const { orderedHistory, recordVisit, togglePin, isPinned } = useRecentSubnets();

  useElasticOverscroll({ contentRef: mainRef, maxOffset: 34 });

  const applyThemeDom = useCallback((nextTheme: ThemeMode) => {
    const isDark = nextTheme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = nextTheme;
    const themeMeta = document.getElementById("theme-color-meta");
    if (themeMeta) {
      themeMeta.setAttribute("content", isDark ? "#000000" : "#F5F5F7");
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {}
  }, []);

  const handleToggleTheme = useCallback(
    (origin: ThemeToggleOrigin) => {
      const nextTheme: ThemeMode = theme === "dark" ? "light" : "dark";
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
        };
      };

      if (reducedMotion || typeof doc.startViewTransition !== "function") {
        applyThemeDom(nextTheme);
        setTheme(nextTheme);
        return;
      }

      const seq = ++themeTransitionSeqRef.current;
      const root = document.documentElement;
      const maxRadius = Math.hypot(
        Math.max(origin.x, window.innerWidth - origin.x),
        Math.max(origin.y, window.innerHeight - origin.y),
      );

      root.classList.add("theme-transitioning");
      const transition = doc.startViewTransition(() => {
        applyThemeDom(nextTheme);
        flushSync(() => setTheme(nextTheme));
      });

      transition.ready
        .then(() => {
          if (themeTransitionSeqRef.current === seq) {
            root.classList.remove("theme-transitioning");
          }
          root.animate(
            {
              clipPath: [
                `circle(0px at ${origin.x}px ${origin.y}px)`,
                `circle(${maxRadius}px at ${origin.x}px ${origin.y}px)`,
              ],
            },
            {
              duration: 620,
              easing: "cubic-bezier(0.65, 0, 0.35, 1)",
              fill: "both",
              pseudoElement: "::view-transition-new(root)",
            },
          );
        })
        .catch(() => {});

      transition.finished
        .finally(() => {
          if (themeTransitionSeqRef.current === seq) {
            root.classList.remove("theme-transitioning");
          }
        })
        .catch(() => {});
    },
    [theme, reducedMotion, applyThemeDom],
  );

  useEffect(() => {
    applyThemeDom(theme);
  }, [theme, applyThemeDom]);

  useEffect(() => {
    setCooldownLeft(
      report?.rateLimited ? Math.max(0, report.retryAfterSeconds ?? 0) : 0,
    );
  }, [report?.netuid, report?.generatedAt, report?.rateLimited, report?.retryAfterSeconds]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const id = window.setInterval(() => {
      setCooldownLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownLeft > 0]);

  const loadReport = useCallback(
    async (netuid: number, options: { refresh?: boolean } = {}) => {
      abortRef.current?.abort();
      if (skeletonTimerRef.current !== null) {
        window.clearTimeout(skeletonTimerRef.current);
        skeletonTimerRef.current = null;
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setActiveNetuid(netuid);
      recordVisit(netuid);
      setError(null);
      setRefreshError(null);
      if (options.refresh) {
        setRefreshing(true);
      } else {
        setSwitching(true);
        skeletonTimerRef.current = window.setTimeout(() => {
          if (!controller.signal.aborted) {
            setReport(null);
            setLoading(true);
          }
        }, 180);
      }

      try {
        const data = await fetchReport(netuid, {
          refresh: options.refresh,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (skeletonTimerRef.current !== null) {
          window.clearTimeout(skeletonTimerRef.current);
          skeletonTimerRef.current = null;
        }
        setReport(data);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (skeletonTimerRef.current !== null) {
          window.clearTimeout(skeletonTimerRef.current);
          skeletonTimerRef.current = null;
        }
        const msg = err instanceof Error ? err.message : "Failed to load subnet report";
        if (options.refresh) {
          setRefreshError(msg);
        } else {
          setReport(null);
          setError(msg);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setSwitching(false);
          setRefreshing(false);
        }
      }
    },
    [recordVisit],
  );

  useEffect(() => {
    let active = true;
    fetchSubnets()
      .then((res) => {
        if (!active) return;
        setSubnets(res.subnets);
        setPrewarmedNetuids(res.prewarmedNetuids);
      })
      .catch(() => {});

    void loadReport(DEFAULT_NETUID);

    return () => {
      active = false;
      abortRef.current?.abort();
      if (skeletonTimerRef.current !== null) {
        window.clearTimeout(skeletonTimerRef.current);
        skeletonTimerRef.current = null;
      }
    };
  }, [loadReport]);

  const handleViewChange = useCallback(
    (nextView: DashboardView, source: "pointer" | "keyboard") => {
      if (nextView === activeView) return;
      setInstantSwap(source === "keyboard");
      setActiveView(nextView);
      window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    },
    [activeView, reducedMotion],
  );

  const measureTriggerRect = useCallback((el: HTMLButtonElement): ModalOriginRect => {
    const rect = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const width = el.offsetWidth || rect.width;
    const height = el.offsetHeight || rect.height;
    const left = rect.left + (rect.width - width) / 2;
    const top = rect.top + (rect.height - height) / 2;
    const borderRadius = Number.parseFloat(cs.borderRadius) || 10;
    const paddingLeft = Number.parseFloat(cs.paddingLeft) || 12;
    return {
      left,
      top,
      width,
      height,
      borderRadius,
      paddingLeft,
    };
  }, []);

  const handleOpenDetails = useCallback(
    (triggerEl: HTMLButtonElement) => {
      detailsTriggerRef.current = triggerEl;
      setDetailsOrigin(measureTriggerRect(triggerEl));
      setDetailsMounted(true);
      setDetailsOpen(true);
    },
    [measureTriggerRect],
  );

  const handleDetailsOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen && detailsTriggerRef.current?.isConnected) {
        const rect = detailsTriggerRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setDetailsOrigin(measureTriggerRect(detailsTriggerRef.current));
        }
      }
      setDetailsOpen(nextOpen);
    },
    [measureTriggerRect],
  );

  return (
    <div className="flex min-h-dvh w-full bg-canvas text-primary transition-colors duration-200">
      {/* Left Sticky 240px Sidebar (Desktop) + Slide-Over Drawer (Mobile) */}
      <DashboardSidebar
        theme={theme}
        onToggleTheme={handleToggleTheme}
        activeView={activeView}
        onSelectView={handleViewChange}
        subnets={subnets}
        prewarmedNetuids={prewarmedNetuids}
        activeNetuid={activeNetuid}
        report={report}
        orderedHistory={orderedHistory}
        isPinned={isPinned}
        onTogglePin={togglePin}
        onSelectSubnet={(netuid) => void loadReport(netuid)}
        detailsOpen={detailsOpen}
        onOpenDetails={handleOpenDetails}
        mobileOpen={mobileDrawerOpen}
        onMobileOpenChange={setMobileDrawerOpen}
      />

      {/* Right Main Dashboard Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardTopBar
          activeView={activeView}
          subnets={subnets}
          prewarmedNetuids={prewarmedNetuids}
          activeNetuid={activeNetuid}
          report={report}
          loading={loading || switching}
          refreshing={refreshing}
          cooldownLeft={cooldownLeft}
          onSelectSubnet={(netuid) => void loadReport(netuid)}
          onRefreshLive={() => void loadReport(activeNetuid, { refresh: true })}
          onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />

        <main
          ref={mainRef}
          className="mx-auto w-full max-w-[1160px] flex-1 px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pb-10"
        >
          {loading && <ReportSkeleton netuid={activeNetuid} />}

          {!loading && error && !report && (
            <section
              role="alert"
              className="apple-card border-risk-high/40 p-6"
            >
              <div className="flex items-center gap-2 text-risk-high-text">
                <AlertTriangle className="size-5 shrink-0 stroke-[1.6]" aria-hidden="true" />
                <h2 className="text-[16px] font-semibold text-primary">
                  Could not generate report for SN{activeNetuid}
                </h2>
              </div>
              <p className="mt-2 max-w-[60ch] break-words text-[14px] leading-relaxed text-secondary">
                {error}
              </p>
              <SmoothButton
                variant="solid"
                onClick={() => void loadReport(activeNetuid)}
                prefix={<RotateCcw className="size-4 stroke-[1.6]" />}
                className="mt-4"
              >
                Retry SN{activeNetuid}
              </SmoothButton>
            </section>
          )}

          {!loading && report && (
            <>
              <BentoDashboard
                report={report}
                activeView={activeView}
                instantSwap={instantSwap}
                loading={loading || switching}
                refreshing={refreshing}
                cooldownLeft={cooldownLeft}
                refreshError={refreshError}
                detailsOpen={detailsOpen}
                onRefreshLive={() => void loadReport(report.netuid, { refresh: true })}
                onOpenDetails={handleOpenDetails}
              />

              {(detailsMounted || detailsOpen) && (
                <Suspense fallback={null}>
                  <PipelineDetailsModal
                    open={detailsOpen}
                    onOpenChange={handleDetailsOpenChange}
                    report={report}
                    origin={detailsOrigin}
                  />
                </Suspense>
              )}
            </>
          )}
        </main>
      </div>

      {!loading && report && (
        <MobileBriefDock activeTab={activeView} visible onChange={handleViewChange} />
      )}
    </div>
  );
}
