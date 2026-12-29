// Draws the landscape as characters, in two WebGL passes. The first traces one
// ray per character cell and stores what it hits: how bright, which color ramp,
// which glyph. The second stamps the glyphs from an atlas.
import { CHARS } from "./ascii";
import { MAP_WEEKS, type Camera, type World } from "./landscape";
import type { Theme } from "./useTheme";

type RGB = [number, number, number];

// The colors of the portrait: sparse to dense, then the glitch accent.
const RAMPS: Record<Theme, RGB[]> = {
  dark: [[8, 32, 80], [40, 145, 235], [175, 255, 255], [70, 8, 40], [235, 45, 120], [255, 190, 210]],
  light: [[165, 190, 215], [45, 95, 165], [8, 22, 58], [245, 175, 195], [225, 40, 110], [120, 0, 50]],
};
const GLOW: Record<Theme, number> = { dark: 0.3, light: 0.4 };

const WATER = " .-~=";
const GLYPHS = CHARS + WATER + "|";
const MAX_BEACONS = 40;
const MAX_SIGNS = 40;

const VERTEX = `#version 300 es
void main() {
  gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0);
}`;

const TRACE = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 uGrid, uTan, uScale, uHover;
uniform vec3 uPosition, uForward, uRight, uUp;
uniform float uMorph, uGrow, uTime, uWeeks, uMaxHeight, uDayRows;
uniform sampler2D uHeights, uDays, uSignTexts;
uniform vec4 uBeacons[${MAX_BEACONS}]; // lane, week, height
uniform vec3 uSigns[${MAX_SIGNS}]; // lane, week, lanes
uniform int uBeaconCount, uSignCount;
uniform vec4 uCone; // foot x and y, left and right end on top, in cells
uniform float uConeTop, uConePower;
out vec4 cell;

const float FAR = 105.0;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 toDays(vec2 xz) { return vec2(3.5 - xz.x / uScale.x, xz.y / uScale.y); }

float ground(vec2 xz) {
  vec2 day = toDays(xz);
  return texture(uHeights, (day + 1.0) / vec2(9.0, uWeeks + 2.0)).r * (1.0 - uMorph) * uGrow;
}

float signAt(vec2 day) {
  for (int i = 0; i < uSignCount; i++) {
    vec3 sign_ = uSigns[i];
    float tall = sign_.z * uScale.x / uScale.y * 0.8;
    vec2 uv = vec2((day.x - sign_.x) / sign_.z, 1.0 - (day.y - sign_.y) / tall);
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0)
      return textureLod(uSignTexts, vec2(uv.x, (float(i) + uv.y) / float(uSignCount)), 0.0).r;
  }
  return 0.0;
}

