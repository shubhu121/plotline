import { describe, expect, it } from 'vitest';
import { parseAspectRatio, preparePlane } from '../src/pipeline';
import { framePlane } from '../src/pipeline/frame';
import { planeToGray } from '../src/pipeline/prepare';
import { resizePlane } from '../src/pipeline/resize';
import { applyVignette } from '../src/pipeline/vignette';
import type { Plane } from '../src/pipeline/plane';

function plane(width: number, height: number, fill: (x: number, y: number) => number): Plane {
  const l = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) l[y * width + x] = fill(x, y);
  }
  return { width, height, l, a: null };
}

const DEFAULTS = {
  aspectRatio: '',
  padding: 0,
  extend: false,
  vignette: false,
  vignetteDistance: 50,
  vignetteHardness: 50,
  vignetteSquare: false,
};

describe('planeToGray', () => {
  it('normalises the darkest and lightest values and stores columns', () => {
    const image = planeToGray(plane(4, 4, (x) => x * 85));
    expect(image.width).toBe(4);
    expect(image.height).toBe(4);
    for (let y = 0; y < 4; y++) {
      expect(image.gray[0 * 4 + y]).toBe(0);
      expect(image.gray[1 * 4 + y]).toBe(81);
      expect(image.gray[2 * 4 + y]).toBe(195);
      expect(image.gray[3 * 4 + y]).toBe(255);
    }
  });

  it('leaves a flat white image white', () => {
    const image = planeToGray(plane(8, 8, () => 255));
    expect(image.gray.every((value) => value === 255)).toBe(true);
  });
});

describe('framePlane', () => {
  const picture = plane(200, 100, (x, y) => 40 + ((x + y) % 60));

  it('centres the picture on a canvas of the requested ratio', () => {
    const framed = framePlane(picture, 1, 0, false);
    expect(framed.width).toBe(200);
    expect(framed.height).toBe(200);
    expect(framed.l[0]).toBe(255);
    expect(framed.l[199 * 200 + 0]).toBe(255);
    expect(framed.l[50 * 200 + 100]).toBe(picture.l[100]);
  });

  it('insets the picture by the padding', () => {
    const framed = framePlane(picture, null, 25, false);
    expect(framed.width).toBe(200);
    expect(framed.height).toBe(100);
    expect(framed.l[0]).toBe(255);
    expect(framed.l[50 * 200 + 49]).toBe(255);
    expect(framed.l[25 * 200 + 50]).toBeCloseTo(41, 5);
  });

  it('diffuses the picture into the margin when extending', () => {
    const flat = plane(200, 100, () => 100);
    const framed = framePlane(flat, 1, 0, true);
    expect(framed.width).toBe(200);
    expect(framed.height).toBe(200);
    for (const value of framed.l) expect(value).toBeCloseTo(100, 3);
  });
});

describe('resizePlane', () => {
  it('keeps a constant plane constant', () => {
    const resized = resizePlane(plane(200, 100, () => 77), 50, 25);
    expect(resized.width).toBe(50);
    expect(resized.height).toBe(25);
    for (const value of resized.l) expect(value).toBeCloseTo(77, 3);
  });

  it('preserves the average brightness', () => {
    const source = plane(120, 90, (x, y) => (x * 3 + y * 5) % 256);
    const resized = resizePlane(source, 40, 30);
    const mean = (values: Float32Array) => values.reduce((sum, value) => sum + value, 0) / values.length;
    expect(mean(resized.l)).toBeCloseTo(mean(source.l), 0);
  });
});

describe('applyVignette', () => {
  const source = plane(100, 100, () => 120);

  it('keeps the centre and fades the corners to white', () => {
    const faded = applyVignette(source, 0, 0, false);
    expect(faded.l[50 * 100 + 50]).toBe(120);
    expect(faded.l[0]).toBe(255);
    expect(faded.l[99 * 100 + 99]).toBe(255);
  });

  it('leaves the middle untouched with a hard edge', () => {
    const faded = applyVignette(source, 0, 100, false);
    expect(faded.l[20 * 100 + 50]).toBe(120);
    expect(faded.l[0]).toBe(255);
  });
});

describe('preparePlane', () => {
  it('parses aspect ratios', () => {
    expect(parseAspectRatio('4:5')).toBeCloseTo(0.8);
    expect(parseAspectRatio('8.5:11')).toBeCloseTo(8.5 / 11);
    expect(parseAspectRatio('')).toBeNull();
    expect(parseAspectRatio('wide')).toBeNull();
    expect(parseAspectRatio('0:5')).toBeNull();
  });

  it('returns the picture unchanged with default settings', () => {
    const source = plane(60, 40, (x, y) => (x + y) % 200);
    const prepared = preparePlane(source, DEFAULTS);
    expect(prepared.width).toBe(60);
    expect(prepared.height).toBe(40);
    expect(Array.from(prepared.l)).toEqual(Array.from(source.l));
  });

  it('vignettes the whole canvas when extending', () => {
    const source = plane(60, 40, () => 90);
    const prepared = preparePlane(source, { ...DEFAULTS, aspectRatio: '1:1', extend: true, vignette: true, vignetteDistance: 0, vignetteHardness: 0 });
    expect(prepared.width).toBe(60);
    expect(prepared.height).toBe(60);
    expect(prepared.l[0]).toBe(255);
    expect(prepared.l[30 * 60 + 30]).toBeCloseTo(90, 3);
  });
});
