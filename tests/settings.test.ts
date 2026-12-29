import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  PRESETS,
  lineCount,
  matchPreset,
  sameSettings,
  sanitizeSettings,
  strokeWidthPx,
  toTraceSettings,
} from '../src/state/settings';

describe('settings', () => {
  it('maps the sliders like the reference', () => {
    expect(lineCount(0)).toBe(3);
    expect(lineCount(42)).toBe(1766);
    expect(lineCount(100)).toBe(10000);
    expect(strokeWidthPx(0)).toBe(0.5);
    expect(strokeWidthPx(35)).toBe(2.89);
    expect(strokeWidthPx(100)).toBe(20);
  });

  it('builds trace settings', () => {
    expect(toTraceSettings(DEFAULT_SETTINGS)).toEqual({
      contrast: 50,
      definition: 55,
      singleLine: true,
      strokeWidth: 2.89,
    });
  });

  it('recognises presets', () => {
    expect(matchPreset(DEFAULT_SETTINGS)).toBe('balanced');
    expect(matchPreset({ ...DEFAULT_SETTINGS, ...PRESETS[1].settings })).toBe('sketch');
    expect(matchPreset({ ...DEFAULT_SETTINGS, contrast: 33 })).toBeNull();
  });

  it('compares settings by value', () => {
    expect(sameSettings(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS })).toBe(true);
    expect(sameSettings(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, lines: 43 })).toBe(false);
  });

  it('repairs stored settings', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('nope')).toEqual(DEFAULT_SETTINGS);
    expect(
      sanitizeSettings({ lines: 400, padding: -5, contrast: Number.NaN, singleLine: false, aspectRatio: '4:5', extend: 'yes' }),
    ).toEqual({ ...DEFAULT_SETTINGS, lines: 100, padding: 0, singleLine: false, aspectRatio: '4:5' });
    expect(sanitizeSettings({ aspectRatio: '7:3' }).aspectRatio).toBe('');
  });
});
