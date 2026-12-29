const SUB = 4;
const SUB_COUNT = SUB * SUB;
const EPSILON = 1e-9;

function popcount16(value: number): number {
  value -= (value >>> 1) & 0x5555;
  value = (value & 0x3333) + ((value >>> 2) & 0x3333);
  value = (value + (value >>> 4)) & 0x0f0f;
  return (value + (value >>> 8)) & 0x1f;
}

export type Ink = {
  fade(segments: Int32Array, count: number, strokeWidth: number, alpha: number): void;
};

export function createInk(gray: Uint8Array, width: number, height: number): Ink {
  const coverage = new Uint16Array(width * height);
  let touched = new Int32Array(8192);
  let touchedCount = 0;

  function cover(x0: number, y0: number, x1: number, y1: number, strokeWidth: number): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length = Math.sqrt(dx * dx + dy * dy);
    if (length === 0) return;

    const ux = dx / length;
    const uy = dy / length;
    const half = strokeWidth / 2;
    const alongX = Math.abs(ux) > 1e-12;
    const alongY = Math.abs(uy) > 1e-12;

    const minY = Math.max(0, Math.floor(Math.min(y0, y1) - half) - 1);
    const maxY = Math.min(height - 1, Math.ceil(Math.max(y0, y1) + half) + 1);

    for (let y = minY; y <= maxY; y++) {
      for (let s = 0; s < SUB; s++) {
        const v = y + (s + 0.5) / SUB - y0;
        let lo = -Infinity;
        let hi = Infinity;

        const across = v * ux;
        if (alongY) {
          const a = (across - half) / uy;
          const b = (across + half) / uy;
          lo = a < b ? a : b;
          hi = a < b ? b : a;
        } else if (across > half || across < -half) {
          continue;
        }

        const from = -v * uy;
        const to = length - v * uy;
        if (alongX) {
          const a = from / ux;
          const b = to / ux;
          const low = a < b ? a : b;
          const high = a < b ? b : a;
          if (low > lo) lo = low;
          if (high < hi) hi = high;
        } else if (from > 0 || to < 0) {
          continue;
        }

        if (lo > hi) continue;

        const left = x0 + lo;
        const right = x0 + hi;
        const minX = Math.max(0, Math.floor(left) - 1);
        const maxX = Math.min(width - 1, Math.ceil(right) + 1);

        for (let x = minX; x <= maxX; x++) {
          let bits = 0;
          for (let t = 0; t < SUB; t++) {
            const px = x + (t + 0.5) / SUB;
            if (px >= left - EPSILON && px <= right + EPSILON) bits |= 1 << (s * SUB + t);
          }
          if (bits === 0) continue;

          const pixel = y * width + x;
          if (coverage[pixel] === 0) {
            if (touchedCount === touched.length) {
              const grown = new Int32Array(touched.length * 2);
              grown.set(touched);
              touched = grown;
            }
            touched[touchedCount++] = pixel;
          }
          coverage[pixel] |= bits;
        }
      }
    }
  }

  function fade(segments: Int32Array, count: number, strokeWidth: number, alpha: number): void {
    if (count === 0 || alpha <= 0 || strokeWidth <= 0) return;

    for (let i = 0; i < count; i++) {
      const at = i * 4;
      cover(segments[at], segments[at + 1], segments[at + 2], segments[at + 3], strokeWidth);
    }

    for (let i = 0; i < touchedCount; i++) {
      const pixel = touched[i];
      const x = pixel % width;
      const y = (pixel - x) / width;
      const index = x * height + y;
      const amount = (popcount16(coverage[pixel]) / SUB_COUNT) * alpha;
      const current = gray[index];
      gray[index] = Math.round(current + (255 - current) * amount);
      coverage[pixel] = 0;
    }

    touchedCount = 0;
  }

  return { fade };
}
