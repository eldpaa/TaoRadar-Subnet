import type { CanvasHTMLAttributes } from "react";
import { useEffect, useRef } from "react";
import { cn } from "../../lib/utils";
import type { ThemeMode } from "../ThemeToggle";

export type AgentAvatarProps = Omit<CanvasHTMLAttributes<HTMLCanvasElement>, "children"> & {
  /** String seed to generate a unique deterministic avatar pattern */
  seed: string;
  /** Diameter in pixels */
  size?: number;
  /** Enable pixel animation (respects prefers-reduced-motion) */
  animated?: boolean;
  /** Active dashboard theme so pixel colors align with the Apple Titanium palette */
  theme?: ThemeMode;
};

const GRID_SIZE = 6;

/** Pulse: each pixel oscillates lightness independently */
const PULSE_SPEED = 0.002;
const PULSE_AMPLITUDE = 18;

/** Breathe: global slow lightness oscillation */
const BREATHE_SPEED = 0.001;
const BREATHE_AMPLITUDE = 8;

/** Wave: diagonal sweep across the grid */
const WAVE_SPEED = 0.0015;
const WAVE_AMPLITUDE = 13;
const WAVE_LENGTH = 3;

/** Sparkle: occasional bright titanium gleam */
const SPARKLE_SPEED = 0.004;
const SPARKLE_THRESHOLD = 0.92;
const SPARKLE_BOOST = 22;

/** Scale pulse: whole avatar breathes gently in size */
const SCALE_PULSE_SPEED = 0.0008;
const SCALE_PULSE_AMOUNT = 0.03;

const GLOW_RADIUS_RATIO = 0.25;

/** Simple deterministic hash from a string */
const hashSeed = (str: string): number => {
  let hash = 0;
  for (const char of str) {
    hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  }
  return Math.abs(hash);
};

