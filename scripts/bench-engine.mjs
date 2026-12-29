import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: ['src/engine/trace.ts'],
  bundle: true,
  format: 'esm',
  write: false,
  logLevel: 'silent',
});

const directory = mkdtempSync(join(tmpdir(), 'plotline-bench-'));
const file = join(directory, 'trace.mjs');
writeFileSync(file, bundle.outputFiles[0].text);
const { createTracer } = await import(pathToFileURL(file).href);

const SIZE = 1080;
const gray = new Uint8Array(SIZE * SIZE).fill(235);
const blobs = [
  [540, 430, 210, 20],
  [430, 720, 260, 45],
  [700, 760, 180, 70],
  [380, 300, 90, 110],
  [720, 330, 120, 90],
];
for (const [cx, cy, radius, tone] of blobs) {
  for (let x = cx - radius; x <= cx + radius; x++) {
    for (let y = cy - radius; y <= cy + radius; y++) {
      const distance = Math.hypot(x - cx, y - cy);
      if (distance > radius) continue;
      gray[x * SIZE + y] = Math.round(tone + (235 - tone) * (distance / radius) ** 2);
    }
  }
}

const image = { width: SIZE, height: SIZE, gray };
const cases = [
  { name: 'definition 20', settings: { contrast: 50, definition: 20, singleLine: true, strokeWidth: 1.5 } },
  { name: 'definition 55', settings: { contrast: 50, definition: 55, singleLine: true, strokeWidth: 2.89 } },
  { name: 'definition 80', settings: { contrast: 50, definition: 80, singleLine: true, strokeWidth: 2.89 } },
  { name: 'definition 55, loose lines', settings: { contrast: 50, definition: 55, singleLine: false, strokeWidth: 2.89 } },
];

const LINES = 20000;
const FRAME_BUDGET_MS = 15;
const rows = [];

for (const item of cases) {
  createTracer(image, item.settings, 1).next(new Int32Array(4), 0);
  const tracer = createTracer(image, item.settings, 2024);
  const out = new Int32Array(LINES * 4);
  const started = performance.now();
  for (let i = 0; i < LINES; i++) tracer.next(out, i * 4);
  const elapsed = performance.now() - started;
  rows.push({
    case: item.name,
    'lines per second': Math.round((LINES / elapsed) * 1000),
    'ms per line': +(elapsed / LINES).toFixed(4),
    'lines per 15 ms frame': Math.round((FRAME_BUDGET_MS / elapsed) * LINES),
  });
}

console.table(rows);
