import { clamp } from './plane';
import type { Plane } from './plane';

const LEVELS = 4;

function buildTable(source: Float32Array, width: number, height: number): Float64Array {
  const stride = width + 1;
  const table = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      table[(y + 1) * stride + x + 1] =
        source[y * width + x] +
        table[y * stride + x + 1] +
        table[(y + 1) * stride + x] -
        table[y * stride + x];
    }
  }
  return table;
}

function boxMean(table: Float64Array, stride: number, width: number, height: number, cx: number, cy: number, radius: number): number {
  const x0 = Math.max(0, cx - radius);
  const y0 = Math.max(0, cy - radius);
  const x1 = Math.min(width - 1, cx + radius);
  const y1 = Math.min(height - 1, cy + radius);
  const count = (x1 - x0 + 1) * (y1 - y0 + 1);
  return (
    (table[(y1 + 1) * stride + x1 + 1] -
      table[y0 * stride + x1 + 1] -
      table[(y1 + 1) * stride + x0] +
      table[y0 * stride + x0]) /
    count
  );
}

function boxMeanAt(table: Float64Array, stride: number, width: number, height: number, cx: number, cy: number, radius: number): number {
  const whole = Math.floor(radius);
  const fraction = radius - whole;
  const near = boxMean(table, stride, width, height, cx, cy, whole);
  if (fraction <= 0) return near;
  const far = boxMean(table, stride, width, height, cx, cy, whole + 1);
  return near + (far - near) * fraction;
}

function diffuse(
  source: Float32Array,
  width: number,
  height: number,
  canvasWidth: number,
  canvasHeight: number,
  offsetX: number,
  offsetY: number,
): Float32Array {
  const stride = width + 1;
  const table = buildTable(source, width, height);
  const out = new Float32Array(canvasWidth * canvasHeight);

  for (let y = 0; y < canvasHeight; y++) {
    const sourceY = y - offsetY;
    const sampleY = clamp(sourceY, 0, height - 1);
    const dy = sourceY - sampleY;
    for (let x = 0; x < canvasWidth; x++) {
      const sourceX = x - offsetX;
      const sampleX = clamp(sourceX, 0, width - 1);
      const dx = sourceX - sampleX;
      const target = y * canvasWidth + x;

      if (dx === 0 && dy === 0) {
        out[target] = source[sampleY * width + sampleX];
        continue;
      }

      let radius = Math.sqrt(dx * dx + dy * dy);
      let sum = 0;
      for (let level = 0; level < LEVELS; level++) {
        sum += boxMeanAt(table, stride, width, height, sampleX, sampleY, radius);
        radius /= 2;
      }
      out[target] = sum / LEVELS;
    }
  }

  return out;
}

export function extendPlane(picture: Plane, canvasWidth: number, canvasHeight: number, offsetX: number, offsetY: number): Plane {
  const { width, height } = picture;
  const l = diffuse(picture.l, width, height, canvasWidth, canvasHeight, offsetX, offsetY);
  const a =
    picture.a === null
      ? null
      : diffuse(picture.a, width, height, canvasWidth, canvasHeight, offsetX, offsetY);
  return { width: canvasWidth, height: canvasHeight, l, a };
}
