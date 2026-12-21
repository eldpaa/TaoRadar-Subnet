import type { Transition } from "framer-motion";

/**
 * Shared animation constants following SmoothUI design.md & Fluid Functionalism:
 * enter uses critically/lightly damped springs; exit uses a slightly faster tween.
 */
export const SPRING_DEFAULT: Transition = {
  type: "spring",
  duration: 0.25,
  bounce: 0.05,
};

export const SPRING_SNAPPY: Transition = {
  type: "spring",
  duration: 0.2,
  bounce: 0,
};

export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_IN_OUT = [0.645, 0.045, 0.355, 1] as const;

export const smoothSpring = {
  fast: {
    type: "spring" as const,
    duration: 0.08,
    bounce: 0,
    exit: { duration: 0.06 },
  },
  moderate: {
    type: "spring" as const,
    duration: 0.16,
    bounce: 0,
    exit: { duration: 0.12 },
  },
  slow: {
    type: "spring" as const,
    duration: 0.24,
    bounce: 0.12,
    exit: { duration: 0.16 },
  },
} as const;
