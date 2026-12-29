// The GitHub history as land. Every day is a cell on a strip that is seven
// lanes wide (Sunday on the left) and one row per week long. Busy days rise as
// mountains, quiet ones stay under water. Everything here is plain math, shared
// by the renderer, the labels and the pointer.
import { DAY_MS, SINCE } from "./github";
import type { Milestone } from "./projects";

export type Vec3 = [number, number, number];

/** World units per day and per week while flying; seen from above both are 1. */
const FLIGHT_SCALE = [3.1, 2.1] as const;
/** Height map texels per day. */
const TEXELS = 6;
/** Weeks shown from above, like the graph on a GitHub profile. */
export const MAP_WEEKS = 53;

// The parts of the scroll, as fractions of it.
const OPENING_END = 0.03;
const FLIGHT_START = 0.13; // in between, the camera backs out to the open sea
const FLIGHT_END = 0.84;
const MAP_START = 0.94;

export interface Beacon {
  milestone: Milestone;
  week: number;
  lane: number;
  height: number;
}

/** A word lying flat on the water. */
export interface Sign {
  text: string;
  lane: number;
  week: number;
  lanes: number;
}

export interface World {
  start: number;
  /** Days in the first week that are from before SINCE, and stay blank. */
  blank: number;
  weeks: number;
  counts: number[];
  maxCount: number;
  heights: { data: Float32Array; width: number; height: number; max: number };
  /** Camera height and scroll budget for each week. */
  altitude: Float32Array;
  budget: Float32Array;
  beacons: Beacon[];
  /** `start` is the first day, `label` a short name for it. */
  months: { start: number; label: string; week: number; total: number }[];
  signs: Sign[];
}

