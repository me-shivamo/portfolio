"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import type { Picture } from "../data/projects";
import { CHARS } from "../lib/ascii";
import { useTheme } from "../lib/useTheme";
import styles from "./Shot.module.css";

const CELL = 7; // CSS pixels per character
const LINE = 12;
const SECONDS = 1.3;
const LATEST_START = 0.4; // when the last column lets go, as a fraction of the time

/** The picture in characters, in its own colours, on the colour of the page. */
function drawCover(img: HTMLImageElement, width: number, height: number, scale: number, ink: boolean) {
  const cell = Math.round(CELL * scale);
  const line = Math.round(LINE * scale);
  const cols = Math.ceil((width * scale) / cell);
  const rows = Math.ceil((height * scale) / line);

  const small = document.createElement("canvas");
  small.width = cols;
  small.height = rows;
  const pixels = small.getContext("2d", { willReadFrequently: true })!;
  pixels.imageSmoothingQuality = "high";
  pixels.drawImage(img, 0, 0, cols, rows);
  const { data } = pixels.getImageData(0, 0, cols, rows);

  const cover = document.createElement("canvas");
  cover.width = cols * cell;
  cover.height = rows * line;
  const ctx = cover.getContext("2d")!;
  ctx.font = `700 ${line * 0.92}px "JetBrains Mono", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  for (let i = 0; i < cols * rows; i++) {
    const light = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
    // Dense characters are bright on a dark page, and dark on a light one.
    const tone = Math.min(1, 0.12 + 0.88 * (ink ? 1 - light : light));
    const char = CHARS[Math.round(tone * (CHARS.length - 1))];
    ctx.fillText(char, ((i % cols) + 0.5) * cell, (Math.floor(i / cols) + 0.5) * line);
  }
  ctx.globalCompositeOperation = "source-in";
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, cover.width, cover.height);
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
  ctx.fillRect(0, 0, cover.width, cover.height);
  return { cover, cell };
}

/** Neighbouring columns let go at about the same time, like the portrait's. */
function randomDelays(count: number) {
  const delays = [Math.random()];
  for (let i = 1; i < count; i++) {
    const next = delays[i - 1] + (Math.random() - 0.5) * 0.3;
    delays.push(Math.min(1, Math.max(0, next)));
  }
  return delays.map(delay => delay * LATEST_START);
}

const className = (theme: string) => (theme === "dark" ? styles.dark : styles.light);

/** A picture that arrives in characters, which melt away when it is in view. */
export default function Shot({ picture }: { picture: Picture }) {
  const { src, width, height, alt } = picture;
  const theme = useTheme();
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const seen = useRef(false);

  useEffect(() => {
    const frame = frameRef.current!;
    const canvas = canvasRef.current!;
    if (seen.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    let near = false;
    let art: ReturnType<typeof drawCover> | undefined;

    const cover = () => {
      const img = [...frame.querySelectorAll("img")].find(image => image.offsetWidth > 0);
      if (art || seen.current || !near || !img?.complete || !img.naturalWidth) return;
      const scale = Math.min(2, window.devicePixelRatio);
      art = drawCover(img, frame.clientWidth, frame.clientHeight, scale, theme === "light");
      canvas.width = art.cover.width;
      canvas.height = art.cover.height;
      canvas.getContext("2d")!.drawImage(art.cover, 0, 0);
    };
    const uncover = () => {
      seen.current = true;
      if (!art) return; // too late for the characters: just show the picture
      const { cover: characters, cell } = art;
      const ctx = canvas.getContext("2d")!;
      const delays = randomDelays(canvas.width / cell);
      const begin = performance.now();
      const step = (now: number) => {
        const time = (now - begin) / 1000 / SECONDS;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (time >= 1) {
          canvas.width = canvas.height = 0;
          return;
        }
        delays.forEach((delay, i) => {
          const fall = Math.max(0, (time - delay) / (1 - LATEST_START)) ** 2 * canvas.height;
          if (fall < canvas.height) {
            ctx.drawImage(characters, i * cell, 0, cell, canvas.height, i * cell, fall, cell, canvas.height);
          }
        });
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };

    const approach = new IntersectionObserver(([entry]) => {
      near = entry.isIntersecting;
      cover();
    }, { rootMargin: "100% 0px" });
    const arrive = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      approach.disconnect();
      arrive.disconnect();
      uncover();
    }, { rootMargin: "0px 0px -35% 0px" });
    approach.observe(frame);
    arrive.observe(frame);
    frame.addEventListener("load", cover, true); // load events do not bubble
    return () => {
      cancelAnimationFrame(raf);
      approach.disconnect();
      arrive.disconnect();
      frame.removeEventListener("load", cover, true);
      canvas.width = canvas.height = 0;
    };
  }, [theme]);

  const image = (path: string, extra?: string) => (
    <Image src={path} width={width} height={height} alt={alt} className={extra} sizes="(max-width: 1000px) 100vw, 58vw" />
  );
  return (
    <div ref={frameRef} className={styles.frame} style={{ aspectRatio: `${width} / ${height}` }}>
      {typeof src === "string"
        ? image(src)
        : (["dark", "light"] as const).map(name => (
            <span key={name} className={className(name)}>{image(src[name])}</span>
          ))}
      <canvas ref={canvasRef} aria-hidden="true" />
    </div>
  );
}
