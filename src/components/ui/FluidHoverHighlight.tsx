import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { UseFluidHoverReturn } from "../../hooks/useFluidHover";
import { smoothSpring } from "../../lib/animation";
import { cn } from "../../lib/utils";

interface FluidHoverHighlightProps {
  hover: Pick<UseFluidHoverReturn, "activeIndex" | "itemRects" | "isMeasured" | "sessionRef">;
  className?: string;
}

export function FluidHoverHighlight({ hover, className }: FluidHoverHighlightProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const rect =
    hover.isMeasured && hover.activeIndex !== null
      ? (hover.itemRects[hover.activeIndex] ?? null)
      : null;

  return (
    <AnimatePresence>
      {rect ? (
        <motion.div
          key={hover.sessionRef.current}
          aria-hidden="true"
          data-slot="fluid-hover-highlight"
          initial={{
            opacity: 0,
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height,
          }}
          animate={{
            opacity: 1,
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height,
          }}
          exit={{ opacity: 0, transition: smoothSpring.fast.exit }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : {
                  ...smoothSpring.fast,
                  opacity: { duration: 0.08 },
                }
          }
          className={cn(
            "pointer-events-none absolute top-0 left-0 z-0 rounded-lg bg-surface",
            className,
          )}
        />
      ) : null}
    </AnimatePresence>
  );
}