export interface Camera {
  position: Vec3;
  forward: Vec3;
  right: Vec3;
  up: Vec3;
  /** Half of the view's width and height, one unit in front of the camera. */
  tan: [number, number];
  scale: [number, number];
  /** 0 is the landscape, 1 the flat graph. */
  morph: number;
  /** 0 to 1: how far the land has risen out of the water. */
  grow: number;
  /** The week in view, for the readout. */
  week: number;
}

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (from: number, to: number, x: number) => {
  const t = clamp((x - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t),
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
const normalize = (a: Vec3): Vec3 => {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length, a[2] / length];
};

function noise(x: number, y: number) {
  const hash = (ix: number, iy: number) => {
    const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = smooth(0, 1, x - ix), fy = smooth(0, 1, y - iy);
  return mix(
    mix(hash(ix, iy), hash(ix + 1, iy), fx),
    mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx),
    fy,
  );
}

const monthName = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

const peak = (count: number) => (count ? 0.5 + 0.5 * Math.sqrt(count) : 0);

/** Every day becomes a cone, and neighbouring cones melt into ridges. */
function buildHeights(counts: number[], weeks: number) {
  const width = 9 * TEXELS; // one empty lane on each side
  const height = (weeks + 2) * TEXELS;
  const data = new Float32Array(width * height);
  let max = 0;
  for (let y = 0; y < height; y++) {
    const w = (y + 0.5) / TEXELS - 1;
    for (let x = 0; x < width; x++) {
      const l = (x + 0.5) / TEXELS - 1;
      let sum = 0;
      for (let week = Math.floor(w) - 1; week <= Math.floor(w) + 1; week++) {
        for (let lane = Math.floor(l) - 1; lane <= Math.floor(l) + 1; lane++) {
          const count = lane < 0 || lane > 6 || week < 0 ? 0 : counts[week * 7 + lane];
          if (!count) continue;
          const reach = Math.max(0, 1 - Math.hypot(w - week - 0.5, l - lane - 0.5) / 1.35);
          sum += (peak(count) * reach ** 1.25) ** 3;
        }
      }
      if (!sum) continue;
      const crag = 0.72 + 0.4 * noise(l * 4, w * 4) + 0.2 * noise(l * 9, w * 9);
      const value = Math.cbrt(sum) * crag;
      data[y * width + x] = value;
      max = Math.max(max, value);
    }
  }
  return { data, width, height, max };
}

function blur(values: Float32Array, radius: number) {
  return values.map((_, i) => {
    let sum = 0, weight = 0;
    for (let d = -radius * 2; d <= radius * 2; d++) {
      const w = Math.exp(-((d / radius) ** 2));
      sum += w * values[clamp(i + d, 0, values.length - 1)];
      weight += w;
    }
    return sum / weight;
  });
}

export function buildWorld(startDay: string, counts: number[], milestones: Milestone[]): World {
  const start = Date.parse(startDay);
  const weeks = Math.ceil(counts.length / 7);
  const totals = new Float32Array(weeks);
  const tallest = new Float32Array(weeks);
  counts.forEach((count, i) => {
    const week = Math.floor(i / 7);
    totals[week] += count;
    tallest[week] = Math.max(tallest[week], peak(count));
  });

  // Fly just above the nearby peaks, and linger where there is something to see.
  const nearby = tallest.map((_, i) => Math.max(...tallest.subarray(Math.max(0, i - 2), i + 4)));
  const altitude = blur(nearby, 3).map(value => 2.6 + value * 0.85);
  const budget = blur(totals.map(total => Math.min(1, Math.sqrt(total) / 6)), 2).map(v => 1 + 9 * v);

  const blank = (Date.parse(SINCE) - start) / DAY_MS;
  const months: World["months"] = [];
  const signs: Sign[] = [{ text: SINCE.slice(0, 4), lane: 1, week: -7, lanes: 5 }];
  for (let i = blank, last = ""; i < counts.length; i++) {
    const date = new Date(start + i * DAY_MS);
    const month = date.toISOString().slice(0, 7);
    if (month !== last) {
      last = month;
      const name = monthName.format(date);
      const newYear = date.getUTCMonth() === 0 && months.length > 0;
      const week = Math.floor(i / 7);
      months.push({ start: date.getTime(), label: newYear ? `${name} ${month.slice(0, 4)}` : name, week, total: 0 });
      // On the open water beside the land, where no mountain hides it.
      signs.push({ text: name.toUpperCase(), lane: 7.6, week, lanes: 3 });
      if (newYear) signs.push({ text: month.slice(0, 4), lane: 1, week, lanes: 5 });
    }
    months[months.length - 1].total += counts[i];
  }

  const beacons = milestones
    .map(milestone => ({ milestone, day: (Date.parse(milestone.created) - start) / DAY_MS }))
    .filter(({ day }) => day >= 0 && day < counts.length)
    .map(({ milestone, day }, i) => ({
      milestone,
      week: Math.floor(day / 7),
      lane: day % 7,
      height: 7.5 + (i % 3) * 1.5,
    }));

  return {
    start,
    blank,
    weeks,
    counts,
    maxCount: Math.max(1, ...counts),
    heights: buildHeights(counts, weeks),
    altitude,
    budget,
    beacons,
    months,
    signs,
  };
}

const LEAD_IN = 9; // weeks of open water before the first one
const BEHIND = 5; // weeks between the camera and the week it looks at

/** Scroll position (0..1) to the week the camera is at. */
function weekAt(world: World, scroll: number) {
  const t = clamp((scroll - FLIGHT_START) / (FLIGHT_END - FLIGHT_START), 0, 1);
  const total = LEAD_IN + world.budget.reduce((a, b) => a + b, 0);
  let left = t * total;
  if (left < LEAD_IN) return left - LEAD_IN - BEHIND;
  left -= LEAD_IN;
  for (let week = 0; week < world.weeks; week++) {
    if (left <= world.budget[week]) return week + left / world.budget[week] - BEHIND;
    left -= world.budget[week];
  }
  return world.weeks - BEHIND;
}

/** The scroll position at which a week is in view. */
export function scrollToWeek(world: World, week: number) {
  const total = LEAD_IN + world.budget.reduce((a, b) => a + b, 0);
  const at = clamp(week, 0, world.weeks - 1);
  // The middle of the week, so that rounding cannot end up in the one before.
  const before = LEAD_IN + world.budget.slice(0, at).reduce((a, b) => a + b, 0) + world.budget[at] / 2;
  return FLIGHT_START + (before / total) * (FLIGHT_END - FLIGHT_START);
}

function lookAlong(yaw: number, pitch: number): [Vec3, Vec3] {
  const forward: Vec3 = [
    Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch),
  ];
  return [forward, normalize(cross(forward, [0, 1, 0]))];
}

