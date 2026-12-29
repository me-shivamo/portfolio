// Browser port of the picture pipeline in SheOnTerminal/miss_you.py:
// grayscale -> local contrast (CLAHE) -> sharpen -> average into cells.

// Darkest to brightest: bright pixels get dense characters.
export const CHARS =
  " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";

const TILES = 8;
const CLIP_LIMIT = 2.5;

export interface GrayImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Contrast-limited adaptive histogram equalization, like cv2.createCLAHE. */
function clahe({ data, width, height }: GrayImage): GrayImage {
  const tileW = width / TILES;
  const tileH = height / TILES;
  const maps: Float32Array[] = [];

  for (let ty = 0; ty < TILES; ty++) {
    for (let tx = 0; tx < TILES; tx++) {
      const x0 = Math.floor(tx * tileW);
      const x1 = Math.floor((tx + 1) * tileW);
      const y0 = Math.floor(ty * tileH);
      const y1 = Math.floor((ty + 1) * tileH);
      const area = (x1 - x0) * (y1 - y0);

      const hist = new Float32Array(256);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) hist[data[y * width + x]]++;
      }

      // Cut the peaks and spread what was cut over all levels.
      const limit = Math.max(1, (CLIP_LIMIT * area) / 256);
      let excess = 0;
      for (let i = 0; i < 256; i++) {
        if (hist[i] > limit) {
          excess += hist[i] - limit;
          hist[i] = limit;
        }
      }

      const map = new Float32Array(256);
      let sum = 0;
      for (let i = 0; i < 256; i++) {
        sum += hist[i] + excess / 256;
        map[i] = (sum * 255) / area;
      }
      maps.push(map);
    }
  }

  // Blend the four nearest tiles so their borders do not show.
  const clampTile = (t: number) => Math.min(TILES - 1, Math.max(0, t));
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) {
    const fy = y / tileH - 0.5;
    const ty = Math.floor(fy);
    const wy = fy - ty;
    const top = clampTile(ty) * TILES;
    const bottom = clampTile(ty + 1) * TILES;
    for (let x = 0; x < width; x++) {
      const fx = x / tileW - 0.5;
      const tx = Math.floor(fx);
      const wx = fx - tx;
      const left = clampTile(tx);
      const right = clampTile(tx + 1);
      const v = data[y * width + x];
      out[y * width + x] =
        (maps[top + left][v] * (1 - wx) + maps[top + right][v] * wx) * (1 - wy) +
        (maps[bottom + left][v] * (1 - wx) + maps[bottom + right][v] * wx) * wy;
    }
  }
  return { data: out, width, height };
}

function sharpen({ data, width, height }: GrayImage): GrayImage {
  const out = new Uint8ClampedArray(data);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      out[i] = 5 * data[i] - data[i - 1] - data[i + 1] - data[i - width] - data[i + width];
    }
  }
  return { data: out, width, height };
}

function smoothstep(from: number, to: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// The part of the cutout to show, as fractions of its size.
const CROP = { left: 0.04, right: 0.98, top: 0.05, bottom: 1 };
const CUTOUT_ASPECT = 1042 / 1241;
export const PORTRAIT_ASPECT =
  (CUTOUT_ASPECT * (CROP.right - CROP.left)) / (CROP.bottom - CROP.top);

/**
 * Turn a cutout with a transparent background into an enhanced grayscale
 * image. The background becomes 0, which draws as nothing. With `ink`, dark
 * tones get the high values instead, for dark characters on a light page.
 */
export function enhance(img: HTMLImageElement, width: number, ink: boolean): GrayImage {
  const height = Math.round((width * img.naturalHeight) / img.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);
  const rgba = ctx.getImageData(0, 0, width, height).data;

  const data = new Uint8ClampedArray(width * height);
  for (let i = 0; i < data.length; i++) {
    data[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  }
  // Mix in half of the local contrast, then stretch the middle tones, where
  // the skin is, so the eyes, glasses and mouth stand out.
  const equalized = clahe({ data, width, height }).data;
  for (let i = 0; i < data.length; i++) {
    data[i] = 255 * smoothstep(0.16, 0.92, (data[i] + equalized[i]) / 510) ** 1.35;
  }
  const sharp = sharpen({ data, width, height }).data;

  const left = Math.round(CROP.left * width);
  const top = Math.round(CROP.top * height);
  const outW = Math.round(CROP.right * width) - left;
  const outH = Math.round(CROP.bottom * height) - top;
  const out = new Uint8ClampedArray(outW * outH);
  for (let y = 0; y < outH; y++) {
    const v = (y + 0.5) / outH;
    for (let x = 0; x < outW; x++) {
      const u = (x + 0.5) / outW;
      const i = (y + top) * width + x + left;
      const alpha = rgba[i * 4 + 3] / 255;
      // Dissolve the shirt into the page instead of ending in a straight edge.
      const fade =
        (1 - smoothstep(0.78, 0.98, v)) * smoothstep(0, 0.16, u) * smoothstep(0, 0.16, 1 - u);
      const tone = ink ? 255 - sharp[i] : sharp[i];
      // Lift the darkest tones a little, so they keep their shape.
      out[y * outW + x] = (24 + tone * 0.906) * alpha * fade;
    }
  }
  return { data: out, width: outW, height: outH };
}

/** Average the image into cols x rows cells, each 0..1. */
export function toCells(img: GrayImage, cols: number, rows: number): Float32Array {
  const cells = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row++) {
    const y0 = Math.floor((row * img.height) / rows);
    const y1 = Math.max(y0 + 1, Math.floor(((row + 1) * img.height) / rows));
    for (let col = 0; col < cols; col++) {
      const x0 = Math.floor((col * img.width) / cols);
      const x1 = Math.max(x0 + 1, Math.floor(((col + 1) * img.width) / cols));
      let sum = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) sum += img.data[y * img.width + x];
      }
      cells[row * cols + col] = sum / ((y1 - y0) * (x1 - x0) * 255);
    }
  }
  return cells;
}
