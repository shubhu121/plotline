import { createInk } from './ink';
import { createRng } from './rng';

export type GrayImage = {
  width: number;
  height: number;
  gray: Uint8Array;
};

export type TraceSettings = {
  contrast: number;
  definition: number;
  singleLine: boolean;
  strokeWidth: number;
};

export type Tracer = {
  next(out: Int32Array, at: number): void;
};

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function ramp(value: number, low: number, mid: number, high: number): number {
  const v = clamp(value, 0, 100);
  if (v <= 50) return low + ((mid - low) * v) / 50;
  return mid + ((high - mid) * (v - 50)) / 50;
}

export function searchEffort(definition: number): number {
  return Math.round(ramp(definition, 3, 15, 75));
}

export function fadeStrength(contrast: number): number {
  return (100 - Math.round(ramp(contrast, 20, 67, 90))) / 100;
}

export function createTracer(image: GrayImage, settings: TraceSettings, seed: number): Tracer {
  const { width, height } = image;
  const work = new Uint8Array(image.gray);
  const ink = createInk(work, width, height);
  const random = createRng(seed);

  const effort = searchEffort(settings.definition);
  const fade = fadeStrength(settings.contrast);
  const fadeEvery = 100 - Math.floor(effort / 2);
  const reach = settings.strokeWidth * 1.5;

  let cursorX = Math.floor(width / 2);
  let cursorY = Math.floor(height / 2);
  let pending = new Int32Array(1024 * 4);
  let pendingCount = 0;
  let count = 0;

  function scan(x0: number, y0: number, x1: number, y1: number): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    const stepX = dx / steps;
    const stepY = dy / steps;
    let total = 0;
    for (let i = 0; i < steps; i++) {
      total += work[Math.round(x0 + stepX * i) * height + Math.round(y0 + stepY * i)];
    }
    return Math.round(total / steps);
  }

  function next(out: Int32Array, at: number): void {
    if (count % fadeEvery === 0) {
      ink.fade(pending, pendingCount, reach, fade);
      pendingCount = 0;
    }

    let fromX = cursorX;
    let fromY = cursorY;

    if (!settings.singleLine) {
      let hops = effort;
      while (hops-- > 0) {
        const x = random.int(width);
        const y = random.int(height);
        if (work[fromX * height + fromY] > work[x * height + y]) {
          fromX = x;
          fromY = y;
        }
      }
    }

    let tries = random.int(effort, effort * 2);
    let toX = random.int(width);
    let toY = random.int(height);
    let best = 255;
    while (tries-- > 0) {
      const x = random.int(width);
      const y = random.int(height);
      const light = scan(fromX, fromY, x, y);
      if (light <= best) {
        best = light;
        toX = x;
        toY = y;
      }
    }

    cursorX = toX;
    cursorY = toY;

    out[at] = fromX;
    out[at + 1] = fromY;
    out[at + 2] = toX;
    out[at + 3] = toY;

    if (pendingCount * 4 >= pending.length) {
      const grown = new Int32Array(pending.length * 2);
      grown.set(pending);
      pending = grown;
    }
    const slot = pendingCount * 4;
    pending[slot] = fromX;
    pending[slot + 1] = fromY;
    pending[slot + 2] = toX;
    pending[slot + 3] = toY;
    pendingCount++;
    count++;
  }

  return { next };
}
