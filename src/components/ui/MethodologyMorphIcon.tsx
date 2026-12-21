import { cn } from "../../lib/utils";

interface MethodologyMorphIconProps {
  open: boolean;
  className?: string;
}

/**
 * 3-bar horizontal sliders icon that morphs smoothly into an X (rotate +-45deg, 300ms)
 * when the Methodology modal opens, and morphs back symmetrically on close.
 */
export function MethodologyMorphIcon({ open, className }: MethodologyMorphIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-slot="methodology-morph-icon"
      data-open={open ? "true" : "false"}
      className={cn("methodology-morph-icon size-4 shrink-0", className)}
    >
      {/* Top slider bar -> translates to center + rotates +45deg */}
      <g className="morph-bar morph-bar-top">
        <line x1="4" y1="5" x2="20" y2="5" />
        <line x1="14" y1="3" x2="14" y2="7" className="morph-tick morph-tick-top" />
      </g>

      {/* Middle slider bar -> collapses horizontally & fades into X center */}
      <g className="morph-bar morph-bar-mid">
        <line x1="4" y1="12" x2="20" y2="12" />
        <line x1="8" y1="10" x2="8" y2="14" className="morph-tick morph-tick-mid" />
      </g>

      {/* Bottom slider bar -> translates to center + rotates -45deg */}
      <g className="morph-bar morph-bar-bot">
        <line x1="4" y1="19" x2="20" y2="19" />
        <line x1="16" y1="17" x2="16" y2="21" className="morph-tick morph-tick-bot" />
      </g>
    </svg>
  );
}
