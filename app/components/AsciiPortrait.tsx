"use client";

import { useEffect, useRef } from "react";
import { CHARS, PORTRAIT_ASPECT, enhance, toCells } from "../lib/ascii";
import { heroExit } from "../lib/heroExit";
import { useTheme, type Theme } from "../lib/useTheme";
import styles from "./Hero.module.css";

type RGB = [number, number, number];

interface AsciiPortraitProps {
  /** A cutout with a transparent background. */
  imageSrc: string;
  alt: string;
}

// Sparse to dense characters: light on the dark page, ink on the light one.
const RAMPS: Record<Theme, [RGB, RGB, RGB]> = {
  dark: [[8, 32, 80], [40, 145, 235], [175, 255, 255]],
  light: [[165, 190, 215], [45, 95, 165], [8, 22, 58]],
};
// Slices of a glitch flash in this color, like a misaligned screen.
const GLITCH_RAMPS: Record<Theme, [RGB, RGB, RGB]> = {
  dark: [[70, 8, 40], [235, 45, 120], [255, 190, 210]],
  light: [[245, 175, 195], [225, 40, 110], [120, 0, 50]],
};
const SHADES = 24;

const CELL_WIDTH = 3; // CSS pixels; smaller means more characters and more detail
const SOURCE_WIDTH = 900;
// How strongly each cell is tinted behind its character.
const GLOW: Record<Theme, number> = { dark: 0.3, light: 0.5 };
const FRAME_MS = 1000 / 24;
const REVEAL_MS = 1800;
const SCRAMBLE_MS = 300;

// A glitch is a short burst; its slices jump to new places every GLITCH_STEP_MS.
const GLITCH_STEP_MS = 70;
const FLICK_CHANCE = 0.0015; // per character and frame, outside of bursts too
const MELT_FLICK_CHANCE = 0.06;

const between = (min: number, max: number) => min + Math.random() * (max - min);

interface Slice {
  shift: number;
  ramp: number;
  dim: number;
}

/** One entry per row: how that row is displaced, or undefined if it is not. */
function randomSlices(rows: number, cols: number) {
  const slices: (Slice | undefined)[] = new Array(rows);
  for (let n = Math.round(between(3, 7)); n > 0; n--) {
    const slice = {
      shift: Math.round(between(-0.12, 0.12) * cols),
      ramp: Math.random() < 0.45 ? 1 : 0,
      dim: between(0.7, 1.15),
    };
    const from = Math.floor(Math.random() * rows);
    const to = Math.min(rows, from + Math.ceil(between(0.01, 0.09) * rows));
    slices.fill(slice, from, to);
  }
  return slices;
}

/** When each column starts to fall, 0..1. Neighbours are alike, so it drips. */
function randomDelays(cols: number) {
  const delays = new Float32Array(cols);
  let drift = Math.random();
  for (let col = 0; col < cols; col++) {
    drift = Math.min(1, Math.max(0, drift + between(-0.13, 0.13)));
    delays[col] = Math.min(1, Math.max(0, drift * 0.8 + Math.random() * 0.2));
  }
  return delays;
}

function shadeColor([dark, mid, bright]: [RGB, RGB, RGB], t: number) {
  const [from, to, f] = t < 0.6 ? [dark, mid, t / 0.6] : [mid, bright, (t - 0.6) / 0.4];
  return `rgb(${from.map((c, i) => Math.round(c + (to[i] - c) * f)).join(",")})`;
}

