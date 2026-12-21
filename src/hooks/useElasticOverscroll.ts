import { useEffect, type RefObject } from "react";
import {
  animate,
  useMotionValue,
  useReducedMotion,
  type AnimationPlaybackControls,
} from "framer-motion";

interface UseElasticOverscrollOptions {
  /** Scroll container ref. Omit to track window/document scroll. */
  scrollContainerRef?: RefObject<HTMLElement | null>;
  /** Element whose transform receives the elastic Y translation. */
  contentRef: RefObject<HTMLElement | null>;
  /** Maximum damped displacement in pixels (default 38 for page, 26 for lists). */
  maxOffset?: number;
  /** Disable when parent is inactive (e.g. closed dialog). */
  enabled?: boolean;
}

const WHEEL_SETTLE_MS = 28;
const WHEEL_INERTIA_FLOOR = 4;
const RUBBERBAND_CONSTANT = 0.55;
const RUBBERBAND_DIMENSION = 240;

/** Fast velocity-blending spring for stepped mouse-wheel overscroll pushes. */
const WHEEL_PUSH_SPRING = {
  type: "spring" as const,
  stiffness: 900,
  damping: 48,
  mass: 0.35,
  restDelta: 0.15,
  restSpeed: 2,
};

/** Ultra-snappy critically-damped snap-back (~135ms settle, zero wobble). */
const SNAP_BACK_SPRING = {
  type: "spring" as const,
  stiffness: 1150,
  damping: 48,
  mass: 0.55,
  restDelta: 0.2,
  restSpeed: 4,
};

/**
 * Apple's progressive rubber-banding equation (WWDC Designing Fluid Interfaces).
 * The further past the boundary you pull, the stronger the resistance.
 */
