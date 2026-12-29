import { describe, expect, it } from 'vitest';
import { createInk } from '../src/engine/ink';
import { createRng } from '../src/engine/rng';
import { createTracer, fadeStrength, searchEffort } from '../src/engine/trace';
import type { GrayImage, TraceSettings } from '../src/engine/trace';

const SETTINGS: TraceSettings = { contrast: 50, definition: 55, singleLine: true, strokeWidth: 2.89 };

function gradientImage(width: number, height: number): GrayImage {
  const gray = new Uint8Array(width * height);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) gray[x * height + y] = Math.round((x / (width - 1)) * 255);
  }
  return { width, height, gray };
}

function bandImage(width: number, height: number): GrayImage {
  const gray = new Uint8Array(width * height).fill(255);
  for (let x = Math.floor(width / 2) - 12; x <= Math.floor(width / 2) + 12; x++) {
    for (let y = 0; y < height; y++) gray[x * height + y] = 0;
  }
  return { width, height, gray };
}

function run(image: GrayImage, settings: TraceSettings, seed: number, count: number): Int32Array {
  const tracer = createTracer(image, settings, seed);
  const out = new Int32Array(count * 4);
  for (let i = 0; i < count; i++) tracer.next(out, i * 4);
  return out;
}

function darknessAlong(image: GrayImage, segments: Int32Array): number {
  let total = 0;
  let samples = 0;
  for (let i = 0; i < segments.length; i += 4) {
    const steps = Math.max(
      Math.abs(segments[i + 2] - segments[i]),
      Math.abs(segments[i + 3] - segments[i + 1]),
      1,
    );
    for (let s = 0; s < steps; s++) {
      const x = Math.round(segments[i] + ((segments[i + 2] - segments[i]) * s) / steps);
      const y = Math.round(segments[i + 1] + ((segments[i + 3] - segments[i + 1]) * s) / steps);
      total += image.gray[x * image.height + y];
      samples++;
    }
  }
  return total / samples;
}

describe('createTracer', () => {
  const image = gradientImage(240, 180);

  it('draws the same lines for the same seed', () => {
    expect(run(image, SETTINGS, 7, 300)).toEqual(run(image, SETTINGS, 7, 300));
    expect(run(image, SETTINGS, 7, 300)).not.toEqual(run(image, SETTINGS, 8, 300));
  });

  it('keeps every coordinate inside the image', () => {
    const out = run(image, SETTINGS, 3, 500);
    for (let i = 0; i < out.length; i += 4) {
      for (const x of [out[i], out[i + 2]]) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThan(image.width);
      }
      for (const y of [out[i + 1], out[i + 3]]) {
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThan(image.height);
      }
    }
  });

  it('chains every segment in single line mode', () => {
    const out = run(image, SETTINGS, 11, 400);
    for (let i = 4; i < out.length; i += 4) {
      expect(out[i]).toBe(out[i - 2]);
      expect(out[i + 1]).toBe(out[i - 1]);
    }
  });

  it('breaks the chain for some segments in loose mode', () => {
    const out = run(image, { ...SETTINGS, singleLine: false }, 11, 400);
    let chained = 0;
    for (let i = 4; i < out.length; i += 4) {
      if (out[i] === out[i - 2] && out[i + 1] === out[i - 1]) chained++;
    }
    expect(chained).toBeGreaterThan(0);
    expect(chained).toBeLessThan(300);
  });

  it('continues a drawing instead of replaying it', () => {
    const short = run(image, SETTINGS, 5, 200);
    const long = run(image, SETTINGS, 5, 600);
    expect(long.slice(0, short.length)).toEqual(short);
  });

  it('prefers dark routes over the image average', () => {
    const dark = bandImage(240, 240);
    const out = run(dark, SETTINGS, 21, 600);
    expect(darknessAlong(dark, out)).toBeLessThan(200);
  });

  it('maps definition and contrast to the reference values', () => {
    expect(searchEffort(0)).toBe(3);
    expect(searchEffort(25)).toBe(9);
    expect(searchEffort(50)).toBe(15);
    expect(searchEffort(100)).toBe(75);
    expect(fadeStrength(0)).toBe(0.8);
    expect(fadeStrength(50)).toBe(0.33);
    expect(fadeStrength(100)).toBe(0.1);
  });
});

describe('createInk', () => {
  it('lightens the pixels a stroke covers', () => {
    const width = 64;
    const height = 64;
    const gray = new Uint8Array(width * height);
    const ink = createInk(gray, width, height);
    ink.fade(new Int32Array([10, 32, 54, 32]), 1, 4, 1);
    for (let x = 10; x < 54; x++) {
      for (let y = 30; y < 34; y++) expect(gray[x * height + y]).toBe(255);
    }
    expect(gray[5 * height + 5]).toBe(0);
    expect(gray[32 * height + 34]).toBe(0);
  });

  it('counts overlapping strokes in a batch once', () => {
    const width = 64;
    const height = 64;
    const once = new Uint8Array(width * height);
    const twice = new Uint8Array(width * height);
    createInk(once, width, height).fade(new Int32Array([10, 32, 54, 32]), 1, 4, 0.5);
    createInk(twice, width, height).fade(
      new Int32Array([10, 32, 54, 32, 10, 32, 54, 32]),
      2,
      4,
      0.5,
    );
    expect(twice).toEqual(once);
    expect(once[32 * height + 32]).toBe(128);
  });

  it('leaves the image alone when the fade is zero', () => {
    const gray = new Uint8Array(64 * 64);
    createInk(gray, 64, 64).fade(new Int32Array([10, 32, 54, 32]), 1, 4, 0);
    expect(gray.every((value) => value === 0)).toBe(true);
  });
});

describe('createRng', () => {
  it('stays inside the requested range', () => {
    const random = createRng(99);
    for (let i = 0; i < 2000; i++) {
      const single = random.int(10);
      expect(single).toBeGreaterThanOrEqual(0);
      expect(single).toBeLessThan(10);
      const ranged = random.int(15, 20);
      expect(ranged).toBeGreaterThanOrEqual(15);
      expect(ranged).toBeLessThan(20);
      const float = random.float();
      expect(float).toBeGreaterThanOrEqual(0);
      expect(float).toBeLessThan(1);
    }
  });

  it('repeats for the same seed', () => {
    const a = createRng(1234);
    const b = createRng(1234);
    for (let i = 0; i < 100; i++) expect(a.float()).toBe(b.float());
  });
});
