import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "../../lib/utils";

export interface DotMorphPillProps {
  dotClassName: string;
  className?: string;
  children: ReactNode;
}

const DOT_MORPH_SPRING = {
  type: "spring" as const,
  stiffness: 600,
  damping: 22,
};

export function DotMorphPill({ dotClassName, className, children }: DotMorphPillProps) {
  const [isHovered, setIsHovered] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const [isHoverDevice, setIsHoverDevice] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
    setIsHoverDevice(mediaQuery.matches);

    const handleChange = (e: MediaQueryListEvent) => {
      setIsHoverDevice(e.matches);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  const morphed = !shouldReduceMotion && isHoverDevice && isHovered;

  return (
    <span
      onMouseEnter={() => {
        if (isHoverDevice) setIsHovered(true);
      }}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "inline-flex select-none items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-surface px-2.5 py-1 font-mono text-[11px] font-medium text-primary",
        className,
      )}
    >
      <span
        className="inline-flex h-3.5 w-1.5 shrink-0 items-center justify-center"
        aria-hidden="true"
      >
        <motion.span
          initial={false}
          animate={
            morphed
              ? { width: 4, height: 13, borderRadius: 999 }
              : { width: 6, height: 6, borderRadius: 999 }
          }
          transition={shouldReduceMotion ? { duration: 0 } : DOT_MORPH_SPRING}
          className={cn("inline-block", dotClassName)}
        />
      </span>
      {children}
    </span>
  );
}
