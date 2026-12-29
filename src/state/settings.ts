import type { TraceSettings } from '../engine/trace';
import type { SourceSettings } from '../pipeline';

export type Settings = {
  lines: number;
  contrast: number;
  definition: number;
  singleLine: boolean;
  strokeWidth: number;
  aspectRatio: string;
  padding: number;
  extend: boolean;
  vignette: boolean;
  vignetteDistance: number;
  vignetteHardness: number;
  vignetteSquare: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  lines: 42,
  contrast: 50,
  definition: 55,
  singleLine: true,
  strokeWidth: 35,
  aspectRatio: '',
  padding: 0,
  extend: false,
  vignette: false,
  vignetteDistance: 50,
  vignetteHardness: 50,
  vignetteSquare: false,
};

export const ASPECT_RATIOS: { value: string; label: string; group: string }[] = [
  { value: '', label: 'Original', group: '' },
  { value: '1:1', label: '1:1', group: 'Ratio' },
  { value: '4:5', label: '4:5', group: 'Ratio' },
  { value: '5:4', label: '5:4', group: 'Ratio' },
  { value: '2:3', label: '2:3', group: 'Ratio' },
  { value: '3:2', label: '3:2', group: 'Ratio' },
  { value: '3:4', label: '3:4', group: 'Ratio' },
  { value: '4:3', label: '4:3', group: 'Ratio' },
  { value: '9:16', label: '9:16', group: 'Ratio' },
  { value: '16:9', label: '16:9', group: 'Ratio' },
  { value: '210:297', label: 'A4 / A3 portrait', group: 'Paper' },
  { value: '297:210', label: 'A4 / A3 landscape', group: 'Paper' },
  { value: '8.5:11', label: 'Letter portrait', group: 'Paper' },
  { value: '11:8.5', label: 'Letter landscape', group: 'Paper' },
  { value: '8.5:14', label: 'Legal portrait', group: 'Paper' },
  { value: '14:8.5', label: 'Legal landscape', group: 'Paper' },
];

export const GENERATION_KEYS = ['contrast', 'definition', 'singleLine', 'strokeWidth'] as const;
export const SOURCE_KEYS = [
  'aspectRatio',
  'padding',
  'extend',
  'vignette',
  'vignetteDistance',
  'vignetteHardness',
  'vignetteSquare',
] as const;

export const LABELS: Record<keyof Settings, string> = {
  lines: 'Lines',
  contrast: 'Contrast',
  definition: 'Definition',
  singleLine: 'Single line',
  strokeWidth: 'Stroke width',
  aspectRatio: 'Aspect ratio',
  padding: 'Padding',
  extend: 'Extend image',
  vignette: 'Vignette',
  vignetteDistance: 'Vignette distance',
  vignetteHardness: 'Vignette hardness',
  vignetteSquare: 'Square vignette',
};

export type Preset = { id: string; name: string; hint: string; settings: Partial<Settings> };

export const PRESETS: Preset[] = [
  {
    id: 'balanced',
    name: 'Balanced',
    hint: 'The everyday setting',
    settings: { lines: 42, contrast: 50, definition: 55, singleLine: true, strokeWidth: 35 },
  },
  {
    id: 'sketch',
    name: 'Sketch',
    hint: 'Few lines, quick result',
    settings: { lines: 22, contrast: 40, definition: 40, singleLine: true, strokeWidth: 25 },
  },
  {
    id: 'detail',
    name: 'Detail',
    hint: 'Many precise lines',
    settings: { lines: 70, contrast: 60, definition: 80, singleLine: true, strokeWidth: 22 },
  },
  {
    id: 'bold',
    name: 'Bold',
    hint: 'Thick marker strokes',
    settings: { lines: 34, contrast: 50, definition: 50, singleLine: true, strokeWidth: 62 },
  },
  {
    id: 'hatch',
    name: 'Hatch',
    hint: 'Separate strokes',
    settings: { lines: 50, contrast: 55, definition: 60, singleLine: false, strokeWidth: 30 },
  },
];

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lineCount(slider: number): number {
  const t = clamp(slider, 0, 100) / 100;
  return Math.round(3 + 9997 * t * t);
}

export function strokeWidthPx(slider: number): number {
  const t = clamp(slider, 0, 100) / 100;
  return Math.round((0.5 + 19.5 * t * t) * 100) / 100;
}

export function toTraceSettings(settings: Settings): TraceSettings {
  return {
    contrast: settings.contrast,
    definition: settings.definition,
    singleLine: settings.singleLine,
    strokeWidth: strokeWidthPx(settings.strokeWidth),
  };
}

export function toSourceSettings(settings: Settings): SourceSettings {
  return {
    aspectRatio: settings.aspectRatio,
    padding: settings.padding,
    extend: settings.extend,
    vignette: settings.vignette,
    vignetteDistance: settings.vignetteDistance,
    vignetteHardness: settings.vignetteHardness,
    vignetteSquare: settings.vignetteSquare,
  };
}

export function sameSettings(a: Settings, b: Settings): boolean {
  return (Object.keys(a) as (keyof Settings)[]).every((key) => a[key] === b[key]);
}

export function matchPreset(settings: Settings): string | null {
  const found = PRESETS.find((preset) =>
    GENERATION_KEYS.every((key) => preset.settings[key] === settings[key]),
  );
  return found ? found.id : null;
}

export function sanitizeSettings(raw: unknown): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return out;
  const input = raw as Record<string, unknown>;

  const numeric: [keyof Settings, number, number][] = [
    ['lines', 0, 100],
    ['contrast', 0, 100],
    ['definition', 0, 100],
    ['strokeWidth', 0, 100],
    ['padding', 0, 25],
    ['vignetteDistance', 0, 100],
    ['vignetteHardness', 0, 100],
  ];
  const booleans: (keyof Settings)[] = ['singleLine', 'extend', 'vignette', 'vignetteSquare'];

  for (const [key, min, max] of numeric) {
    const value = input[key];
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = clamp(value, min, max) as never;
  }
  for (const key of booleans) {
    const value = input[key];
    if (typeof value === 'boolean') out[key] = value as never;
  }
  if (typeof input.aspectRatio === 'string' && ASPECT_RATIOS.some((r) => r.value === input.aspectRatio)) {
    out.aspectRatio = input.aspectRatio;
  }

  return out;
}
