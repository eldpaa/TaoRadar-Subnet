import { useEffect, useMemo, useRef } from "react";
import { animate, useReducedMotion } from "framer-motion";
import { cn } from "../../lib/utils";

/** Calm, unhurried glide synced 1:1 with metric progress bars (1150ms easeOutCubic). */
const COUNTER_DURATION_S = 1.15;
const GLIDE_EASE = [0.22, 0.61, 0.36, 1] as const;

export interface NumberCounterProps {
  value: number;
  format?: Intl.NumberFormatOptions;
  prefix?: string;
  suffix?: string;
  className?: string;
}

export function NumberCounter({
  value,
  format,
  prefix = "",
  suffix = "",
  className,
}: NumberCounterProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const displayRef = useRef<HTMLSpanElement | null>(null);
  const currentRef = useRef<number>(value);
  const hasMountedRef = useRef<boolean>(false);

  const isInteger =
    !format ||
    ((format.maximumFractionDigits ?? 0) === 0 && (format.minimumFractionDigits ?? 0) === 0);

  const formatter = useMemo(
    () =>
      new Intl.NumberFormat(
        "en-US",
        format ?? {
          maximumFractionDigits: 0,
        },
      ),
    [format],
  );

  const formatOutput = useMemo(
    () => (num: number) => {
      const normalized = isInteger ? Math.round(num) : num;
      const safe = Object.is(normalized, -0) ? 0 : normalized;
      return `${prefix}${formatter.format(safe)}${suffix}`;
    },
    [formatter, isInteger, prefix, suffix],
  );
  const initialTextRef = useRef<string>(formatOutput(value));

  useEffect(() => {
    const node = displayRef.current;
    if (!node) return;

    // Never count up from zero on initial mount — only animate genuine value changes.
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      currentRef.current = value;
      node.textContent = formatOutput(value);
      return;
    }

    const prefersReducedNow =
      reducedMotion ||
      (typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    const from = currentRef.current;
    if (
      prefersReducedNow ||
      !Number.isFinite(from) ||
      !Number.isFinite(value) ||
      from === value
    ) {
      currentRef.current = value;
      node.textContent = formatOutput(value);
      return;
    }

    const controls = animate(from, value, {
      duration: COUNTER_DURATION_S,
      ease: GLIDE_EASE,
      onUpdate(latest) {
        currentRef.current = latest;
        if (displayRef.current) {
          displayRef.current.textContent = formatOutput(latest);
        }
      },
      onComplete() {
        currentRef.current = value;
        if (displayRef.current) {
          displayRef.current.textContent = formatOutput(value);
        }
      },
    });

    return () => {
      controls.stop();
    };
  }, [value, reducedMotion, formatOutput]);

  return (
    <span
      ref={displayRef}
      data-slot="number-counter"
      style={{ fontVariantNumeric: "tabular-nums" }}
      className={cn("font-sans tabular-nums", className)}
    >
      {initialTextRef.current}
    </span>
  );
}
