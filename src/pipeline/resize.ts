import type { Plane } from './plane';

function kernel(sourceSize: number, targetSize: number): { first: Int32Array; count: Int32Array; weights: Float32Array[] } {
  const span = sourceSize / targetSize;
  const first = new Int32Array(targetSize);
  const count = new Int32Array(targetSize);
  const weights: Float32Array[] = [];

  for (let t = 0; t < targetSize; t++) {
    const left = t * span;
    const right = (t + 1) * span;
    const start = Math.floor(left);
    const end = Math.min(sourceSize - 1, Math.ceil(right) - 1);
    const w = new Float32Array(Math.max(0, end - start + 1));
    for (let s = start; s <= end; s++) {
      const overlap = Math.min(s + 1, right) - Math.max(s, left);
      w[s - start] = overlap > 0 ? overlap / span : 0;
    }
    first[t] = start;
    count[t] = w.length;
    weights.push(w);
  }

  return { first, count, weights };
}

function resampleRows(source: Float32Array, sourceWidth: number, rows: number, targetWidth: number): Float32Array {
  const k = kernel(sourceWidth, targetWidth);
  const out = new Float32Array(targetWidth * rows);

  for (let y = 0; y < rows; y++) {
    const src = y * sourceWidth;
    const dst = y * targetWidth;
    for (let x = 0; x < targetWidth; x++) {
      const w = k.weights[x];
      const n = k.count[x];
      let sum = 0;
      for (let i = 0; i < n; i++) sum += source[src + k.first[x] + i] * w[i];
      out[dst + x] = sum;
    }
  }

  return out;
}

function resampleColumns(source: Float32Array, width: number, sourceHeight: number, targetHeight: number): Float32Array {
  const k = kernel(sourceHeight, targetHeight);
  const out = new Float32Array(width * targetHeight);

  for (let y = 0; y < targetHeight; y++) {
    const w = k.weights[y];
    const n = k.count[y];
    const dst = y * width;
    for (let i = 0; i < n; i++) {
      const weight = w[i];
      if (weight === 0) continue;
      const src = (k.first[y] + i) * width;
      for (let x = 0; x < width; x++) out[dst + x] += source[src + x] * weight;
    }
  }

  return out;
}

export function resizePlane(plane: Plane, width: number, height: number): Plane {
  const l = resampleColumns(resampleRows(plane.l, plane.width, plane.height, width), width, plane.height, height);
  const a =
    plane.a === null
      ? null
      : resampleColumns(resampleRows(plane.a, plane.width, plane.height, width), width, plane.height, height);
  return { width, height, l, a };
}
