"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createRenderer, type Frame, type Renderer } from "../lib/asciiRenderer";
import { DAY_MS, GITHUB_PROFILE, SINCE } from "../lib/github";
import {
  MAP_WEEKS, beaconFoot, beaconPose, beaconTop, buildWorld, cameraAt, createFlight, overviewPose, pick, project, smooth,
  type Beacon, type Camera, type Pose,
} from "../lib/landscape";
import { heroExit } from "../lib/heroExit";
import type { DatedProject } from "../lib/projects";
import { boxIn, clamp01, isClear, setShown, type Box } from "../lib/shown";
import { useStops, useSwipe } from "../lib/useStops";
import { useTheme } from "../lib/useTheme";
import Dock, { panelProps } from "./Dock";
import ProjectPanel, { type Room } from "./ProjectPanel";
import Sky, { type Hint, type SkyHandle } from "./Sky";
import styles from "./Landscape.module.css";

/** Screens of scrolling in which the hero gives way. Also in the CSS file. */
const HERO_SCREENS = 1;
/** How long the camera flies before a picture comes up. */
const FLIGHT_MS = 750;

// Characters grow, so that there are fewer to trace, while frames are slow.
const SLOW_FRAME = 0.034; // seconds
const HIDDEN_FRAME = 0.9; // browsers draw one a second in windows that nobody can see
const FRAMES_TO_JUDGE = 24;
const MAX_CELL = 7; // CSS pixels

const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

const contributions = (count: number) =>
  `${count ? count.toLocaleString("en-US") : "No"} ${count === 1 ? "contribution" : "contributions"}`;