export interface View {
  scroll: number;
  grow: number;
  /** Pointer position, -1..1 on both axes. */
  steer: [number, number];
  /** Seconds, for slow drifting; constant when motion is reduced. */
  time: number;
  /** Character cells on screen, and the shape of one (width / height). */
  cols: number;
  rows: number;
  cellAspect: number;
}

export function cameraAt(world: World, view: View): Camera {
  const { scroll, grow, steer, time, cols, rows, cellAspect } = view;
  const aspect = (cols * cellAspect) / rows;
  const portrait = aspect < 0.9;
  const tanY = portrait ? 0.72 : 0.52;
  const tan: [number, number] = [tanY * aspect, tanY];
  const [sx, sz] = FLIGHT_SCALE;

  const week = weekAt(world, scroll);
  const i = clamp(week, 0, world.weeks - 1.001);
  const altitude = mix(
    world.altitude[Math.floor(i)],
    world.altitude[Math.min(world.weeks - 1, Math.floor(i) + 1)],
    i % 1,
  );
  let yaw = -Math.cos(week * 0.16) * 0.1;
  let pitch = -0.2;
  let position: Vec3 = [Math.sin(week * 0.16) * 3.2 - steer[0] * 1.5, altitude, week * sz];

  const leaving = smooth(OPENING_END, FLIGHT_START, scroll);
  if (leaving < 1) {
    // Opening: drift along the mountains of the last months, out at sea. Then
    // back away from them to where it all begins.
    const along = world.weeks - (portrait ? 27 : 33) + Math.sin(time * 0.05) * 2;
    position = mix3([25, 10.5, along * sz], position, leaving);
    position[1] += Math.sin(leaving * Math.PI) * 5;
    yaw = mix(-0.72, yaw, leaving);
    pitch = mix(-0.17, pitch, leaving);
  }
  const [forward, right] = lookAlong(
    yaw - steer[0] * mix(0.08, 0.3, leaving),
    pitch - steer[1] * mix(0.04, 0.12, leaving),
  );

  const rise = smooth(FLIGHT_END, MAP_START, scroll);
  if (rise === 0) {
    return {
      position, forward, right, up: cross(right, forward),
      tan, scale: [sx, sz], morph: 0, grow, week: week + BEHIND,
    };
  }

  // Rise until the strip lies flat below. A day covers a whole number of
  // character cells there, so that the graph's gaps stay even.
  const cellsPerWeek = portrait ? rows / (MAP_WEEKS + 12) : (cols * cellAspect) / (MAP_WEEKS + 5);
  const day = Math.max(1, Math.floor(cellsPerWeek));
  const distance = rows / (2 * tanY * day);
  const centerWeek = world.weeks - MAP_WEEKS / 2;
  const down: [Vec3, Vec3] = portrait
    ? [[0, -1, 0], [-1, 0, 0]] // newest week on top
    : [[0, -1, 0], [0, 0, 1]]; // newest week on the right, like on GitHub
  // Leave room for the text: above the graph, or on its left on upright screens.
  const lower = (rows * 0.07) / day;
  const aside = (cols * cellAspect * 0.3) / day;
  // Put the edges of the days on the edges of character cells.
  const perCol = cellAspect / day, perRow = 1 / day;
  const snap = (value: number, size: number, count: number) =>
    Math.round(value / size) * size + (count % 2 ? size / 2 : 0);
  const above: Vec3 = portrait
    ? [snap(0.5 + aside, perCol, cols) - 0.5, distance, snap(centerWeek, perRow, rows)]
    : [snap(0.5 + lower, perRow, rows) - 0.5, distance, snap(centerWeek, perCol, cols)];

  const flat = smooth(0.35, 1, rise);
  const scale: [number, number] = [mix(sx, 1, flat), mix(sz, 1, flat)];
  // Blend in days and weeks rather than world units, because the scale changes.
  const from: Vec3 = [position[0] / sx, position[1], week];
  // Back away faster than the view tilts down, which keeps the land in sight.
  const at = mix3(from, above, 1 - (1 - rise) ** 2.5);
  const f = normalize(mix3(forward, down[0], rise));
  const r0 = mix3(right, down[1], rise);
  const along = dot(r0, f);
  const r = normalize([r0[0] - f[0] * along, r0[1] - f[1] * along, r0[2] - f[2] * along]);
  return {
    position: [at[0] * scale[0], at[1] + Math.sin(rise * Math.PI) * 9, at[2] * scale[1]],
    forward: f, right: r, up: cross(r, f),
    tan, scale, morph: flat, grow, week: world.weeks - 1,
  };
}