void main() {
  vec2 id = floor(gl_FragCoord.xy);
  vec2 ndc = gl_FragCoord.xy / uGrid * 2.0 - 1.0;
  vec3 o = uPosition;
  vec3 d = normalize(uForward + uRight * ndc.x * uTan.x + uUp * ndc.y * uTan.y);
  float tick = floor(uTime * 12.0);

  float value = 0.0, kind = 0.0;
  bool water = false, solid = false;

  // Walk along the ray until it is under the ground or reaches the water.
  float tWater = d.y < -1e-4 ? -o.y / d.y : 1e5;
  float end = min(tWater, FAR);
  float t = o.y > uMaxHeight ? (d.y < 0.0 ? (uMaxHeight - o.y) / d.y : 1e5) : 0.2;
  float before = t;
  for (int i = 0; i < 170 && t < end && uMorph < 1.0; i++) {
    vec3 p = o + d * t;
    if (d.y > 0.0 && p.y > uMaxHeight) break;
    float gap = p.y - ground(p.xz);
    if (gap < 0.0) { solid = true; break; }
    before = t;
    t += max(0.03 + t * 0.003, gap * 0.28);
  }
  if (solid) {
    float under = t;
    for (int i = 0; i < 6; i++) {
      float middle = (before + under) * 0.5;
      vec3 p = o + d * middle;
      if (p.y < ground(p.xz)) under = middle; else before = middle;
    }
    t = under;
  } else {
    water = tWater < 1e5;
    t = tWater;
  }

  vec3 p = o + d * t;
  vec2 day = toDays(p.xz);
  float fog = exp(-max(0.0, t - 22.0) * 0.024);
  bool onStrip = day.x >= 0.0 && day.x < 7.0 && day.y >= 0.0 && day.y < uWeeks;

  if (solid) {
    float e = 0.1 + t * 0.004, h = ground(p.xz);
    vec3 normal = normalize(vec3(h - ground(p.xz + vec2(e, 0.0)), e, h - ground(p.xz + vec2(0.0, e))));
    float light = max(0.0, dot(normal, normalize(vec3(0.75, 0.45, -0.35))));
    float height = p.y / uMaxHeight;
    value = 0.1 + 0.95 * light + 0.6 * height * height + 0.12 * height;
    // Ease into full brightness, so that sunny slopes keep their relief.
    value = value < 0.5 ? value : 0.5 + 0.5 * (1.0 - exp(-(value - 0.5) * 1.5));
    // The foot of a mountain is wet and dark.
    value *= smoothstep(-0.25, 0.7, p.y) * fog;
  } else if (water) {
    vec2 q = p.xz;
    float swell = sin(q.x * 0.9 + uTime * 0.7 + sin(q.y * 0.7 + uTime * 0.3) * 1.4)
                * sin(q.y * 1.3 - uTime * 0.9 + sin(q.x * 0.5) * 1.1);
    value = (0.1 + 0.32 * smoothstep(0.35, 1.0, swell)) * exp(-max(0.0, t - 4.0) * 0.035);
    float label = signAt(day) * smoothstep(0.5, 0.0, uMorph);
    value = mix(value, 0.78 + 0.2 * swell, label * exp(-t * 0.014));
    if (label > 0.4) water = false;
    value *= (1.0 - uMorph) * smoothstep(0.0, 0.5, uGrow);
  }

  // Lean over the edge of the flat graph as the land sinks into it.
  if (uMorph > 0.0) {
    float flat_ = 0.0, mark = 0.0;
    if (onStrip && day.y >= uWeeks - ${MAP_WEEKS}.0) {
      ivec2 at = ivec2(floor(day));
      float level = texelFetch(uDays, at, 0).r;
      vec2 inDay = fract(day);
      // A gap of one character, unless a day is only one character tall.
      float fill = uDayRows < 1.5 ? 1.0 : 1.0 - 1.0 / uDayRows;
      bool filled = inDay.x < fill && inDay.y < fill;
      if (level >= 0.0 && filled) flat_ = level > 0.0 ? 0.42 + 0.58 * level : 0.14;
    }
    value = mix(value, flat_, smoothstep(0.25, 0.95, uMorph));
    if (uMorph > 0.6) water = false;
  }

  bool hovered = onStrip && uHover.x >= 0.0 && floor(day) == uHover;

  float tHit = solid || d.y < 0.0 ? t : 1e5;
  bool beam = false;
  for (int i = 0; i < uBeaconCount; i++) {
    vec4 beacon = uBeacons[i];
    vec2 at = vec2((3.0 - beacon.x) * uScale.x, (beacon.y + 0.5) * uScale.y);
    if (uMorph > 0.6) {
      if (onStrip && value > 0.0 && floor(day) == beacon.xy) { kind = 1.0; value = max(value, 0.7); }
      continue;
    }
    vec2 toBeam = at - o.xz;
    float along = dot(toBeam, d.xz) / dot(d.xz, d.xz);
    if (along < 1.0 || along > tHit || along > FAR) continue;
    vec3 near = o + d * along;
    float top = beacon.z * (1.0 - uMorph) * uGrow;
    if (near.y < 0.0 || near.y > top) continue;
    float cellWidth = 2.0 * uTan.x / uGrid.x * along;
    if (distance(near.xz, at) > max(0.035, cellWidth * 0.62)) continue;
    float pulse = 0.5 + 0.5 * sin(near.y * 2.2 - uTime * 3.0 + beacon.y);
    kind = 1.0;
    beam = true;
    water = false;
    value = (0.5 + 0.35 * pulse) * exp(-along * 0.012);
  }

  // The light that a beacon throws up at a picture: characters rising in a fan.
  float up = (id.y + 0.5 - uCone.y) / max(1.0, uConeTop - uCone.y);
  if (uConePower > 0.0 && up > 0.0 && up <= 1.0) {
    float left = mix(uCone.x, uCone.z, up), right = mix(uCone.x, uCone.w, up);
    float across = (id.x + 0.5 - left) / max(1.0, right - left);
    if (across > 0.0 && across < 1.0) {
      float ray = floor(across * 64.0);
      float trail = fract(up * 0.8 - uTime * (0.3 + 0.4 * hash(vec2(ray, 3.0))) + hash(vec2(ray, 7.0)));
      float middle = 1.0 - abs(across * 2.0 - 1.0);
      float light = 0.2 + 0.24 * middle + 0.3 * (1.0 - up) + 0.4 * trail * trail * trail * trail;
      // It lies over the land, whose shape stays visible in it.
      light = uConePower * light * (0.75 + 0.5 * value);
      if (!beam) {
        water = false;
        if (light > value * 0.5) kind = 1.0;
        value = mix(value, light, uConePower);
      }
    }
  }

  if (hovered && value > 0.0) { kind = 1.0; value = max(value, 0.45) + 0.12; }

  value = clamp(value, 0.0, 1.0);
  float glyph = floor(value * ${CHARS.length - 1}.0);
  if (water) glyph = ${CHARS.length}.0 + floor(min(0.99, value * 2.6) * ${WATER.length}.0);
  if (beam) glyph = ${GLYPHS.length - 1}.0;
  // A few characters flicker, and many more while the land is still rising.
  if (value > 0.04 && !water && hash(id * 1.7 + tick) < 0.0015 + 0.25 * (1.0 - uGrow))
    glyph = floor(hash(id + tick * 3.1) * ${CHARS.length}.0);
  cell = vec4(value, kind, glyph / 255.0, 1.0);
}`;

const STAMP = `#version 300 es
precision highp float;
uniform sampler2D uCells, uAtlas;
uniform vec2 uCell;
uniform vec3 uRamps[6];
uniform float uGlow;
out vec4 color;
void main() {
  ivec2 size = ivec2(uCell), at = ivec2(gl_FragCoord.xy);
  vec4 cell = texelFetch(uCells, at / size, 0);
  ivec2 inside = at % size;
  int glyph = int(cell.b * 255.0 + 0.5);
  float ink = texelFetch(uAtlas, ivec2(glyph * size.x + inside.x, size.y - 1 - inside.y), 0).a;
  int ramp = cell.g > 0.5 ? 3 : 0;
  float v = cell.r;
  vec3 tone = v < 0.6 ? mix(uRamps[ramp], uRamps[ramp + 1], v / 0.6)
                      : mix(uRamps[ramp + 1], uRamps[ramp + 2], (v - 0.6) / 0.4);
  float alpha = v < 0.02 ? 0.0 : max(ink, uGlow * v);
  color = vec4(tone * alpha, alpha);
}`;

function compile(gl: WebGL2RenderingContext, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw new Error(gl.getShaderInfoLog(shader) ?? "Shader error");
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(gl.getProgramInfoLog(program) ?? "Program error");
  }
  const locations = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
    return locations.get(name)!;
  };
  return { program, at };
}

function drawAtlas(cellW: number, cellH: number) {
  const atlas = document.createElement("canvas");
  atlas.width = cellW * GLYPHS.length;
  atlas.height = cellH;
  const ctx = atlas.getContext("2d")!;
  ctx.font = `700 ${cellW / 0.6}px 'JetBrains Mono', monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  [...GLYPHS].forEach((glyph, i) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(i * cellW, 0, cellW, cellH);
    ctx.clip();
    ctx.fillText(glyph, (i + 0.5) * cellW, cellH / 2);
    // A bar as tall as the cell, so that beams have no gaps.
    if (i === GLYPHS.length - 1) ctx.fillRect((i + 0.3) * cellW, 0, Math.ceil(cellW * 0.4), cellH);
    ctx.restore();
  });
  return atlas;
}