function setText(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

const ROOMS: [Room, string][] = [
  ["all", "(min-width: 1280px) and (min-height: 780px)"],
  ["one", "(max-aspect-ratio: 1/1) and (max-height: 739px)"],
];

function subscribeToRoom(onChange: () => void) {
  const queries = ROOMS.map(([, query]) => window.matchMedia(query));
  queries.forEach(query => query.addEventListener("change", onChange));
  return () => queries.forEach(query => query.removeEventListener("change", onChange));
}

const currentRoom = (): Room => ROOMS.find(([, query]) => window.matchMedia(query).matches)?.[0] ?? "part";

interface LandscapeProps {
  /** The day `counts` starts on, and the contributions on every day since. */
  start: string;
  counts: number[];
  projects: DatedProject[];
  /** The opening screen, which melts into the landscape. */
  children: React.ReactNode;
}

/**
 * One screen with all projects in it. The camera flies to the beacon of the
 * one that is open, and its light carries the picture. A screen further down,
 * the camera looks up into the sky, which `Sky` takes care of.
 */
export default function Landscape({ start, counts, projects, children }: LandscapeProps) {
  const world = useMemo(() => buildWorld(start, counts, projects), [start, counts, projects]);
  const stops = useMemo(() => [
    { id: "github", label: "Overview" },
    ...projects.map(({ slug, name, short }) => ({ id: slug, label: short ?? name })),
    { id: "contributions", label: "Activity" },
  ], [projects]);
  const ids = useMemo(() => stops.map(({ id }) => id), [stops]);
  const last = stops.length - 1;

  const theme = useTheme();
  const room = useSyncExternalStore<Room>(subscribeToRoom, currentRoom, () => "all");
  const [supported, setSupported] = useState(true);
  const [generation, setGeneration] = useState(0); // goes up when a lost GPU context returns
  const [{ stop, arrival }, setView] = useState({ stop: 0, arrival: 0 });
  const [wanted, setWanted] = useState<ReadonlySet<number>>(new Set()); // stops whose pictures to load

  const sectionRef = useRef<HTMLElement>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const skyAnchorRef = useRef<HTMLSpanElement>(null);
  const skyRef = useRef<SkyHandle>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const uiRef = useRef<HTMLDivElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef({ stop, arrival }); // the same for the drawing loop
  const redrawRef = useRef<() => void>(undefined);

  const firstMonth = monthFormat.format(Date.parse(SINCE));
  const lastYear = world.counts.slice((world.weeks - MAP_WEEKS) * 7).reduce((a, b) => a + b, 0);

  const want = useCallback((index: number) =>
    setWanted(before => before.has(index) ? before : new Set(before).add(index)), []);

  const open = useCallback((index: number, instantly: boolean) => {
    want(index);
    const arrival = performance.now() + (instantly ? 0 : FLIGHT_MS);
    setView(view => view.stop === index ? view : { stop: index, arrival });
  }, [want]);
  const go = useStops(ids, stop, anchorRef, open);
  const swipe = useSwipe(by => {
    if (window.scrollY > skyAnchorRef.current!.offsetTop - window.innerHeight / 2) skyRef.current!.turn(by);
    else go(stop + by);
  });

  useEffect(() => {
    viewRef.current = { stop, arrival };
    redrawRef.current?.();
  }, [stop, arrival]);

  useEffect(() => {
    const section = sectionRef.current!;
    const hero = heroRef.current!;
    const stage = stageRef.current!;
    const canvas = canvasRef.current!;
    const ui = uiRef.current!;
    const tip = tipRef.current!;
    const sky = skyRef.current!;
    const labels = [...labelsRef.current!.children] as HTMLElement[];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const beaconOf = new Map(world.beacons.map(beacon => [beacon.index + 1, beacon])); // by stop
    const startedOn = new Map<number, string[]>();
    for (const { name, week, lane } of world.beacons) {
      const day = week * 7 + lane;
      startedOn.set(day, [...(startedOn.get(day) ?? []), name]);
    }

    let renderer: Renderer | undefined;
    let raf = 0;
    let cancelled = false;
    let cols = 1, rows = 1, width = 1, height = 1;
    let foot: [number, number] = [0, 0]; // where on screen the open beacon stands
    let labelSizes: [number, number][] = [];
    let introLine = 0; // where the intro ends, like `foot`
    let dockTop = 0;
    let grown = 1; // as of the last frame
    let pointer: { x: number; y: number } | null = null; // CSS pixels in the stage
    let mouse = false;
    let overLand = false; // and not over the text, a picture or a button
    const steer: [number, number] = [0, 0];
    const flight = createFlight();
    const light: { beacon?: Beacon; left: number; right: number; top: number; power: number } =
      { left: 0, right: 0, top: 0, power: 0 };

    // How many screens the visitor has scrolled into the section.
    const scrolled = () => -section.getBoundingClientRect().top / stage.clientHeight;
    let screens = scrolled();
    const begin = performance.now();
    let lastFrame = begin;

    const goalPose = (time: number): Pose => {
      const aspect = cols / 2 / rows;
      const beacon = beaconOf.get(viewRef.current.stop);
      if (beacon) return beaconPose(beacon, aspect, foot);
      const pose = overviewPose(world, aspect, time, introLine);
      if (viewRef.current.stop === last) pose[5] = 1;
      return pose;
    };

    /** The open beacon lights up its picture as soon as the camera is there. */
    const coneTo = (camera: Camera, now: number, dt: number, tilt: number): Frame["cone"] => {
      const beacon = beaconOf.get(viewRef.current.stop);
      const picture = tilt < 0.1 && (still || now > viewRef.current.arrival - 150) && beacon
        ? ui.querySelector("[data-active] [data-shown] > :first-child")
        : null;
      if (picture && (light.beacon === beacon || light.power < 0.02)) {
        const box = picture.getBoundingClientRect(), frame = stage.getBoundingClientRect();
        light.beacon = beacon;
        light.left = box.left - frame.left;
        light.right = box.right - frame.left;
        light.top = box.bottom - frame.top;
        light.power += (1 - light.power) * (still ? 1 : 1 - Math.exp(-dt * 5));
      } else {
        light.power *= still ? 0 : Math.exp(-dt * 14);
      }
      if (!light.beacon || light.power < 0.02) return null;
      const at = project(camera, beaconFoot(light.beacon, camera.scale));
      if (!at) return null;
      const toCols = cols / width;
      return {
        foot: [((at.x + 1) / 2) * cols, ((at.y + 1) / 2) * rows],
        left: light.left * toCols,
        right: light.right * toCols,
        top: rows - light.top * (rows / height),
        power: light.power,
      };
    };

    const placeLabels = (camera: Camera, overview: boolean, tilt: number) => {
      const frame = stage.getBoundingClientRect();
      const solids = [...ui.querySelectorAll("[data-active] [data-solid], [data-active] [data-shown] > :first-child")]
        .map(solid => boxIn(frame, solid));
      const placed: Box[] = [];
      const crowded = !overview && stage.clientWidth < stage.clientHeight;
      const seen = world.beacons
        .map((beacon, i) => ({ i, at: project(camera, beaconTop(beacon, camera)) }))
        .sort((a, b) => (a.at?.depth ?? 1e9) - (b.at?.depth ?? 1e9));
      for (const { i, at } of seen) {
        const label = labels[i];
        let opacity = 0;
        const own = world.beacons[i].index + 1 === viewRef.current.stop;
        if (tilt < 0.3 && at && !own && !crowded && at.depth > 5 && at.depth < 80 && camera.morph < 0.3 && camera.grow > 0.9) {
          const [w, h] = labelSizes[i];
          const x = ((at.x + 1) / 2) * width - w / 2;
          // Where a beam leaves the top of the screen, its label stays at the edge.
          let y = Math.max(72, ((1 - at.y) / 2) * height - h);
          const clear = (other: Box) => isClear([x, y, w, h], other);
          // Labels move down to stay clear of the intro, but not of a picture.
          if (overview) solids.forEach(solid => { if (!clear(solid)) y = solid[1] + solid[3] + 4; });
          if (solids.every(clear) && placed.every(clear) && x > 8 && x + w < stage.clientWidth - 8 && y + h < dockTop - 8) {
            placed.push([x, y, w, h]);
            opacity = Math.min(1, (at.depth - 5) / 3, (80 - at.depth) / 20, camera.grow * 10 - 9);
            label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
          }
        }
        setShown(label, opacity);
      }
    };

    const aboutDay = (day: number): Hint => {
      const started = startedOn.get(day);
      return [
        contributions(world.counts[day]),
        dayFormat.format(world.start + day * DAY_MS),
        started ? `Started ${started.join(" and ")}` : "",
      ];
    };

    const showTip = (hint: Hint | null) => {
      if (!hint || !pointer) {
        setShown(tip, 0);
        return;
      }
      hint.forEach((text, i) => setText(tip.children[i] as HTMLElement, text));
      const x = Math.min(pointer.x + 16, stage.clientWidth - tip.offsetWidth - 12);
      const y = Math.max(12, pointer.y - tip.offsetHeight - 14);
      tip.style.transform = `translate(${x}px, ${y}px)`;
      setShown(tip, 1);
    };

    let cell = 0;
    let flat = false; // seen from above: cheap to draw, so always at full detail
    let slowFrames = 0, frames = 0;
    const resize = () => {
      if (!renderer) return;
      const finest = stage.clientWidth < 700 ? 3 : 4;
      cell = Math.max(cell, finest);
      ({ cols, rows, width, height } =
        renderer.resize(stage.clientWidth, stage.clientHeight, flat ? finest : cell));
    };
    const judgeSpeed = (seconds: number) => {
      if (seconds > HIDDEN_FRAME) return;
      if (seconds > SLOW_FRAME) slowFrames++;
      if (++frames < FRAMES_TO_JUDGE) return;
      if (slowFrames > FRAMES_TO_JUDGE * 0.7 && cell < MAX_CELL && !flat) {
        cell++;
        resize();
      }
      slowFrames = frames = 0;
    };

    const measure = () => {
      labelSizes = labels.map(label => [label.offsetWidth, label.offsetHeight]);
      const frame = stage.getBoundingClientRect();
      const intro = introRef.current!;
      introLine = 1 - ((intro.offsetTop + intro.offsetHeight) / height) * 2;
      const slot = ui.querySelector("[data-slot]")!.getBoundingClientRect();
      dockTop = ui.querySelector("[data-dock]")!.getBoundingClientRect().top - frame.top;
      const x = slot.left - frame.left + slot.width / 2;
      const y = dockTop - (dockTop - (slot.bottom - frame.top)) * 0.16;
      foot = [(x / width) * 2 - 1, 1 - (y / height) * 2];
      sky.measure(width, height);
    };

    const render = (now: number) => {
      const dt = Math.min(0.5, (now - lastFrame) / 1000);
      lastFrame = now;
      const time = still ? 0 : (now - begin) / 1000;
      const goal = scrolled();
      screens += (goal - screens) * (1 - Math.exp(-dt * 6));
      if (still || Math.abs(goal - screens) < 1e-3) screens = goal;
      const melt = still ? 0 : clamp01(screens / HERO_SCREENS);
      if (heroExit.progress !== melt) {
        heroExit.progress = melt;
        hero.style.setProperty("--melt", melt.toFixed(3));
        hero.style.visibility = melt === 1 ? "hidden" : "visible";
      }
      // The land rises while the portrait is coming down.
      const grow = still ? 1 : clamp01((melt - 0.3) / 0.7) ** 1.5;
      // One screen later it sinks, and the sky comes down.
      const lift = still ? Number(screens > HERO_SCREENS + 0.5) : clamp01(screens - HERO_SCREENS);
      const tilt = smooth(0, 1, lift);
      setShown(ui, (still ? 1 : clamp01((melt - 0.72) / 0.25)) * (1 - clamp01(lift / 0.25)));
      stage.style.setProperty("--lift", lift.toFixed(2));
      sky.fade(clamp01((lift - 0.72) / 0.25));
      if (!renderer) return;

      const aim = pointer && mouse && !still
        ? [(pointer.x / width) * 2 - 1, (pointer.y / height) * 2 - 1]
        : [0, 0];
      const ease = 1 - Math.exp(-dt * 3);
      steer[0] += (aim[0] - steer[0]) * ease;
      steer[1] += (aim[1] - steer[1]) * ease;
      ui.style.setProperty("--tilt-x", steer[0].toFixed(3));
      ui.style.setProperty("--tilt-y", steer[1].toFixed(3));

      // Nobody sees the way there while the land is still under water.
      const goalNow = lift > 0.15 ? overviewPose(world, cols / 2 / rows, time, introLine) : goalPose(time);
      const pose = flight.step(goalNow, still || grow === 0 ? undefined : dt);
      const aimCamera = () => cameraAt(world, { pose, tilt, grow, steer, cols, rows, cellAspect: 0.5 });
      let camera = aimCamera();
      if (flat !== (camera.morph === 1)) {
        flat = !flat;
        resize();
        camera = aimCamera();
      }
      const hover = pointer && overLand && grow === 1 && lift < 0.1
        ? pick(world, camera, (pointer.x / width) * 2 - 1, 1 - (pointer.y / height) * 2)
        : null;
      const aloft = lift > 0 ? sky.frame({ camera, lift, dt: still ? undefined : dt, pointer: overLand ? pointer : null }) : null;
      if (grow > 0 || grown > 0) renderer.draw({ camera, sky: aloft, time, hover, cone: coneTo(camera, now, dt, tilt) });
      grown = grow;
      placeLabels(camera, viewRef.current.stop === 0, tilt);
      const hint = aloft && sky.hint();
      canvas.style.cursor = hint ? "pointer" : "";
      showTip(hover === null ? hint : aboutDay(hover));
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (screens >= HERO_SCREENS) judgeSpeed((now - lastFrame) / 1000); // the portrait is drawing before that
      render(now);
    };
    const redraw = () => { if (still) render(performance.now()); };
    redrawRef.current = redraw;

    const resizer = new ResizeObserver(() => {
      resize();
      measure();
      render(performance.now());
    });
    // Do not spend the battery on a landscape that is scrolled out of view.
    const watcher = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      lastFrame = performance.now();
      if (entry.isIntersecting && !still) raf = requestAnimationFrame(loop);
    });

    const onPointer = (event: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      mouse = event.pointerType === "mouse";
      overLand = event.target === canvas;
      pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      redraw();
    };
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return; // a tapped day stays until the next scroll
      pointer = null;
      redraw();
    };
    const onScroll = () => {
      if (!mouse) pointer = null;
      redraw();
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
      }
      resizer.observe(stage);
      watcher.observe(stage);
    });

    stage.addEventListener("pointermove", onPointer);
    stage.addEventListener("pointerdown", onPointer);
    stage.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", onScroll, { passive: true });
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
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [world, last, theme, generation]);

  const panel = (index: number) => ({
    ...panelProps(stops[index]),
    "data-active": index === stop || undefined,
  });

  return (
    <section ref={sectionRef} className={styles.section} data-flat={!supported || undefined}>
      <span ref={anchorRef} id="github" className={styles.anchor} />
      <span ref={skyAnchorRef} id="linkedin" className={styles.anchor} data-sky />
      <div ref={heroRef} className={styles.hero}>{children}</div>
      <div
        ref={stageRef}
        className={styles.stage}
        data-open={(stop > 0 && stop < last) || undefined}
        {...swipe}
      >
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          onClick={() => skyRef.current!.click()}
          role="img"
          aria-label={`A landscape of characters in which every day since ${firstMonth} rises with its number of contributions. Above it, every role is a trail of stars as long as it lasted.`}
        />
        <div className={styles.shade} />

        <div ref={uiRef} className={styles.ui}>
          {/* The same as the tabs below, for the mouse. */}
          <div ref={labelsRef} className={styles.labels} aria-hidden="true">
            {world.beacons.map(({ index, name }) => (
              <button key={index} type="button" tabIndex={-1} onClick={() => go(index + 1)} onPointerEnter={() => want(index + 1)}>
                {name}
              </button>
            ))}
          </div>

          <div ref={introRef} className={styles.intro} {...panel(0)}>
            <h2 data-solid>{projects.length} projects since {firstMonth}</h2>
            <p data-solid>
              A calorie tracker that reads photos, a video editor you talk to, Sanskrit
              books turned into data, and an app for a seven-month journey across India.
            </p>
            <button type="button" data-solid onClick={() => go(1)}>Start with {projects[0].name}</button>
          </div>

          {projects.map((entry, i) => (
            <ProjectPanel
              key={entry.slug}
              project={entry}
              id={panel(i + 1).id}
              labelledBy={panel(i + 1)["aria-labelledby"]}
              active={stop === i + 1}
              loaded={wanted.has(i + 1) || Math.abs(stop - i - 1) === 1}
              room={room}
              arrival={stop === i + 1 ? arrival : 0}
            />
          ))}

          <div className={styles.outro} {...panel(last)}>
            <h2>{contributions(lastYear)} in the last year</h2>
            <p>
              <a href={GITHUB_PROFILE} target="_blank" rel="noopener noreferrer">See my GitHub profile</a>
            </p>
          </div>

          <Dock label="Projects" stops={stops} stop={stop} go={go} want={want} />
        </div>

        <Sky
          ref={skyRef}
          anchorRef={skyAnchorRef}
          today={world.start + world.counts.length * DAY_MS}
          onChange={() => redrawRef.current?.()}
        />

        <div ref={tipRef} className={styles.tip} aria-hidden="true">
          <strong /> <span /> <span />
        </div>
      </div>
    </section>
  );
}