/** Seeded PRNG (mulberry32) */
const createRng = (seed: number) => {
  let state = seed;
  return () => {
    state = (state + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
};

type HSL = readonly [hue: number, saturation: number, lightness: number];

/** Standardized Waskita Apple Titanium palettes (Light & Dark) */
const TITANIUM_PALETTES: Record<ThemeMode, readonly [HSL, HSL, HSL]> = {
  // Natural Titanium (#A2845E), Silver Titanium (#8E8E93), Deep Ink Charcoal (#1D1D1F)
  light: [
    [34, 27, 52],
    [240, 3, 62],
    [240, 4, 30],
  ],
  // Natural Titanium (#AC8E68), Silver Titanium (#AEAEB2), Graphite Titanium (#48484A -> #F5F5F7)
  dark: [
    [34, 29, 55],
    [240, 3, 69],
    [240, 4, 38],
  ],
};

interface Cell {
  brightness: number;
  colorIndex: 0 | 1 | 2;
  phase: number;
  sparklePhase: number;
}

/** Build a deterministic 6x6 grid with per-cell metadata (matches SmoothUI Harper pattern) */
const generateGrid = (hash: number): Cell[][] => {
  const rng = createRng(hash + 1);
  const grid: Cell[][] = [];

  for (let y = 0; y < GRID_SIZE; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      row.push({
        brightness: 0.35 + rng() * 0.65,
        colorIndex: (Math.floor(rng() * 3) % 3) as 0 | 1 | 2,
        phase: rng() * Math.PI * 2,
        sparklePhase: rng() * Math.PI * 2,
      });
    }
    grid.push(row);
  }

  return grid;
};

export function AgentAvatar({
  seed,
  size = 36,
  animated = true,
  theme = "dark",
  className,
  ...props
}: AgentAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const hash = hashSeed(seed);
    const palette = TITANIUM_PALETTES[theme];
    const grid = generateGrid(hash);
    const cellSize = size / GRID_SIZE;
    const half = size / 2;
    const baseFill = theme === "dark" ? "#1C1C1E" : "#1D1D1F";
    const ringStroke =
      theme === "dark" ? "rgba(245, 245, 247, 0.16)" : "rgba(29, 29, 31, 0.16)";

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let shouldAnimate = animated && !motionQuery.matches;

    const draw = (time: number) => {
      ctx.clearRect(0, 0, size, size);

      // Scale pulse — whole avatar breathes subtly
      const scale = shouldAnimate
        ? 1 + Math.sin(time * SCALE_PULSE_SPEED) * SCALE_PULSE_AMOUNT
        : 1;

      ctx.save();
      ctx.translate(half, half);
      ctx.scale(scale, scale);
      ctx.translate(-half, -half);

      // Clip to circle
      ctx.beginPath();
      ctx.arc(half, half, half, 0, Math.PI * 2);
      ctx.clip();

      // Apple Titanium deep backdrop
      ctx.fillStyle = baseFill;
      ctx.fillRect(0, 0, size, size);

      // Global breathe offset for lightness
      const breatheOffset = shouldAnimate
        ? Math.sin(time * BREATHE_SPEED) * BREATHE_AMPLITUDE
        : 0;

      // Draw pixel grid
      for (let y = 0; y < GRID_SIZE; y++) {
        const row = grid[y]!;
        for (let x = 0; x < GRID_SIZE; x++) {
          const cell = row[x]!;
          const [h, s, l] = palette[cell.colorIndex];

          const pulse = shouldAnimate
            ? Math.sin(time * PULSE_SPEED + cell.phase) * PULSE_AMPLITUDE
            : 0;

          const waveDist = (x + y) / WAVE_LENGTH;
          const wave = shouldAnimate
            ? Math.sin(time * WAVE_SPEED + waveDist) * WAVE_AMPLITUDE
            : 0;

          const sparkleVal = shouldAnimate
            ? Math.sin(time * SPARKLE_SPEED + cell.sparklePhase)
            : 0;
          const sparkle =
            sparkleVal > SPARKLE_THRESHOLD
              ? ((sparkleVal - SPARKLE_THRESHOLD) / (1 - SPARKLE_THRESHOLD)) * SPARKLE_BOOST
              : 0;

          const finalLight = Math.min(
            88,
            Math.max(16, (l + pulse + breatheOffset + wave + sparkle) * cell.brightness),
          );

          ctx.shadowColor = `hsl(${h}, ${s}%, ${finalLight}%)`;
          ctx.shadowBlur = cellSize * 0.45;
          ctx.fillStyle = `hsl(${h}, ${s}%, ${finalLight}%)`;
          ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
        }
      }

      ctx.shadowBlur = 0;
      ctx.restore();

      // Subtle titanium outer ring matching Apple hairline aesthetic
      const [gh, gs, gl] = palette[0];
      ctx.save();
      ctx.shadowColor = `hsla(${gh}, ${gs}%, ${gl}%, 0.35)`;
      ctx.shadowBlur = size * GLOW_RADIUS_RATIO;
      ctx.beginPath();
      ctx.arc(half, half, half - 0.75, 0, Math.PI * 2);
      ctx.strokeStyle = ringStroke;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();

      if (shouldAnimate && !document.hidden) {
        rafRef.current = requestAnimationFrame(draw);
      }
    };

    const startOrRenderStatic = () => {
      cancelAnimationFrame(rafRef.current);
      shouldAnimate = animated && !motionQuery.matches;
      if (shouldAnimate && !document.hidden) {
        rafRef.current = requestAnimationFrame(draw);
      } else {
        draw(0);
      }
    };

    motionQuery.addEventListener("change", startOrRenderStatic);
    document.addEventListener("visibilitychange", startOrRenderStatic);
    startOrRenderStatic();

    return () => {
      cancelAnimationFrame(rafRef.current);
      motionQuery.removeEventListener("change", startOrRenderStatic);
      document.removeEventListener("visibilitychange", startOrRenderStatic);
    };
  }, [seed, size, animated, theme]);

  return (
    <canvas
      aria-label={`Waskita ${seed} emblem`}
      className={cn("shrink-0 rounded-full", className)}
      ref={canvasRef}
      role="img"
      style={{ height: size, width: size }}
      {...props}
    />
  );
}

export default AgentAvatar;
