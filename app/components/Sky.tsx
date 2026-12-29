"use client";

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { LINKEDIN_PROFILE, degree, posts, roles, type Post, type Role } from "../data/linkedin";
import type { SkyFrame } from "../lib/asciiRenderer";
import { isPortrait, smooth, type Camera } from "../lib/landscape";
import { boxIn, clamp01, isClear, setShown, type Box } from "../lib/shown";
import { YEARS, buildSky, hangDial, monthsOf, onScreen, pickTrail, type Dial, type SkyPose } from "../lib/sky";
import { createSpring } from "../lib/spring";
import { useStops } from "../lib/useStops";
import Dock, { panelProps } from "./Dock";
import styles from "./Sky.module.css";

const STOPS = [
  { id: "linkedin", label: "Overview" },
  ...[...roles, degree].map(({ slug, short }) => ({ id: `linkedin-${slug}`, label: short })),
  { id: "linkedin-posts", label: "Posts" },
];
const IDS = STOPS.map(({ id }) => id);
const DEGREE = roles.length + 1;
const POSTS = STOPS.length - 1;

const monthFormat = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
const longMonth = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const NUMBERS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

const reactions = (count: number) => `${count} reactions`;
const jobs = roles.filter(role => !role.facts.includes("Volunteer"));
const firstMonth = longMonth.format(Date.parse(roles.map(role => role.from).sort()[0]));

function duration(role: Role, today: number) {
  const months = monthsOf(role, today);
  const part = (count: number, unit: string) => count ? [`${count} ${unit}${count === 1 ? "" : "s"}`] : [];
  return [...part(Math.floor(months / 12), "year"), ...part(months % 12, "month")].join(" ");
}

const period = ({ from, to }: Role) =>
  `${monthFormat.format(Date.parse(from))} – ${to ? monthFormat.format(Date.parse(to)) : "today"}`;

/** The three lines of the note next to the pointer. */
export type Hint = [string, string, string];

export interface SkyHandle {
  fade: (opacity: number) => void;
  /** The size of the canvas may have changed. */
  measure: (width: number, height: number) => void;
  /** What to draw, with everything moved on by `dt` seconds, or finished without. */
  frame: (now: { camera: Camera; lift: number; dt?: number; pointer: { x: number; y: number } | null }) => SkyFrame;
  /** About what is under the pointer. */
  hint: () => Hint | null;
  /** Open the trail under the pointer. */
  click: () => void;
  turn: (by: number) => void;
}

function PostList({ list }: { list: Post[] }) {
  return (
    <ul className={styles.posts}>
      {list.map(({ urn, title, reactions: count }) => (
        <li key={urn}>
          <a href={`https://www.linkedin.com/feed/update/urn:li:${urn}/`} target="_blank" rel="noopener noreferrer">
            {title}
          </a>{" "}
          <span>{reactions(count)}</span>
        </li>
      ))}
    </ul>
  );
}

interface SkyProps {
  ref: React.Ref<SkyHandle>;
  anchorRef: React.RefObject<HTMLElement | null>;
  /** The day the contributions end on, in milliseconds. */
  today: number;
  /** Something else is open, for when nothing is drawn by itself. */
  onChange: () => void;
}

