// The career as a photograph of the night sky with the shutter left open. Time
// runs clockwise around the pole. Every role leaves a trail as long as it
// lasted, and every post is a star at its day. Plain math, shared by the
// renderer, the labels and the pointer.
import type { Post, Role } from "../data/linkedin";
import { cross, dot, lens, lookAlong, normalize, skyPitch, YAW, type Camera, type Vec3 } from "./landscape";

/** Angles are clockwise from the top, and radii are parts of the whole dial. */
export interface Trail { radius: number; start: number; length: number }
export interface Star { radius: number; angle: number; size: number }

export interface Sky {
  /** In the order of the roles. */
  trails: Trail[];
  /** In the order of the posts, and the pole star after them. */
  stars: Star[];
  years: { year: number; angle: number }[];
}

/** What is left open at the bottom, where the mountains are. */
const SPAN = (320 / 360) * Math.PI * 2;
const MONTH_MS = 30.44 * 86_400_000;
const INNER = 0.2, OUTER = 0.72;
const POSTS = 0.86;
const APART = 0.05; // the least distance between two stars
/** Where the years are written: outside, or else between the roles and the posts. */
export const YEARS = [1.02, 0.78];

const monthStart = (month: string, later = 0) => {
  const [year, number] = month.split("-").map(Number);
  return Date.UTC(year, number - 1 + later);
};

export const monthsOf = ({ from, to }: Pick<Role, "from" | "to">, today: number) =>
  Math.max(1, Math.round(((to ? monthStart(to, 1) : today) - monthStart(from)) / MONTH_MS));

export function buildSky(roles: Role[], posts: Post[], today: number): Sky {
  const begin = Math.min(...roles.map(role => monthStart(role.from))) - 2 * MONTH_MS;
  const end = today + 2 * MONTH_MS;
  const angleAt = (time: number) => ((time - begin) / (end - begin) - 0.5) * SPAN;

  // Later roles lie further out, so that the trails wind outwards.
  const order = roles.map(role => role.from).sort();
  const lanes = new Map<Role, number>();
  for (const role of [...roles].sort((a, b) => order.indexOf(a.from) - order.indexOf(b.from))) {
    lanes.set(role, lanes.size);
  }
  const trails = roles.map(role => {
    const start = angleAt(monthStart(role.from));
    return {
      radius: INNER + (OUTER - INNER) * (lanes.get(role)! / Math.max(1, roles.length - 1)),
      start,
      length: angleAt(role.to ? monthStart(role.to, 1) : today) - start,
    };
  });

  const most = Math.max(1, ...posts.map(post => post.reactions));
  const stars: Star[] = [];
  for (const post of posts) {
    const angle = angleAt(Date.parse(post.date));
    const size = 0.014 + 0.036 * Math.sqrt(post.reactions / most);
    // Posts from the same days stand above each other.
    const radius = [0, 1, -1, 2, -2].map(step => POSTS + step * APART).find(radius =>
      stars.every(star => Math.hypot(
        radius * Math.sin(angle) - star.radius * Math.sin(star.angle),
        radius * Math.cos(angle) - star.radius * Math.cos(star.angle),
      ) > APART * 0.95)) ?? POSTS;
    stars.push({ radius, angle, size });
  }
  stars.push({ radius: 0, angle: 0, size: 0.045 });

  const years = [];
  for (let year = new Date(begin).getUTCFullYear() + 1; Date.UTC(year) < end; year++) {
    years.push({ year, angle: angleAt(Date.UTC(year)) });
  }
  return { trails, stars, years };
}

/** Where the pole is on screen (-1..1), the size of the dial, and its turn. */
export type SkyPose = [number, number, number, number];

/** The dial as it hangs in the sky. */
export interface Dial {
  pole: Vec3;
  east: Vec3;
  north: Vec3;
  radius: number;
  spin: number;
}

/** It hangs where the camera looks when it is all the way up. */
export function hangDial([x, y, radius, spin]: SkyPose, aspect: number): Dial {
  const tan = lens(aspect);
  const [forward, right] = lookAlong(YAW, skyPitch(aspect));
  const up = cross(right, forward);
  const pole = normalize(forward.map((f, i) => f + right[i] * x * tan[0] + up[i] * y * tan[1]) as Vec3);
  const tilt = dot(up, pole);
  const north = normalize(up.map((u, i) => u - pole[i] * tilt) as Vec3);
  return { pole, east: cross(pole, north), north, radius, spin };
}

/** A point on the dial to screen, -1..1 on both axes, or null when behind the camera. */
export function onScreen({ forward, right, up, tan }: Camera, dial: Dial, radius: number, angle: number) {
  const x = Math.sin(angle + dial.spin) * radius * dial.radius;
  const y = Math.cos(angle + dial.spin) * radius * dial.radius;
  const d = dial.pole.map((p, i) => p + dial.east[i] * x + dial.north[i] * y) as Vec3;
  const depth = dot(d, forward);
  if (depth < 0.1) return null;
  return { x: dot(d, right) / (depth * tan[0]), y: dot(d, up) / (depth * tan[1]) };
}

const HALF_WIDTH = (OUTER - INNER) / 6 / 2; // of the place that a trail has for itself

/** The trail under a point on screen, as an index into `trails`. */
export function pickTrail(sky: Sky, { forward, right, up, tan }: Camera, dial: Dial, x: number, y: number) {
  const d = forward.map((f, i) => f + right[i] * x * tan[0] + up[i] * y * tan[1]) as Vec3;
  const ahead = dot(d, dial.pole) * dial.radius;
  if (d[1] < 0 || ahead <= 0) return null;
  const east = dot(d, dial.east) / ahead, north = dot(d, dial.north) / ahead;
  const radius = Math.hypot(east, north), angle = Math.atan2(east, north) - dial.spin;
  const turn = Math.PI * 2;
  const index = sky.trails.findIndex(trail =>
    Math.abs(trail.radius - radius) < HALF_WIDTH && (((angle - trail.start) % turn) + turn) % turn < trail.length);
  return index < 0 ? null : index;
}