/** Every character in every shade of both ramps, drawn once and then copied from. */
function buildAtlas(theme: Theme, cellW: number, cellH: number) {
  const atlas = document.createElement("canvas");
  atlas.width = cellW * CHARS.length;
  atlas.height = cellH * SHADES * 2;
  const ctx = atlas.getContext("2d", { willReadFrequently: true })!;
  ctx.font = `700 ${cellW / 0.6}px 'JetBrains Mono', monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let s = 0; s < SHADES * 2; s++) {
    const level = (s % SHADES) / (SHADES - 1);
    ctx.fillStyle = shadeColor(s < SHADES ? RAMPS[theme] : GLITCH_RAMPS[theme], level);
    for (let c = 0; c < CHARS.length; c++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(c * cellW, s * cellH, cellW, cellH);
      ctx.clip();
      ctx.globalAlpha = GLOW[theme] * level;
      ctx.fillRect(c * cellW, s * cellH, cellW, cellH);
      ctx.globalAlpha = 1;
      ctx.fillText(CHARS[c], (c + 0.5) * cellW, (s + 0.5) * cellH);
      ctx.restore();
    }
  }
  return atlas;
}

export default function AsciiPortrait({ imageSrc, alt }: AsciiPortraitProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current!;
    const screen = canvas.getContext("2d")!;
    // The whole portrait is kept here; the screen gets its columns, fallen or not.
    // It stays in normal memory: thousands of tiny copies are quick there, and
    // only one picture per frame has to go to the graphics card.
    const sheet = document.createElement("canvas");
    const ctx = sheet.getContext("2d", { willReadFrequently: true })!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false;
    let raf = 0;
    let observer: ResizeObserver | undefined;

    const start = async () => {
      const img = new Image();
      img.src = imageSrc;
      await Promise.all([
        img.decode(),
        // Without the web font the fallback monospace font is fine.
        document.fonts.load("700 10px 'JetBrains Mono'").catch(() => undefined),
      ]);
      if (cancelled) return;
      const picture = enhance(img, SOURCE_WIDTH, theme === "light");

      let cols = 0, rows = 0, cellW = 0, cellH = 0;
      let cells: Float32Array = new Float32Array(0);
      let drawn = new Int32Array(0); // what each cell shows now, to skip unchanged ones
      let atlas: HTMLCanvasElement;
      let delays = new Float32Array(0);

      const layout = () => {
        const dpr = window.devicePixelRatio || 1;
        cellW = Math.max(1, Math.round(CELL_WIDTH * dpr));
        cellH = cellW * 2; // a character is about twice as tall as it is wide
        cols = Math.max(1, Math.floor((canvas.clientWidth * dpr) / cellW));
        rows = Math.max(1, Math.round(cols / PORTRAIT_ASPECT / 2));
        canvas.width = sheet.width = cols * cellW;
        canvas.height = sheet.height = rows * cellH;
        delays = randomDelays(cols);
        cells = toCells(picture, cols, rows);
        drawn = new Int32Array(cols * rows).fill(-1);
        atlas = buildAtlas(theme, cellW, cellH);
      };

      let slices: (Slice | undefined)[] = [];
      let nextGlitch = REVEAL_MS + 700;
      let glitchEnd = 0;
      let nextStep = 0;

      const updateGlitch = (elapsed: number) => {
        if (elapsed >= nextGlitch) {
          glitchEnd = elapsed + between(260, 520);
          nextGlitch = glitchEnd + between(1800, 4200);
        }
        if (elapsed >= glitchEnd) {
          slices = [];
        } else if (elapsed >= nextStep) {
          slices = randomSlices(rows, cols);
          nextStep = elapsed + GLITCH_STEP_MS;
        }
      };

      const draw = (elapsed: number) => {
        if (!still) updateGlitch(elapsed);
        const t = elapsed / 1000;
        const flick = heroExit.progress > 0 ? MELT_FLICK_CHANCE : FLICK_CHANCE;
        for (let col = 0; col < cols; col++) {
          const age = elapsed - (col / cols) * REVEAL_MS;
          if (age < 0) break;
          for (let row = 0; row < rows; row++) {
            const i = row * cols + col;
            const slice = slices[row];
            const from = col - (slice?.shift ?? 0);
            const base = from >= 0 && from < cols ? cells[i - col + from] : 0;
            let value = base;
            let char = -1;
            if (!still) {
              // A band of light drifts across the face, over a faint ripple.
              const band = Math.sin((col / cols) * 3 + (row / rows) * 2 - t * 1.1);
              const ripple = Math.sin(col * 0.35 + t * 2.1) * Math.sin(row * 0.45 - t * 1.7);
              value = base * (slice?.dim ?? 1) * (1 + 0.16 * Math.max(0, band) ** 4 + 0.05 * ripple);
              if (base > 0.03 && (age < SCRAMBLE_MS || Math.random() < flick)) char = Math.floor(Math.random() * CHARS.length);
            }
            value = Math.min(1, value);
            if (char < 0) char = Math.floor(value * (CHARS.length - 1));
            const shade = Math.floor(value * (SHADES - 1)) + (slice?.ramp ?? 0) * SHADES;

            const key = shade * CHARS.length + char;
            if (drawn[i] === key) continue;
            drawn[i] = key;
            const x = col * cellW, y = row * cellH;
            ctx.clearRect(x, y, cellW, cellH);
            ctx.drawImage(atlas, char * cellW, shade * cellH, cellW, cellH, x, y, cellW, cellH);
          }
        }
      };

      const show = () => {
        const { progress } = heroExit;
        screen.clearRect(0, 0, canvas.width, canvas.height);
        if (progress === 0) {
          screen.drawImage(sheet, 0, 0);
          return;
        }
        for (let col = 0; col < cols; col++) {
          const fallen = Math.max(0, progress * 1.7 - delays[col] * 0.7) ** 2;
          const drop = Math.round(fallen * rows) * cellH; // by whole characters
          if (drop < canvas.height) {
            screen.drawImage(sheet, col * cellW, 0, cellW, canvas.height, col * cellW, drop, cellW, canvas.height);
          }
        }
      };

      const begin = performance.now();
      const now = () => (still ? Infinity : performance.now() - begin);
      let last = -Infinity;
      let shown = -1;
      const tick = (time: number) => {
        raf = requestAnimationFrame(tick);
        const { progress } = heroExit;
        const moved = progress !== shown;
        if (progress === 1 && !moved) return; // nothing left to see
        const due = time - last >= FRAME_MS - 2;
        if (due) {
          last = time;
          draw(now());
        }
        if (due || moved) show();
        shown = progress;
      };

      // Also fires once right away, which does the first layout.
      observer = new ResizeObserver(() => {
        layout();
        draw(now());
        show();
      });
      observer.observe(canvas);
      if (!still) raf = requestAnimationFrame(tick);
    };

    start().catch(error => console.error("Could not draw the ASCII portrait:", error));

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [imageSrc, theme]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={alt}
      className={styles.portrait}
      style={{ "--aspect": PORTRAIT_ASPECT } as React.CSSProperties}
    />
  );
}