/** The career, over the landscape: roles are trails of stars, and posts are stars. */
export default function Sky({ ref, anchorRef, today, onChange }: SkyProps) {
  const sky = useMemo(() => buildSky(roles, posts, today), [today]);
  const [stop, setStop] = useState(0);
  const go = useStops(IDS, stop, anchorRef, setStop);

  const rootRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const trailsRef = useRef<HTMLDivElement>(null);
  const starsRef = useRef<HTMLDivElement>(null);
  const yearsRef = useRef<HTMLDivElement>(null);
  const nowRef = useRef({ stop, go }); // the same for the drawing loop
  const pointedRef = useRef<{ trail?: number; star?: number }>({}); // at a label or a star
  const changedRef = useRef(onChange);

  useEffect(() => {
    nowRef.current = { stop, go };
    changedRef.current = onChange;
  });
  useEffect(() => changedRef.current(), [stop]);

  const point = useCallback((at: { trail?: number; star?: number }) => {
    pointedRef.current = at;
    changedRef.current();
  }, []);

  useImperativeHandle(ref, () => {
    const spring = createSpring(3.4);
    const trailGlow = roles.map(() => 1), starGlow = sky.stars.map(() => 1);
    const places = roles.map(() => 0); // which place along its trail each label has
    let width = 1, height = 1;
    let slot: Box = [0, 0, 1, 1];
    let sizes: [number, number][] = [];
    let yearSizes: [number, number][] = [];
    let under: number | null = null; // the trail under the pointer
    let up = false;

    const goalPose = (camera: Camera): SkyPose => {
      const { stop } = nowRef.current;
      const [x, y, w, h] = slot;
      const trail = sky.trails[stop - 1];
      // Inner trails come closer, and the open one turns to the top.
      const zoom = trail ? Math.min(1.7, Math.max(1, 0.62 / trail.radius)) : 1;
      // On upright screens it may sink into the mountains a little, to be larger.
      const size = Math.min(w, isPortrait(camera.tan[0] / camera.tan[1]) ? h * 1.25 : h);
      return [
        ((x + w / 2) / width) * 2 - 1,
        1 - ((y + size / 2) / height) * 2,
        (size / height) * camera.tan[1] * zoom,
        trail ? -(trail.start + trail.length / 2) : 0,
      ];
    };

    const glow = (dt?: number) => {
      const { stop } = nowRef.current;
      const { trail = under, star } = pointedRef.current;
      const slug = stop === DEGREE ? degree.slug : roles[stop - 1]?.slug;
      const ease = dt === undefined ? 1 : 1 - Math.exp(-dt * 9);
      trailGlow.forEach((value, i) => {
        const goal = i === stop - 1 || i === trail ? 2 : stop === 0 ? 1 : 0.4;
        trailGlow[i] = value + (goal - value) * ease;
      });
      starGlow.forEach((value, i) => {
        const own = i === posts.length ? stop === DEGREE : stop === POSTS || (slug && posts[i].about === slug);
        const goal = own || i === star ? 2 : stop === 0 || i === posts.length ? 1 : 0.4;
        starGlow[i] = value + (goal - value) * ease;
      });
    };

    const place = (camera: Camera, dial: Dial) => {
      const root = rootRef.current!;
      const frame = root.getBoundingClientRect();
      const solids = [...root.querySelectorAll("[data-active] [data-solid], [data-dock]")].map(solid => boxIn(frame, solid));
      const placed: Box[] = [];
      const crowded = Math.min(slot[2], slot[3]) < 320; // only the open trail has a label then
      // `ahead` moves it off the point: with the time (1), against it (-1) or not (0).
      const spot = (radius: number, angle: number, [w, h]: [number, number], ahead = 0, ceiling = 70): Box | null => {
        const at = up ? onScreen(camera, dial, radius, angle) : null;
        if (!at) return null;
        const x = ((at.x + 1) / 2) * width - w / 2 + ahead * Math.cos(angle + dial.spin) * (w / 2 + 12);
        const y = ((1 - at.y) / 2) * height - h / 2 + ahead * Math.sin(angle + dial.spin) * (h / 2 + 12);
        const box: Box = [x, y, w, h];
        const inside = x > 8 && x + w < frame.width - 8 && y > ceiling && y + h < Math.max(slot[1] + slot[3], height * 0.8);
        return inside && solids.every(solid => isClear(box, solid)) ? box : null;
      };
      const show = (element: HTMLElement, box: Box | null) => {
        if (box) element.style.transform = `translate(${box[0].toFixed(1)}px, ${box[1].toFixed(1)}px)`;
        setShown(element, box ? 1 : 0);
      };
      const free = (box: Box | null) => box && placed.every(other => isClear(box, other)) ? box : null;

      const labels = [...trailsRef.current!.children] as HTMLElement[];
      // Before the trail or after it, and only on it where there is no other place.
      const along = [[1, 1], [0, -1], [0.5, 0], [0.8, 0], [0.2, 0]];
      sky.trails.forEach(({ radius, start, length }, i) => {
        // Stay in the same place for as long as it is free.
        let box: Box | null = null;
        const wanted = !crowded || i === nowRef.current.stop - 1;
        for (let n = 0; wanted && n < along.length && !box; n++) {
          const at = (places[i] + n) % along.length;
          box = free(spot(radius, start + length * along[at][0], sizes[i], along[at][1]));
          if (box) places[i] = at;
        }
        if (box) placed.push(box);
        show(labels[i], box);
      });
      const years = [...yearsRef.current!.children] as HTMLElement[];
      sky.years.forEach(({ angle }, i) => {
        const boxes = YEARS.map(radius => free(spot(radius, angle, yearSizes[i])));
        show(years[i], boxes.find(box => box) ?? null);
      });
      const stars = [...starsRef.current!.children] as HTMLElement[];
      stars.forEach((star, i) => show(star, spot(sky.stars[i].radius, sky.stars[i].angle, [30, 30], 0, 0)));
    };

    return {
      fade: opacity => {
        setShown(rootRef.current!, opacity);
        rootRef.current!.inert = opacity < 0.5;
      },
      measure(w, h) {
        [width, height] = [w, h];
        slot = boxIn(rootRef.current!.getBoundingClientRect(), slotRef.current!);
        const sizesOf = (parent: HTMLElement) =>
          [...parent.children].map((child): [number, number] =>
            [(child as HTMLElement).offsetWidth, (child as HTMLElement).offsetHeight]);
        sizes = sizesOf(trailsRef.current!);
        yearSizes = sizesOf(yearsRef.current!);
      },
      frame({ camera, lift, dt, pointer }) {
        up = lift > 0.8;
        const pose = spring.step(goalPose(camera), up ? dt : undefined) as SkyPose;
        const dial = hangDial(pose, camera.tan[0] / camera.tan[1]);
        under = up && pointer
          ? pickTrail(sky, camera, dial, (pointer.x / width) * 2 - 1, 1 - (pointer.y / height) * 2)
          : null;
        glow(dt);
        place(camera, dial);
        return {
          dial,
          // First the stars come out, and then they start to leave trails.
          starlight: clamp01(lift / 0.4),
          exposure: smooth(0.4, 1, lift),
          trails: sky.trails.map((trail, i) => ({ ...trail, glow: trailGlow[i] })),
          stars: sky.stars.map((star, i) => ({ ...star, glow: starGlow[i] })),
          years: sky.years,
        };
      },
      hint() {
        const { star } = pointedRef.current;
        if (up && star !== undefined) {
          const { title, date, reactions: count } = posts[star];
          return [title, dayFormat.format(Date.parse(date)), reactions(count)];
        }
        if (under === null) return null;
        return [roles[under].title, roles[under].org, duration(roles[under], today)];
      },
      click() {
        if (under !== null) nowRef.current.go(under + 1);
      },
      turn: by => nowRef.current.go(nowRef.current.stop + by),
    };
  }, [sky, today]);

  const panel = (index: number) => ({
    ...panelProps(STOPS[index]),
    className: styles.panel,
    "data-active": index === stop || undefined,
  });

  return (
    <div ref={rootRef} className={styles.sky}>
      <div className={styles.shade} />
      <div ref={slotRef} className={styles.slot} />

      {/* The same as the tabs and the lists of posts, for the mouse. */}
      <div aria-hidden="true">
        <div ref={yearsRef} className={styles.years}>
          {sky.years.map(({ year }) => <span key={year}>{year}</span>)}
        </div>
        <div ref={starsRef} className={styles.stars}>
          {posts.map(({ urn }, i) => (
            <a
              key={urn}
              href={`https://www.linkedin.com/feed/update/urn:li:${urn}/`}
              target="_blank"
              rel="noopener noreferrer"
              tabIndex={-1}
              onPointerEnter={() => point({ star: i })}
              onPointerLeave={() => point({})}
            />
          ))}
        </div>
        <div ref={trailsRef} className={styles.trails} data-quiet={stop > 0 || undefined}>
          {roles.map(({ slug, short }, i) => (
            <button
              key={slug}
              type="button"
              tabIndex={-1}
              data-open={stop === i + 1 || undefined}
              onClick={() => go(i + 1)}
              onPointerEnter={() => point({ trail: i })}
              onPointerLeave={() => point({})}
            >
              {short}
            </button>
          ))}
        </div>
      </div>

      <div {...panel(0)}>
        <div data-solid>
          <h2>{NUMBERS[jobs.length] ?? jobs.length} roles since {firstMonth}</h2>
          <p>
            I’ve trained models on satellite images, <span>co-founded</span> a school and taught data
            science for more than two years. Now I’m building AI agents at Silicon. Five
            hackathon wins and a top 3 place in India at AWS DeepRacer came along the way.
          </p>
          <p className={styles.key}>The longer a trail, the longer the role. The stars around them are my posts.</p>
          <p className={styles.actions}>
            <button type="button" onClick={() => go(1)}>Start with {roles[0].short}</button>
            <a href={LINKEDIN_PROFILE} target="_blank" rel="noopener noreferrer">See my LinkedIn profile</a>
          </p>
        </div>
      </div>

      {roles.map((role, i) => {
        const own = posts.filter(post => post.about === role.slug).reverse();
        return (
          <div key={role.slug} {...panel(i + 1)}>
            <div data-solid>
              <h3>{role.title}</h3>
              <p className={styles.org}>{role.org}</p>
              <p className={styles.facts}>
                {[period(role), duration(role, today), ...role.facts].map(fact => <span key={fact}>{fact}</span>)}
              </p>
              {role.text && <p>{role.text}</p>}
              {role.quote && (
                <blockquote>
                  <p>“{role.quote.text}”</p>
                  <footer>{role.quote.from}</footer>
                </blockquote>
              )}
              {own.length > 0 && <PostList list={own} />}
            </div>
          </div>
        );
      })}

      <div {...panel(DEGREE)}>
        <div data-solid>
          <h3>{degree.title}</h3>
          <p className={styles.org}>{degree.org}</p>
          <p className={styles.facts}>{degree.facts.map(fact => <span key={fact}>{fact}</span>)}</p>
          <p>{degree.text}</p>
          <PostList list={posts.filter(post => post.about === degree.slug).reverse()} />
        </div>
      </div>

      <div {...panel(POSTS)}>
        <div data-solid>
          <h3>What I write about</h3>
          <PostList list={[...posts].reverse()} />
          <p className={styles.actions}>
            <a href={LINKEDIN_PROFILE} target="_blank" rel="noopener noreferrer">See my LinkedIn profile</a>
          </p>
        </div>
      </div>

      <Dock label="Career" stops={STOPS} stop={stop} go={go} />
    </div>
  );
}
