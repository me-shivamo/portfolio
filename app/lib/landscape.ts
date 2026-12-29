// The GitHub history as land. Every day is a cell on a strip that is seven
// lanes wide (Sunday on the left) and one row per week long. Busy days rise as
// mountains, quiet ones stay under water. Everything here is plain math, shared
// by the renderer, the labels and the pointer.
import { DAY_MS, SINCE } from "./github";
import { createSpring } from "./spring";

export type Vec3 = [number, number, number];

/** World units per day and per week in the landscape; seen from above both are 1. */
const FLIGHT_SCALE = [3.1, 2.1] as const;
/** Height map texels per day. */
const TEXELS = 6;
/** Weeks shown from above, like the graph on a GitHub profile. */
export const MAP_WEEKS = 53;

/** Something that began on a day, and gets a beacon there. */
export interface Milestone {
  name: string;
  created?: string;
}

export interface Beacon {
  /** Which of the milestones it stands for. */
  index: number;
  name: string;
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
  beacons: Beacon[];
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
}

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (from: number, to: number, x: number) => {
  const t = clamp((x - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t),
];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
export const normalize = (a: Vec3): Vec3 => {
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

export function buildWorld(startDay: string, counts: number[], milestones: Milestone[]): World {
  const start = Date.parse(startDay);
  const weeks = Math.ceil(counts.length / 7);
  const blank = (Date.parse(SINCE) - start) / DAY_MS;
  const signs: Sign[] = [{ text: SINCE.slice(0, 4), lane: 1, week: -7, lanes: 5 }];
  for (let i = blank, last = ""; i < counts.length; i++) {
    const date = new Date(start + i * DAY_MS);
    const month = date.toISOString().slice(0, 7);
    if (month === last) continue;
    last = month;
    const week = Math.floor(i / 7);
    // On the open water beside the land, where no mountain hides it.
    signs.push({ text: monthName.format(date).toUpperCase(), lane: 7.6, week, lanes: 3 });
    if (i > blank && date.getUTCMonth() === 0) signs.push({ text: month.slice(0, 4), lane: 1, week, lanes: 5 });
  }

  const beacons = milestones
    .map(({ name, created }, index) => ({ index, name, day: (Date.parse(created ?? "") - start) / DAY_MS }))
    .filter(({ day }) => day >= 0 && day < counts.length)
    .sort((a, b) => a.day - b.day)
    .map(({ index, name, day }, i) => ({
      index,
      name,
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
    beacons,
    signs,
  };
}

export function lookAlong(yaw: number, pitch: number): [Vec3, Vec3] {
  const forward: Vec3 = [
    Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch),
  ];
  return [forward, normalize(cross(forward, [0, 1, 0]))];
}

export const isPortrait = (aspect: number) => aspect < 0.9;

export function lens(aspect: number): [number, number] {
  const tanY = isPortrait(aspect) ? 0.72 : 0.52;
  return [tanY * aspect, tanY];
}

/** Where the camera is and looks: x, y, z, yaw, pitch, and how far it has risen
 * from the landscape (0) to the flat graph (1). */
export type Pose = [number, number, number, number, number, number];

// Every pose looks at the coast from the sea at the same angle, so that the
// camera glides along it from one to the next.
export const YAW = -0.72;

/** For the sky, the camera goes down to the water and looks up over the mountains. */
const SKY_HEIGHT = 2.6;
/** Higher up on upright screens, where the dial needs the room of the mountains. */
export const skyPitch = (aspect: number) => (isPortrait(aspect) ? 0.64 : 0.36);

/** Out at sea, with the mountains of the last months in view, all of them below
 * a line on screen (-1..1). */
export function overviewPose(world: World, aspect: number, time: number, line: number): Pose {
  // The camera is higher than any mountain, so they end below the horizon.
  const pitch = Math.max(-0.17, -Math.atan(line * lens(aspect)[1]));
  const along = world.weeks - (isPortrait(aspect) ? 27 : 33) + Math.sin(time * 0.05) * 2;
  return [25, 10.5, along * FLIGHT_SCALE[1], YAW, pitch, 0];
}

/** Close to a beacon, with its foot at a point on screen (-1..1 on both axes). */
export function beaconPose(beacon: Beacon, aspect: number, [x, y]: [number, number]): Pose {
  const tan = lens(aspect);
  // On upright screens the land stays below the text.
  const pitch = isPortrait(aspect) ? 0.08 : -0.12;
  const [forward, right] = lookAlong(YAW, pitch);
  const up = cross(right, forward);
  const ray = forward.map((f, i) => f + right[i] * x * tan[0] + up[i] * y * tan[1]) as Vec3;
  const foot = beaconFoot(beacon, FLIGHT_SCALE);
  // Off the coast if possible, but not too far from the beacon.
  const distance = clamp((16 - foot[0]) / Math.max(0.1, -ray[0]), 17, 30);
  return [
    foot[0] - ray[0] * distance, foot[1] - ray[1] * distance, foot[2] - ray[2] * distance, YAW, pitch, 0,
  ];
}

const FLY = 4.2; // per second; how eagerly the camera follows its goal

/** Moves the camera from pose to pose. It can change its mind at any moment. */
export function createFlight() {
  const spring = createSpring(FLY);
  return {
    /** One step towards the goal, or right to it without `seconds`. */
    step(goal: Pose, seconds?: number): Pose {
      const target = [...goal];
      if (spring.at.length && seconds !== undefined) {
        // Climb while there is far to go, over the mountains in between.
        target[1] += Math.min(9, Math.hypot(goal[0] - spring.at[0], goal[2] - spring.at[2]) * 0.16);
      }
      const pose = spring.step(target, seconds) as Pose;
      if (Math.abs(goal[5] - pose[5]) < 2e-3) pose[5] = goal[5];
      return pose;
    },
  };
}

export interface View {
  pose: Pose;
  /** 0 to 1: how far the camera has turned from the land to the sky. */
  tilt: number;
  grow: number;
  /** Pointer position, -1..1 on both axes. */
  steer: [number, number];
  /** Character cells on screen, and the shape of one (width / height). */
  cols: number;
  rows: number;
  cellAspect: number;
}

export function cameraAt(world: World, view: View): Camera {
  const { pose: [x, y, z, yaw, pitch, lift], tilt, grow, steer, cols, rows, cellAspect } = view;
  const aspect = (cols * cellAspect) / rows;
  const portrait = isPortrait(aspect);
  const tan = lens(aspect);
  const [sx, sz] = FLIGHT_SCALE;

  const [forward, right] = lookAlong(yaw - steer[0] * 0.07, mix(pitch, skyPitch(aspect), tilt) - steer[1] * 0.035);
  const position: Vec3 = [x + right[0] * steer[0], mix(y, SKY_HEIGHT, tilt), z + right[2] * steer[0]];
  const rise = clamp(lift, 0, 1);
  if (rise === 0) {
    return { position, forward, right, up: cross(right, forward), tan, scale: [sx, sz], morph: 0, grow };
  }

  // Rise until the strip lies flat below. A day covers a whole number of
  // character cells there, so that the graph's gaps stay even.
  const cellsPerWeek = portrait ? rows / (MAP_WEEKS + 12) : (cols * cellAspect) / (MAP_WEEKS + 5);
  const day = Math.max(1, Math.floor(cellsPerWeek));
  const distance = rows / (2 * tan[1] * day);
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
  const from: Vec3 = [position[0] / sx, position[1], position[2] / sz];
  // Back away faster than the view tilts down, which keeps the land in sight.
  const at = mix3(from, above, 1 - (1 - rise) ** 2.5);
  const f = normalize(mix3(forward, down[0], rise));
  const r0 = mix3(right, down[1], rise);
  const along = dot(r0, f);
  const r = normalize([r0[0] - f[0] * along, r0[1] - f[1] * along, r0[2] - f[2] * along]);
  return {
    position: [at[0] * scale[0], at[1] + Math.sin(rise * Math.PI) * 9, at[2] * scale[1]],
    forward: f, right: r, up: cross(r, f),
    tan, scale, morph: flat, grow,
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

export const beaconFoot = ({ lane, week }: Beacon, scale: readonly [number, number]): Vec3 =>
  [(3 - lane) * scale[0], 0, (week + 0.5) * scale[1]];

export const beaconTop = (beacon: Beacon, { scale, morph, grow }: Camera): Vec3 => {
  const [x, , z] = beaconFoot(beacon, scale);
  return [x, beacon.height * (1 - morph) * grow, z];
};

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
