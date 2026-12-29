import { describe, expect, it } from 'vitest';
import { PAGES, slug, toCoordsText, toGcode, toSvg } from '../src/export/formats';
import type { Drawing } from '../src/export/formats';

const CHAIN: Drawing = {
  segments: new Int32Array([0, 0, 10, 5, 10, 5, 20, 30, 20, 30, 5, 40]),
  count: 3,
  width: 100,
  height: 50,
  singleLine: true,
  strokeWidth: 1.5,
};

const LOOSE: Drawing = {
  segments: new Int32Array([0, 0, 10, 5, 20, 30, 5, 40]),
  count: 2,
  width: 100,
  height: 50,
  singleLine: false,
  strokeWidth: 2,
};

describe('toCoordsText', () => {
  it('writes one chained path without blank lines', () => {
    expect(toCoordsText(CHAIN)).toBe('0,0\n10,5\n20,30\n5,40\n');
  });

  it('separates loose strokes with a blank line', () => {
    expect(toCoordsText(LOOSE)).toBe('0,0\n10,5\n\n20,30\n5,40\n');
  });

  it('writes nothing for an empty drawing', () => {
    expect(toCoordsText({ ...CHAIN, count: 0 })).toBe('');
  });
});

describe('toSvg', () => {
  it('writes a single path for a chained drawing', () => {
    const svg = toSvg(CHAIN, 'transparent', 'Test & <drawing>');
    expect(svg).toContain('viewBox="0 0 100 50"');
    expect(svg).toContain('stroke-width="1.5"');
    expect(svg).toContain('<path d="M0 0 L10 5 L20 30 L5 40"/>');
    expect(svg).toContain('<title>Test &amp; &lt;drawing&gt;</title>');
    expect(svg).not.toContain('<rect');
  });

  it('adds a background rectangle on request', () => {
    const svg = toSvg(LOOSE, 'white', 'Loose');
    expect(svg).toContain('<rect width="100" height="50" fill="#ffffff" stroke="none"/>');
    expect(svg).toContain('<path d="M0 0 L10 5 M20 30 L5 40"/>');
  });
});

describe('toGcode', () => {
  it('lifts the pen between loose strokes and stays on the page', () => {
    const gcode = toGcode(LOOSE, PAGES[0], 'Loose');
    const lines = gcode.trim().split('\n');
    expect(lines[0]).toBe('; Loose');
    expect(lines).toContain('G21');
    expect(lines.filter((line) => line === 'G0 Z5.000').length).toBe(3);
    expect(lines.filter((line) => line === 'G1 Z0.000 F1200').length).toBe(2);
    for (const line of lines) {
      const match = /^G[01] X(-?\d+\.\d+) Y(-?\d+\.\d+)$/.exec(line);
      if (!match) continue;
      expect(Number(match[1])).toBeGreaterThanOrEqual(0);
      expect(Number(match[1])).toBeLessThanOrEqual(PAGES[0].width);
      expect(Number(match[2])).toBeGreaterThanOrEqual(0);
      expect(Number(match[2])).toBeLessThanOrEqual(PAGES[0].height);
    }
  });

  it('keeps the pen down along a chained drawing', () => {
    const gcode = toGcode(CHAIN, PAGES[0], 'Chain');
    const lines = gcode.trim().split('\n');
    expect(lines.filter((line) => line === 'G1 Z0.000 F1200').length).toBe(1);
  });
});

describe('slug', () => {
  it('makes a safe file name', () => {
    expect(slug('Bronze horse.JPG')).toBe('bronze-horse');
    expect(slug('  A  B  ')).toBe('a-b');
    expect(slug('')).toBe('');
  });
});