/** World position to screen, -1..1 on both axes, or null when behind the camera. */
export function project(camera: Camera, point: Vec3) {
  const d: Vec3 = [
    point[0] - camera.position[0], point[1] - camera.position[1], point[2] - camera.position[2],
  ];
  const depth = dot(d, camera.forward);
  if (depth < 0.5) return null;
  return {
    x: dot(d, camera.right) / (depth * camera.tan[0]),
    y: dot(d, camera.up) / (depth * camera.tan[1]),
    depth,
  };
}

export const beaconTop = (beacon: Beacon, camera: Camera): Vec3 => [
  (3 - beacon.lane) * camera.scale[0],
  beacon.height * (1 - camera.morph) * camera.grow,
  (beacon.week + 0.5) * camera.scale[1],
];

/** The day under a point on screen, as an index into `counts`. */
export function pick(world: World, camera: Camera, x: number, y: number): number | null {
  const { position: o, forward, right, up, tan, scale, morph, grow } = camera;
  const d = normalize([
    forward[0] + right[0] * x * tan[0] + up[0] * y * tan[1],
    forward[1] + right[1] * x * tan[0] + up[1] * y * tan[1],
    forward[2] + right[2] * x * tan[0] + up[2] * y * tan[1],
  ]);
  const { data, width, height } = world.heights;
  for (let t = 0.3, n = 0; t < 110 && n < 600; n++) {
    const py = o[1] + d[1] * t;
    const lane = 3.5 - (o[0] + d[0] * t) / scale[0];
    const week = (o[2] + d[2] * t) / scale[1];
    const tx = Math.floor((lane + 1) * TEXELS), ty = Math.floor((week + 1) * TEXELS);
    const inside = tx >= 0 && tx < width && ty >= 0 && ty < height;
    const ground = inside ? data[ty * width + tx] * (1 - morph) * grow : 0;
    if (py <= ground + 0.001) {
      if (lane < 0 || lane >= 7 || week < 0) return null;
      if (morph > 0.5 && week < world.weeks - MAP_WEEKS) return null;
      const day = Math.floor(week) * 7 + Math.floor(lane);
      return day >= world.blank && day < world.counts.length ? day : null;
    }
    const step = Math.max(0.05, (py - ground) * 0.25);
    // Never step past the water itself.
    t += d[1] < 0 ? Math.min(step, Math.max(0.0005, -py / d[1])) : step;
  }
  return null;
}
