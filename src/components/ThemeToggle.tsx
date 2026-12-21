import { useRef } from "react";
import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { TAP_FEEDBACK } from "../lib/motion";
import { cn } from "../lib/utils";

export type ThemeMode = "dark" | "light";

export interface ThemeToggleOrigin {
  x: number;
  y: number;
}

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: (origin: ThemeToggleOrigin) => void;
  className?: string;
}

export function ThemeToggle({ theme, onToggle, className }: ThemeToggleProps) {
  const isDark = theme === "dark";
  const btnRef = useRef<HTMLButtonElement | null>(null);

  function handleClick() {
    const el = btnRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      onToggle({
        x: Math.round(rect.left + rect.width / 2),
        y: Math.round(rect.top + rect.height / 2),
      });
      return;
    }
    onToggle({ x: 200, y: 36 });
  }

  return (
    <motion.button
      ref={btnRef}
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={handleClick}
      whileTap={TAP_FEEDBACK}
      className={cn(
        "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-card)] bg-surface text-primary transition-colors duration-150 hover:border-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary",
        className,
      )}
    >
      {isDark ? (
        <Sun className="size-4 stroke-[1.6]" aria-hidden="true" />
      ) : (
        <Moon className="size-4 stroke-[1.6]" aria-hidden="true" />
      )}
    </motion.button>
  );
}
