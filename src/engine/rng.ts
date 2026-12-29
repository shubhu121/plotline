export type Rng = {
  float(): number;
  int(start: number, end?: number): number;
};

const STEP = 0x6d2b79f5;

export function createRng(seed: number): Rng {
  let state = seed >>> 0;

  const float = (): number => {
    state = (state + STEP) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (start: number, end?: number): number => {
    if (end === undefined) return Math.floor(float() * start);
    return Math.min(start, end) + Math.floor(float() * Math.abs(start - end));
  };

  return { float, int };
}
