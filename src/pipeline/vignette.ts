import { clamp } from './plane';
import type { Plane } from './plane';

export function applyVignette(plane: Plane, distance: number, hardness: number, square: boolean): Plane {
  const { width, height, l } = plane;
  const out = new Float32Array(l);
  const short = Math.min(width, height);
  const cx = width / 2;
  const cy = height / 2;
  const reach = (clamp(distance, 0, 100) / 100) * (short / 2);
  const hard = clamp(hardness, 0, 100) / 100;
  const outer = reach + short / 2;
  const inner = outer - ((1 - hard) * short) / 2;
  const span = Math.max(1e-6, outer - inner);
  const kx = square ? 1 : width / short;
  const ky = square ? 1 : height / short;

  for (let y = 0; y < height; y++) {
    const ny = (y - cy) * ky;
    for (let x = 0; x < width; x++) {
      const nx = (x - cx) * kx;
      const d = Math.sqrt(nx * nx + ny * ny);
      if (d <= inner) continue;
      const keep = d >= outer ? 0 : (outer - d) / span;
      const i = y * width + x;
      out[i] = l[i] * keep + 255 * (1 - keep);
    }
  }

  return { width, height, l: out, a: plane.a };
}
