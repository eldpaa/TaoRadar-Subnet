import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { SPRING_DEFAULT } from "../../lib/animation";
import { cn } from "../../lib/utils";

export interface SmoothButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "prefix"> {
  variant?: "solid" | "outline" | "ghost" | "soft";
  shape?: "default" | "pill";
  loading?: boolean;
  prefix?: ReactNode;
  suffix?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}

function Spinner() {
  return (
    <svg aria-hidden="true" className="size-4 animate-spin" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
      <path
        className="opacity-90"
        d="M12 2a10 10 0 0 1 10 10"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="3"
      />
    </svg>
  );
}

const VARIANT_CLASSES: Record<NonNullable<SmoothButtonProps["variant"]>, string> = {
  solid: "bg-btn-bg text-btn-fg hover:opacity-90",
  outline: "border border-[var(--border-card)] bg-card text-primary hover:border-secondary",
  soft: "bg-surface text-primary hover:opacity-90",
  ghost: "bg-transparent text-secondary hover:bg-surface hover:text-primary",
};

export function SmoothButton({
  className,
  variant = "outline",
  shape = "default",
  loading = false,
  prefix,
  suffix,
  disabled,
  children,
  ref,
  type = "button",
  ...props
}: SmoothButtonProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <button
      ref={ref}
      type={type}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(
        "relative inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap px-4 text-[13px] font-medium outline-none transition-[transform,background-color,border-color,color,opacity] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-secondary active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100",
        shape === "pill" ? "rounded-full" : "rounded-xl",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "inline-flex items-center justify-center gap-[inherit] transition-opacity duration-150 ease-out motion-reduce:transition-none",
          loading && "opacity-0",
        )}
      >
        {prefix}
        {children}
        {suffix}
      </span>

      <AnimatePresence initial={false}>
        {loading ? (
          <motion.span
            key="spinner"
            aria-hidden="true"
            initial={shouldReduceMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={shouldReduceMotion ? { duration: 0 } : SPRING_DEFAULT}
            className="absolute inset-0 flex items-center justify-center"
          >
            <Spinner />
          </motion.span>
        ) : null}
      </AnimatePresence>
    </button>
  );
}
