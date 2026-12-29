"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import type { Picture } from "../data/projects";
import { CHARS } from "../lib/ascii";
import styles from "./Shot.module.css";

const CELL = 7; // CSS pixels per character
const LINE = 12;
const RISE_SECONDS = 1.1;
const FALL_SECONDS = 0.45;
const LATEST_START = 0.35; // when the last column moves, as a fraction of the time
const SLICE_MS = 5;
const BAND = 0.55; // height of the characters in front of the picture, as a fraction of it

interface Art {
  characters: HTMLCanvasElement;
  photo: ImageBitmap;
  cell: number;
  line: number;
  theme?: string;
}

/**
 * The picture in characters, in its own colours. This happens while the camera
 * flies, so it is done in slices that do not hold up a frame.
 */
async function prepare(img: HTMLImageElement, width: number, height: number): Promise<Art> {
  const { theme } = document.documentElement.dataset;
  const scale = Math.min(2, window.devicePixelRatio);
  const cell = Math.round(CELL * scale), line = Math.round(LINE * scale);
  const cols = Math.ceil((width * scale) / cell), rows = Math.ceil((height * scale) / line);
  await img.decode();
  const resized = (resizeWidth: number, resizeHeight: number) =>
    createImageBitmap(img, { resizeWidth, resizeHeight, resizeQuality: "high" });
  const [small, photo] = await Promise.all([resized(cols, rows), resized(cols * cell, rows * line)]);

  const canvas = (w: number, h: number, options?: CanvasRenderingContext2DSettings) => {
    const element = document.createElement("canvas");
    element.width = w;
    element.height = h;
    return element.getContext("2d", options)!;
  };
  const pixels = canvas(cols, rows, { willReadFrequently: true });
  pixels.drawImage(small, 0, 0);
  const { data } = pixels.getImageData(0, 0, cols, rows);

  const ctx = canvas(cols * cell, rows * line);
  ctx.font = `700 ${line * 0.92}px "JetBrains Mono", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  let pause = performance.now() + SLICE_MS;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i = (row * cols + col) * 4;
      const light = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
      // Dense characters are bright on a dark page, and dark on a light one.
      const tone = Math.min(1, 0.12 + 0.88 * (theme === "light" ? 1 - light : light));
      const char = CHARS[Math.round(tone * (CHARS.length - 1))];
      ctx.fillText(char, (col + 0.5) * cell, (row + 0.5) * line);
    }
    if (performance.now() > pause) {
      await new Promise(requestAnimationFrame);
      pause = performance.now() + SLICE_MS;
    }
  }
  const { width: w, height: h } = ctx.canvas;
  ctx.globalCompositeOperation = "source-in";
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, w, h);
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
  ctx.fillRect(0, 0, w, h);
  small.close();
  return { characters: ctx.canvas, photo, cell, line, theme };
}

/** Neighbouring columns move at about the same time, like the portrait's. */
function randomDelays(count: number) {
  const delays = [Math.random()];
  for (let i = 1; i < count; i++) {
    const next = delays[i - 1] + (Math.random() - 0.5) * 0.3;
    delays.push(Math.min(1, Math.max(0, next)));
  }
  return delays.map(delay => delay * LATEST_START);
}

interface ShotProps {
  picture: Picture;
  shown: boolean;
  /** When to start showing it, in `performance.now()` time. */
  from: number;
}

/**
 * A picture that comes up in characters, which turn into the real thing from
 * the bottom to the top. When it goes, it turns back into them and falls.
 */
export default function Shot({ picture, shown, from }: ShotProps) {
  const { src, width, height, alt } = picture;
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const artRef = useRef<Art>(undefined); // while any of the picture can be seen

  useEffect(() => {
    const frame = frameRef.current!;
    const canvas = canvasRef.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      frame.toggleAttribute("data-open", shown);
      return;
    }
    if (shown && "open" in frame.dataset) return;

    let raf = 0;
    let timer = 0;
    let cancelled = false;

    const animate = ({ characters, photo, cell, line }: Art) => {
      const { width: w, height: h } = characters;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      const delays = randomDelays(w / cell);
      const seconds = shown ? RISE_SECONDS : FALL_SECONDS;
      const toLine = (y: number) => Math.min(h, Math.max(0, Math.round(y / line) * line));
      const begin = performance.now();
      const step = (now: number) => {
        const time = (now - begin) / 1000 / seconds;
        if (time >= 1) {
          frame.toggleAttribute("data-open", shown);
          canvas.width = canvas.height = 0;
          return;
        }
        raf = requestAnimationFrame(step);
        ctx.clearRect(0, 0, w, h);
        delays.forEach((delay, i) => {
          const own = Math.min(1, Math.max(0, (time - delay) / (1 - LATEST_START)));
          const x = i * cell;
          if (!shown) {
            const fallen = toLine(own * own * h);
            if (fallen < h) ctx.drawImage(characters, x, 0, cell, h - fallen, x, fallen, cell, h - fallen);
            return;
          }
          // Two edges move up: characters start at the first, the picture at the second.
          const moved = (1 - (1 - own) ** 2) * (1 + BAND);
          const tip = toLine(h * (1 - moved)), seam = toLine(h * (1 + BAND - moved));
          if (seam > tip) ctx.drawImage(characters, x, tip, cell, seam - tip, x, tip, cell, seam - tip);
          if (h > seam) ctx.drawImage(photo, x, seam, cell, h - seam, x, seam, cell, h - seam);
        });
      };
      step(begin);
    };

    const arrive = async () => {
      const img = [...frame.querySelectorAll("img")].find(image => image.offsetWidth > 0);
      const [art] = await Promise.all([
        // Without the characters, the picture is simply there.
        img && prepare(img, frame.clientWidth, frame.clientHeight).catch(() => undefined),
        new Promise(resolve => { timer = window.setTimeout(resolve, Math.max(0, from - performance.now())); }),
      ]);
      if (cancelled) {
        art?.photo.close();
        return;
      }
      artRef.current = art;
      if (art) animate(art);
      else frame.toggleAttribute("data-open", true);
    };

    if (shown) {
      arrive();
    } else {
      frame.removeAttribute("data-open");
      const art = artRef.current;
      artRef.current = undefined;
      if (art?.theme === document.documentElement.dataset.theme) animate(art!);
      art?.photo.close();
    }
    return () => {
      cancelled = true;
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      canvas.width = canvas.height = 0;
    };
  }, [shown, from]);

  const image = (path: string) => (
    <Image src={path} width={width} height={height} alt={alt} sizes="(max-aspect-ratio: 1/1) 100vw, 56vw" />
  );
  return (
    <div ref={frameRef} className={styles.frame} style={{ "--aspect": width / height } as React.CSSProperties}>
      {typeof src === "string"
        ? image(src)
        : (["dark", "light"] as const).map(name => <span key={name} className={styles[name]}>{image(src[name])}</span>)}
      <canvas ref={canvasRef} aria-hidden="true" />
    </div>
  );
}
