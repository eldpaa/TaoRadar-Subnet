import type { Transition } from "framer-motion";

export const FLUID_SPRING: Transition = {
  type: "spring",
  duration: 0.44,
  bounce: 0.22,
};

export const LUXURIOUS_SPRING: Transition = {
  duration: 0.68,
  ease: [0.16, 1, 0.3, 1],
};

/** Calm, unhurried glide for metric progress bars, ring arcs, and synced numbers (1150ms). */
export const METRIC_GLIDE: Transition = {
  duration: 1.15,
  ease: [0.22, 0.61, 0.36, 1],
};

export const SNAPPY_EASE_OUT: Transition = {
  duration: 0.22,
  ease: [0.23, 1, 0.32, 1],
};

export const TAP_FEEDBACK = {
  scale: 0.98,
  transition: { duration: 0.075, ease: [0.23, 1, 0.32, 1] as const },
};

export const BUTTON_PRESS_TAP = {
  scale: 0.96,
  transition: { duration: 0.1, ease: [0.23, 1, 0.32, 1] as const },
};

export const BUTTON_PRESS_SPRING: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 17,
  mass: 0.75,
};
