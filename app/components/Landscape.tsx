"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createRenderer, type Renderer } from "../lib/asciiRenderer";
import { DAY_MS, GITHUB_PROFILE, SINCE, type GitHubData } from "../lib/github";
import {
  MAP_WEEKS, beaconTop, buildWorld, cameraAt, pick, project, scrollToWeek,
  type Camera,
} from "../lib/landscape";
import { heroExit } from "../lib/heroExit";
import { useTheme } from "../lib/useTheme";
import styles from "./Landscape.module.css";

/** Sent with a repository name to fly to its beacon. */
export const FLY_EVENT = "landscape:fly";

/** Screens of scrolling in which the hero gives way. Also in the CSS file. */
const HERO_SCREENS = 1.2;

// Characters grow, so that there are fewer to trace, while frames are slow.
const SLOW_FRAME = 0.034; // seconds
const FRAMES_TO_JUDGE = 24;
const MAX_CELL = 7; // CSS pixels

const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

const contributions = (count: number) =>
  `${count ? count.toLocaleString("en-US") : "No"} ${count === 1 ? "contribution" : "contributions"}`;

function setText(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Fade an element, and take it out of reach while it cannot be seen. */
function setShown(element: HTMLElement, opacity: number) {
  element.style.opacity = opacity.toFixed(2);
  element.style.visibility = opacity < 0.02 ? "hidden" : "visible";
}

interface LandscapeProps {
  data: GitHubData;
  /** The opening screen, which melts into the landscape. */
  children: React.ReactNode;
}

export default function Landscape({ data, children }: LandscapeProps) {
  const world = useMemo(() => buildWorld(data), [data]);
  const theme = useTheme();
  const [supported, setSupported] = useState(true);
  const [generation, setGeneration] = useState(0); // goes up when a lost GPU context returns

  const sectionRef = useRef<HTMLElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const outroRef = useRef<HTMLDivElement>(null);
  const readoutRef = useRef<HTMLDivElement>(null);
  const monthRef = useRef<HTMLSpanElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const jumpsRef = useRef<HTMLElement>(null);

  const firstMonth = monthFormat.format(Date.parse(SINCE));
  const lastYear = world.counts.slice((world.weeks - MAP_WEEKS) * 7).reduce((a, b) => a + b, 0);

  useEffect(() => {
    const section = sectionRef.current!;
    const hero = heroRef.current!;
    const stage = stageRef.current!;
    const canvas = canvasRef.current!;
    const tip = tipRef.current!;
    const labels = [...labelsRef.current!.children] as HTMLElement[];
    const jumps = [...jumpsRef.current!.querySelectorAll("button")];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reposByDay = new Map<number, string[]>();
    for (const { repo, week, lane } of world.beacons) {
      const day = week * 7 + lane;
      reposByDay.set(day, [...(reposByDay.get(day) ?? []), repo.name]);
    }

    let renderer: Renderer | undefined;
    let raf = 0;
    let cancelled = false;
    let cols = 1, rows = 1, width = 1, height = 1;
    let labelSizes: [number, number][] = [];
    let introBottom = 0;
    let shownJump = -1;
    let grown = 1; // as of the last frame
    let pointer: { x: number; y: number } | null = null; // CSS pixels in the stage
    let mouse = false;
    const steer: [number, number] = [0, 0];
    let target: string | null = null; // the repository we were asked to fly to

    // How many screens the visitor has scrolled into the section, and how many
    // of them there are. First the hero melts, then the flight begins.
    const scrolled = () => -section.getBoundingClientRect().top / stage.clientHeight;
    const flightScreens = () => section.offsetHeight / stage.clientHeight - 1 - HERO_SCREENS;
    let screens = scrolled();
    const begin = performance.now();
    let last = begin;

    const placeLabels = (camera: Camera, ceiling: number) => {
      const placed: [number, number, number, number][] = [];
      const seen = world.beacons
        .map((beacon, i) => ({ i, at: project(camera, beaconTop(beacon, camera)) }))
        .sort((a, b) => {
          const wanted = (i: number) => (world.beacons[i].repo.name === target ? 0 : 1);
          return wanted(a.i) - wanted(b.i) || (a.at?.depth ?? 1e9) - (b.at?.depth ?? 1e9);
        });
      for (const { i, at } of seen) {
        const label = labels[i];
        let opacity = 0;
        if (at && at.depth > 5 && at.depth < 80 && camera.morph < 0.3 && camera.grow > 0.9) {
          const [w, h] = labelSizes[i];
          const x = ((at.x + 1) / 2) * width - w / 2;
          // Where a beam leaves the top of the screen, its label stays at the edge.
          const y = Math.max(ceiling, ((1 - at.y) / 2) * height - h);
          const free = placed.every(([px, py, pw, ph]) =>
            x > px + pw + 8 || x + w + 8 < px || y > py + ph + 2 || y + h + 2 < py);
          // Keep clear of the header, the readout and the edges.
          if (free && x > 8 && x + w < stage.clientWidth - 8 && y < height * 0.8) {
            placed.push([x, y, w, h]);
            opacity = Math.min(1, (at.depth - 5) / 3, (80 - at.depth) / 20, camera.grow * 10 - 9);
            label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
          }
        }
        setShown(label, opacity);
        label.toggleAttribute("data-target", world.beacons[i].repo.name === target);
      }
    };

    const showTip = (day: number | null) => {
      if (day === null || !pointer) {
        setShown(tip, 0);
        return;
      }
      const repos = reposByDay.get(day);
      setText(tip.children[0] as HTMLElement, contributions(world.counts[day]));
      setText(tip.children[1] as HTMLElement, dayFormat.format(world.start + day * DAY_MS));
      setText(tip.children[2] as HTMLElement, repos ? `Started ${repos.join(" and ")}` : "");
      const x = Math.min(pointer.x + 16, stage.clientWidth - tip.offsetWidth - 12);
      const y = Math.max(12, pointer.y - tip.offsetHeight - 14);
      tip.style.transform = `translate(${x}px, ${y}px)`;
      setShown(tip, 1);
    };

    let cell = 0;
    let flat = still; // seen from above: cheap to draw, so always at full detail
    let slowFrames = 0, frames = 0;
    const resize = () => {
      if (!renderer) return;
      const finest = stage.clientWidth < 700 ? 3 : 4;
      cell = Math.max(cell, finest);
      ({ cols, rows, width, height } =
        renderer.resize(stage.clientWidth, stage.clientHeight, flat ? finest : cell));
    };
    const judgeSpeed = (seconds: number) => {
      if (seconds > SLOW_FRAME) slowFrames++;
      if (++frames < FRAMES_TO_JUDGE) return;
      if (slowFrames > FRAMES_TO_JUDGE * 0.7 && cell < MAX_CELL && !flat) {
        cell++;
        resize();
      }
      slowFrames = frames = 0;
    };

    const render = (now: number) => {
      if (!renderer) return;
      const dt = Math.min(0.5, (now - last) / 1000);
      last = now;
      const time = still ? 0 : (now - begin) / 1000;
      const goal = scrolled();
      screens += (goal - screens) * (1 - Math.exp(-dt * 6));
      if (Math.abs(goal - screens) < 1e-3) screens = goal;
      const melt = still ? 0 : clamp01(screens / HERO_SCREENS);
      const scroll = still ? 1 : clamp01((screens - HERO_SCREENS) / flightScreens());
      if (heroExit.progress !== melt) {
        heroExit.progress = melt;
        hero.style.setProperty("--melt", melt.toFixed(3));
        hero.style.visibility = melt === 1 ? "hidden" : "visible";
      }

      const aim = pointer && mouse && !still
        ? [(pointer.x / width) * 2 - 1, (pointer.y / height) * 2 - 1]
        : [0, 0];
      const ease = 1 - Math.exp(-dt * 3);
      steer[0] += (aim[0] - steer[0]) * ease;
      steer[1] += (aim[1] - steer[1]) * ease;

      // The land rises while the portrait is coming down.
      const grow = still ? 1 : clamp01((melt - 0.3) / 0.7) ** 1.5;
      const aimCamera = () => cameraAt(world, { scroll, grow, steer, time, cols, rows, cellAspect: 0.5 });
      let camera = aimCamera();
      if (flat !== (camera.morph === 1)) {
        flat = !flat;
        resize();
        camera = aimCamera();
      }
      const hover = pointer && grow === 1
        ? pick(world, camera, (pointer.x / width) * 2 - 1, 1 - (pointer.y / height) * 2)
        : null;
      if (grow > 0 || grown > 0) renderer.draw({ camera, time, hover });
      grown = grow;

      placeLabels(camera, scroll < 0.04 ? introBottom : 72); // below the text or the header
      showTip(hover);
      const flying = scroll > 0.11 && scroll < 0.86;
      setShown(introRef.current!, still ? 1 : Math.min(clamp01((melt - 0.7) / 0.25), 1 - clamp01((scroll - 0.012) / 0.025)));
      setShown(outroRef.current!, still ? 1 : clamp01((scroll - 0.93) / 0.03));
      setShown(readoutRef.current!, flying ? 1 : 0);
      setShown(jumpsRef.current!, grow);
      const current = flying
        ? world.months.findLastIndex(m => m.week <= Math.max(0, camera.week))
        : scroll > 0.5 ? world.months.length : -1;
      if (flying) {
        const { start, total } = world.months[current];
        setText(monthRef.current!, monthFormat.format(start));
        setText(countRef.current!, contributions(total));
      }
      if (current !== shownJump && current >= 0) {
        // Keep the current month in view where the row is wider than the screen.
        const { offsetLeft, offsetWidth } = jumps[current];
        jumpsRef.current!.scrollLeft = offsetLeft + offsetWidth / 2 - stage.clientWidth / 2;
      }
      shownJump = current;
      jumps.forEach((jump, i) => {
        if (i === current) jump.setAttribute("aria-current", "true");
        else jump.removeAttribute("aria-current");
      });
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (screens > HERO_SCREENS) judgeSpeed((now - last) / 1000); // the portrait is drawing before that
      render(now);
    };
    const redraw = () => { if (still) render(performance.now()); };

    const resizer = new ResizeObserver(() => {
      if (!renderer) return;
      resize();
      labelSizes = labels.map(label => [label.offsetWidth, label.offsetHeight]);
      introBottom = introRef.current!.offsetTop + introRef.current!.offsetHeight;
      render(performance.now());
    });
    // Do not spend the battery on a landscape that is scrolled out of view.
    const watcher = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      last = performance.now();
      if (entry.isIntersecting && !still) raf = requestAnimationFrame(loop);
    });

    const onPointer = (event: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      const overControl = (event.target as Element).closest("a, button");
      mouse = event.pointerType === "mouse";
      pointer = overControl ? null : { x: event.clientX - rect.left, y: event.clientY - rect.top };
      redraw();
    };
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return; // a tapped day stays until the next scroll
      pointer = null;
      redraw();
    };
    const onScroll = () => { if (!mouse) pointer = null; };
    const onFly = (event: Event) => {
      const beacon = world.beacons.find(b => b.repo.name === (event as CustomEvent<string>).detail);
      if (!beacon) return;
      target = beacon.repo.name;
      flyTo(section, stage, scrollToWeek(world, beacon.week - 3));
    };
    const onLost = (event: Event) => event.preventDefault();
    const onRestored = () => setGeneration(n => n + 1);

    // Without the web font the fallback monospace font is fine.
    document.fonts.load("700 10px 'JetBrains Mono'").catch(() => undefined).then(() => {
      if (cancelled) return;
      try {
        renderer = createRenderer(canvas, world, theme);
      } catch (error) {
        console.error("Could not draw the landscape:", error);
        setSupported(false);
        return;
      }
      resizer.observe(stage);
      watcher.observe(stage);
    });

    stage.addEventListener("pointermove", onPointer);
    stage.addEventListener("pointerdown", onPointer);
    stage.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener(FLY_EVENT, onFly);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      resizer.disconnect();
      watcher.disconnect();
      renderer?.dispose();
      stage.removeEventListener("pointermove", onPointer);
      stage.removeEventListener("pointerdown", onPointer);
      stage.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener(FLY_EVENT, onFly);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [world, theme, generation]);

  const jumpTo = (scroll: number) => flyTo(sectionRef.current!, stageRef.current!, scroll);

  return (
    <section ref={sectionRef} className={styles.section} data-flat={!supported || undefined}>
      <span id="github" className={styles.anchor} />
      <div ref={heroRef} className={styles.hero}>{children}</div>
      <div ref={stageRef} className={styles.stage}>
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          role="img"
          aria-label={`A landscape of characters in which every day since ${firstMonth} rises with its number of contributions.`}
        />

        <div ref={labelsRef} className={styles.labels}>
          {world.beacons.map(({ repo }) =>
            repo.url ? (
              <a key={repo.name} href={repo.url} target="_blank" rel="noopener noreferrer">
                {repo.name}
                {repo.description && <span>{repo.description}</span>}
              </a>
            ) : (
              <div key={repo.name}>
                {repo.name}
                <span>Private {repo.team ? "team project" : "repository"}{repo.description && `: ${repo.description}`}</span>
              </div>
            ),
          )}
        </div>

        <div ref={introRef} className={styles.intro}>
          <h2>My GitHub history, as a landscape</h2>
          <p>
            {supported
              ? "Every day is a patch of ground. Days without contributions stay under water, busy ones rise into mountains. Each pink beacon is a repository."
              : "This browser can’t draw the landscape, because WebGL is switched off or missing. All the repositories are listed below."}
          </p>
          <p className={styles.hint}>Scroll to fly over it, starting in {firstMonth}.</p>
        </div>

        <div ref={outroRef} className={styles.outro}>
          <h2>From above, it’s the contribution graph</h2>
          <p>
            {contributions(lastYear)} in the last year, private work included.{" "}
            <a href={GITHUB_PROFILE} target="_blank" rel="noopener noreferrer">See my GitHub profile</a>
          </p>
        </div>

        <div ref={readoutRef} className={styles.readout} aria-hidden="true">
          <span ref={monthRef} />
          <span ref={countRef} />
        </div>

        <nav ref={jumpsRef} className={styles.jumps} aria-label="Jump to a part of the landscape">
          {world.months.map(({ label, week, total }) => (
            <button key={label + week} type="button" title={contributions(total)} onClick={() => jumpTo(scrollToWeek(world, week))}>
              {label}
            </button>
          ))}
          <button type="button" onClick={() => jumpTo(1)}>From above</button>
          <a href="#repositories">Repositories</a>
        </nav>

        <div ref={tipRef} className={styles.tip} aria-hidden="true">
          <strong /> <span /> <span />
        </div>
      </div>
    </section>
  );
}

function flyTo(section: HTMLElement, stage: HTMLElement, scroll: number) {
  const heroLength = stage.clientHeight * HERO_SCREENS;
  const top = section.getBoundingClientRect().top + window.scrollY + heroLength;
  window.scrollTo({
    top: top + scroll * (section.offsetHeight - stage.clientHeight - heroLength),
    behavior: "smooth",
  });
}
