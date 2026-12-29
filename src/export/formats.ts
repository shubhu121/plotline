import { tracePath } from '../render/path';

export type Background = 'transparent' | 'white' | 'paper';

export type Drawing = {
  segments: Int32Array;
  count: number;
  width: number;
  height: number;
  singleLine: boolean;
  strokeWidth: number;
};

export type Page = { id: string; name: string; width: number; height: number };

export const INK = '#17191e';

export const BACKGROUNDS: Record<Background, string | null> = {
  transparent: null,
  white: '#ffffff',
  paper: '#fffefa',
};

export const PAGES: Page[] = [
  { id: 'a4', name: 'A4', width: 210, height: 297 },
  { id: 'a3', name: 'A3', width: 297, height: 420 },
  { id: 'letter', name: 'Letter', width: 216, height: 279 },
];

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    if (char === '&') return '&amp;';
    if (char === '<') return '&lt;';
    if (char === '>') return '&gt;';
    if (char === '"') return '&quot;';
    return '&apos;';
  });
}

function splitPaths(drawing: Drawing): number[] {
  const { segments, count } = drawing;
  const breaks: number[] = [];
  let endX = Number.NaN;
  let endY = Number.NaN;
  for (let i = 0; i < count; i++) {
    const at = i * 4;
    if (segments[at] !== endX || segments[at + 1] !== endY) breaks.push(i);
    endX = segments[at + 2];
    endY = segments[at + 3];
  }
  return breaks;
}

export function toSvg(drawing: Drawing, background: Background, title: string): string {
  const { segments, count, width, height, singleLine, strokeWidth } = drawing;
  const paths: string[] = [];
  let points: string[] = [];
  let endX = Number.NaN;
  let endY = Number.NaN;

  for (let i = 0; i < count; i++) {
    const at = i * 4;
    if (segments[at] !== endX || segments[at + 1] !== endY) {
      if (points.length) paths.push(`M${points.join(' L')}`);
      points = [`${segments[at]} ${segments[at + 1]}`];
    }
    points.push(`${segments[at + 2]} ${segments[at + 3]}`);
    endX = segments[at + 2];
    endY = segments[at + 3];
  }
  if (points.length) paths.push(`M${points.join(' L')}`);

  const fill = BACKGROUNDS[background];
  const rect = fill ? `<rect width="${width}" height="${height}" fill="${fill}" stroke="none"/>` : '';
  const path = paths.length ? `<path d="${paths.join(' ')}"/>` : '';

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" fill="none" stroke="${INK}" stroke-width="${strokeWidth}" stroke-linejoin="round" stroke-linecap="${singleLine ? 'round' : 'butt'}">`,
    `<title>${escapeXml(title)}</title>`,
    rect,
    path,
    '</svg>',
    '',
  ].join('\n');
}

export function toCoordsText(drawing: Drawing): string {
  const { segments, count } = drawing;
  const rows: string[] = [];
  let endX = Number.NaN;
  let endY = Number.NaN;

  for (let i = 0; i < count; i++) {
    const at = i * 4;
    if (segments[at] !== endX || segments[at + 1] !== endY) {
      if (rows.length) rows.push('');
      rows.push(`${segments[at]},${segments[at + 1]}`);
    }
    rows.push(`${segments[at + 2]},${segments[at + 3]}`);
    endX = segments[at + 2];
    endY = segments[at + 3];
  }

  return rows.length ? `${rows.join('\n')}\n` : '';
}

export function toGcode(drawing: Drawing, page: Page, title: string): string {
  const { segments, count, width, height } = drawing;
  const margin = 10;
  const scale = Math.min((page.width - margin * 2) / width, (page.height - margin * 2) / height);
  const offsetX = (page.width - width * scale) / 2;
  const offsetY = (page.height - height * scale) / 2;
  const x = (value: number) => (offsetX + value * scale).toFixed(3);
  const y = (value: number) => (page.height - offsetY - value * scale).toFixed(3);

  const lines: string[] = [
    `; ${title}`,
    `; ${count} lines from a ${width}x${height} px drawing`,
    `; ${page.name} ${page.width}x${page.height} mm, ${scale.toFixed(4)} mm per px, origin bottom left`,
    'G21',
    'G90',
    'G0 Z5.000',
  ];

  const breaks = splitPaths(drawing);
  for (let b = 0; b < breaks.length; b++) {
    const start = breaks[b];
    const end = b + 1 < breaks.length ? breaks[b + 1] : count;
    lines.push(`G0 X${x(segments[start * 4])} Y${y(segments[start * 4 + 1])}`);
    lines.push('G1 Z0.000 F1200');
    for (let i = start; i < end; i++) {
      lines.push(`G1 X${x(segments[i * 4 + 2])} Y${y(segments[i * 4 + 3])}`);
    }
    lines.push('G0 Z5.000');
  }

  lines.push('G0 X0.000 Y0.000');
  return `${lines.join('\n')}\n`;
}

export function toPngBlob(drawing: Drawing, background: Background, scale: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(drawing.width * scale));
  canvas.height = Math.max(1, Math.round(drawing.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Canvas 2D is not available in this browser.'));

  const fill = BACKGROUNDS[background];
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.lineWidth = drawing.strokeWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = drawing.singleLine ? 'round' : 'butt';
  ctx.strokeStyle = INK;
  if (drawing.count > 0) {
    tracePath(ctx, drawing.segments, drawing.singleLine, 0, drawing.count);
    ctx.stroke();
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The PNG could not be encoded.'));
    }, 'image/png');
  });
}

export function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