export function rubberband(
  overshoot: number,
  dimension = RUBBERBAND_DIMENSION,
  constant = RUBBERBAND_CONSTANT,
): number {
  if (overshoot === 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

function readScrollMetrics(container: HTMLElement | null) {
  if (container) {
    return {
      top: container.scrollTop,
      max: Math.max(0, container.scrollHeight - container.clientHeight),
    };
  }
  const doc = document.documentElement;
  return {
    top: window.scrollY || doc.scrollTop,
    max: Math.max(0, doc.scrollHeight - window.innerHeight),
  };
}

export function useElasticOverscroll({
  scrollContainerRef,
  contentRef,
  maxOffset = 38,
  enabled = true,
}: UseElasticOverscrollOptions) {
  const reducedMotion = useReducedMotion();
  const y = useMotionValue(0);

  useEffect(() => {
    const content = contentRef.current;
    if (!enabled || reducedMotion || !content) {
      if (content) {
        content.style.transform = "";
        content.style.willChange = "";
      }
      return;
    }

    const container = scrollContainerRef?.current ?? null;
    const target: EventTarget = container ?? window;

    let rawOvershoot = 0;
    let wheelTimer: number | null = null;
    let activeSpring: AnimationPlaybackControls | null = null;
    let activeTouchId: number | null = null;
    let lastTouchY = 0;

    const clearTransform = () => {
      content.style.transform = "";
      content.style.willChange = "";
    };

    const unsubscribe = y.on("change", (latest) => {
      if (!activeSpring && Math.abs(latest) < 0.05) {
        clearTransform();
      } else {
        if (content.style.willChange !== "transform") {
          content.style.willChange = "transform";
        }
        content.style.transform = `translate3d(0, ${latest.toFixed(3)}px, 0)`;
      }
    });

    const stopSpring = () => {
      if (activeSpring) {
        activeSpring.stop();
        activeSpring = null;
      }
    };

    const snapBack = () => {
      if (wheelTimer !== null) {
        window.clearTimeout(wheelTimer);
        wheelTimer = null;
      }
      rawOvershoot = 0;
      if (Math.abs(y.get()) < 0.1) {
        stopSpring();
        y.set(0);
        clearTransform();
        return;
      }
      stopSpring();
      activeSpring = animate(y, 0, {
        ...SNAP_BACK_SPRING,
        onComplete: () => {
          activeSpring = null;
          clearTransform();
        },
      });
    };

    const applyRawOvershoot = (nextRaw: number, smoothWheel = false) => {
      rawOvershoot = nextRaw;
      const damped = rubberband(rawOvershoot);
      const clamped = Math.max(-maxOffset, Math.min(maxOffset, damped));
      if (smoothWheel) {
        // Blend smoothly on discrete mouse-wheel ticks while remaining interruptible.
        stopSpring();
        activeSpring = animate(y, clamped, {
          ...WHEEL_PUSH_SPRING,
          onComplete: () => {
            activeSpring = null;
          },
        });
      } else {
        // Touch drag stays strictly 1:1 with the finger (zero lag).
        stopSpring();
        y.set(clamped);
      }
    };

    const onWheel = (event: Event) => {
      const e = event as WheelEvent;
      // Ignore vertical page overscroll if the wheel event originates inside an open dialog.
      if (!container && (e.target as Element | null)?.closest?.('[role="dialog"]')) {
        return;
      }
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX) || e.deltaY === 0) return;

      const { top, max } = readScrollMetrics(container);
      const atTop = top <= 1;
      const atBottom = top >= max - 1;
      const pushingPastTop = atTop && e.deltaY < 0;
      const pushingPastBottom = atBottom && e.deltaY > 0;

      if (pushingPastTop || pushingPastBottom) {
        // Ignore dying trackpad momentum tails (<4px) so snap-back fires immediately on lift.
        if (Math.abs(e.deltaY) < WHEEL_INERTIA_FLOOR) {
          if (rawOvershoot !== 0 && wheelTimer === null) {
            snapBack();
          }
          return;
        }
        const delta = Math.sign(-e.deltaY) * Math.min(48, Math.abs(e.deltaY) * 0.45);
        applyRawOvershoot(rawOvershoot + delta, true);
        if (wheelTimer !== null) window.clearTimeout(wheelTimer);
        wheelTimer = window.setTimeout(snapBack, WHEEL_SETTLE_MS);
        return;
      }

      // If user reverses direction while stretched, bleed back smoothly toward 0.
      if (rawOvershoot !== 0) {
        const nextRaw = rawOvershoot - e.deltaY * 0.5;
        if (Math.sign(nextRaw) !== Math.sign(rawOvershoot)) {
          snapBack();
        } else {
          applyRawOvershoot(nextRaw, true);
          if (wheelTimer !== null) window.clearTimeout(wheelTimer);
          wheelTimer = window.setTimeout(snapBack, WHEEL_SETTLE_MS);
        }
      }
    };

    const onTouchStart = (event: Event) => {
      const e = event as TouchEvent;
      if (activeTouchId !== null || e.touches.length === 0) return;
      if (!container && (e.target as Element | null)?.closest?.('[role="dialog"]')) {
        return;
      }
      const touch = e.touches[0]!;
      activeTouchId = touch.identifier;
      lastTouchY = touch.clientY;
      stopSpring();
    };

    const onTouchMove = (event: Event) => {
      if (activeTouchId === null) return;
      const e = event as TouchEvent;
      let touch: Touch | null = null;
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i]!.identifier === activeTouchId) {
          touch = e.touches[i]!;
          break;
        }
      }
      if (!touch) return;

      const dy = touch.clientY - lastTouchY;
      lastTouchY = touch.clientY;
      if (dy === 0) return;

      const { top, max } = readScrollMetrics(container);
      const atTop = top <= 1;
      const atBottom = top >= max - 1;

      if ((atTop && dy > 0) || (atBottom && dy < 0)) {
        applyRawOvershoot(rawOvershoot + dy * 0.85, false);
      } else if (rawOvershoot !== 0) {
        const nextRaw = rawOvershoot + dy * 0.85;
        if (Math.sign(nextRaw) !== Math.sign(rawOvershoot)) {
          rawOvershoot = 0;
          y.set(0);
          clearTransform();
        } else {
          applyRawOvershoot(nextRaw, false);
        }
      }
    };

    const onTouchEnd = (event: Event) => {
      if (activeTouchId === null) return;
      const e = event as TouchEvent;
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i]!.identifier === activeTouchId) {
          return;
        }
      }
      activeTouchId = null;
      snapBack();
    };

    target.addEventListener("wheel", onWheel, { passive: true });
    target.addEventListener("touchstart", onTouchStart, { passive: true });
    target.addEventListener("touchmove", onTouchMove, { passive: true });
    target.addEventListener("touchend", onTouchEnd, { passive: true });
    target.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      target.removeEventListener("wheel", onWheel);
      target.removeEventListener("touchstart", onTouchStart);
      target.removeEventListener("touchmove", onTouchMove);
      target.removeEventListener("touchend", onTouchEnd);
      target.removeEventListener("touchcancel", onTouchEnd);
      if (wheelTimer !== null) window.clearTimeout(wheelTimer);
      stopSpring();
      unsubscribe();
      clearTransform();
    };
  }, [scrollContainerRef, contentRef, maxOffset, enabled, reducedMotion, y]);
}