function drawSigns(texts: string[]) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 224 * texts.length;
  const ctx = canvas.getContext("2d")!;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = "700 212px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  texts.forEach((text, i) => ctx.fillText(text, 256, 224 * i + 120, 500));
  return canvas;
}

export interface Frame {
  camera: Camera;
  time: number;
  hover: number | null;
  /** The light from a beacon to a picture, in cells from the bottom left. */
  cone: { foot: [number, number]; left: number; right: number; top: number; power: number } | null;
}

/** Throws when WebGL 2 is not available. */
export function createRenderer(canvas: HTMLCanvasElement, world: World, theme: Theme) {
  const gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true });
  if (!gl) throw new Error("WebGL 2 is not available");
  const trace = compile(gl, TRACE);
  const stamp = compile(gl, STAMP);
  const vao = gl.createVertexArray();
  const framebuffer = gl.createFramebuffer();
  const textures: WebGLTexture[] = [];

  const texture = (unit: number, filter: number) => {
    const created = gl.createTexture();
    textures.push(created);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, created);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return created;
  };

  const { data, width, height, max } = world.heights;
  texture(0, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, width, height, 0, gl.RED, gl.FLOAT, data);

  const days = new Float32Array(world.weeks * 7).fill(-1);
  world.counts.forEach((count, i) => {
    if (i >= world.blank) days[i] = (count / world.maxCount) ** 0.45;
  });
  texture(1, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 7, world.weeks, 0, gl.RED, gl.FLOAT, days);

  const signs = world.signs.slice(-MAX_SIGNS);
  texture(2, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawSigns(signs.map(sign => sign.text)));

  const atlasTexture = texture(3, gl.NEAREST);
  const cells = texture(4, gl.NEAREST);

  const beacons = world.beacons.slice(0, MAX_BEACONS);
  gl.useProgram(trace.program);
  gl.uniform1i(trace.at("uHeights"), 0);
  gl.uniform1i(trace.at("uDays"), 1);
  gl.uniform1i(trace.at("uSignTexts"), 2);
  gl.uniform1f(trace.at("uWeeks"), world.weeks);
  gl.uniform1f(trace.at("uMaxHeight"), max);
  gl.uniform1i(trace.at("uBeaconCount"), beacons.length);
  if (beacons.length) gl.uniform4fv(trace.at("uBeacons"), beacons.flatMap(b => [b.lane, b.week, b.height, 0]));
  gl.uniform1i(trace.at("uSignCount"), signs.length);
  gl.uniform3fv(trace.at("uSigns"), signs.flatMap(sign => [sign.lane, sign.week, sign.lanes]));

  gl.useProgram(stamp.program);
  gl.uniform1i(stamp.at("uAtlas"), 3);
  gl.uniform1i(stamp.at("uCells"), 4);
  gl.uniform3fv(stamp.at("uRamps"), RAMPS[theme].flat().map(c => c / 255));
  gl.uniform1f(stamp.at("uGlow"), GLOW[theme]);

  let cols = 1, rows = 1;

  return {
    /** Fill the given area (CSS pixels) with cells of about `cellWidth`. */
    resize(areaWidth: number, areaHeight: number, cellWidth: number) {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const cellW = Math.max(2, Math.round(cellWidth * dpr));
      const cellH = cellW * 2;
      cols = Math.max(1, Math.ceil((areaWidth * dpr) / cellW));
      rows = Math.max(1, Math.ceil((areaHeight * dpr) / cellH));
      canvas.width = cols * cellW;
      canvas.height = rows * cellH;
      canvas.style.width = `${canvas.width / dpr}px`;
      canvas.style.height = `${canvas.height / dpr}px`;

      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, atlasTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawAtlas(cellW, cellH));
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, cells);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cells, 0);

      gl.useProgram(stamp.program);
      gl.uniform2f(stamp.at("uCell"), cellW, cellH);
      return { cols, rows, width: canvas.width / dpr, height: canvas.height / dpr };
    },

    draw({ camera, time, hover, cone }: Frame) {
      gl.bindVertexArray(vao);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.viewport(0, 0, cols, rows);
      gl.useProgram(trace.program);
      gl.uniform2f(trace.at("uGrid"), cols, rows);
      gl.uniform2f(trace.at("uTan"), ...camera.tan);
      gl.uniform2f(trace.at("uScale"), ...camera.scale);
      gl.uniform3f(trace.at("uPosition"), ...camera.position);
      gl.uniform3f(trace.at("uForward"), ...camera.forward);
      gl.uniform3f(trace.at("uRight"), ...camera.right);
      gl.uniform3f(trace.at("uUp"), ...camera.up);
      gl.uniform1f(trace.at("uMorph"), camera.morph);
      gl.uniform1f(trace.at("uGrow"), camera.grow);
      gl.uniform1f(trace.at("uDayRows"), rows / (2 * camera.tan[1] * camera.position[1]));
      gl.uniform1f(trace.at("uTime"), time);
      gl.uniform1f(trace.at("uConePower"), cone?.power ?? 0);
      if (cone) {
        gl.uniform4f(trace.at("uCone"), ...cone.foot, cone.left, cone.right);
        gl.uniform1f(trace.at("uConeTop"), cone.top);
      }
      gl.uniform2f(trace.at("uHover"), hover === null ? -1 : hover % 7, hover === null ? -1 : Math.floor(hover / 7));
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(stamp.program);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },

    dispose() {
      textures.forEach(t => gl.deleteTexture(t));
      gl.deleteFramebuffer(framebuffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(trace.program);
      gl.deleteProgram(stamp.program);
    },
  };
}

export type Renderer = ReturnType<typeof createRenderer>;
