import { createTracer } from '../engine/trace';
import type { GrayImage, TraceSettings, Tracer } from '../engine/trace';
import { tracePath } from './path';

export type PlotterStatus = {
  generated: number;
  target: number;
  running: boolean;
  elapsedMs: number;
  preview: boolean;
};

const BUDGET_MS = 15;
const STATUS_INTERVAL_MS = 80;

export class Plotter {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly onStatus: (status: PlotterStatus) => void;
  private image: GrayImage | null = null;
  private tracer: Tracer | null = null;
  private settings: TraceSettings = { contrast: 50, definition: 50, singleLine: true, strokeWidth: 1 };
  private buffer = new Int32Array(4096 * 4);
  private generated = 0;
  private visible = 0;
  private wanted = 0;
  private scale = 1;
  private ink = '#17191e';
  private elapsedMs = 0;
  private startedAt = 0;
  private lastStatusAt = 0;
  private frame = 0;
  private running = false;
  private preview = false;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, onStatus: (status: PlotterStatus) => void) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
    this.canvas = canvas;
    this.ctx = ctx;
    this.onStatus = onStatus;
  }

  get count(): number {
    return this.visible;
  }

  get target(): number {
    return this.wanted;
  }

  setImage(image: GrayImage): void {
    this.cancel();
    this.image = image;
    this.tracer = null;
    this.generated = 0;
    this.visible = 0;
    this.wanted = 0;
    this.elapsedMs = 0;
    this.resize();
    this.clear();
    this.emit(true);
  }

  start(settings: TraceSettings, seed: number, target: number, preview = false): void {
    if (!this.image) return;
    this.cancel();
    this.preview = preview;
    this.settings = settings;
    this.tracer = createTracer(this.image, settings, seed);
    this.generated = 0;
    this.visible = 0;
    this.wanted = target;
    this.elapsedMs = 0;
    this.startedAt = performance.now();
    this.applyStyle();
    this.clear();
    this.pump();
  }

  setTarget(target: number): void {
    if (!this.image || !this.tracer) return;
    this.wanted = target;
    if (target <= this.generated) {
      if (target !== this.visible) {
        this.repaint(target);
        this.emit(true);
      }
      return;
    }
    if (!this.running) this.startedAt = performance.now() - this.elapsedMs;
    this.pump();
  }

  setScale(scale: number): void {
    if (this.disposed || Math.abs(scale - this.scale) < 1e-4) return;
    this.scale = scale;
    if (!this.image) return;
    this.resize();
    this.repaint(this.visible);
  }

  setInk(ink: string): void {
    if (this.disposed || ink === this.ink) return;
    this.ink = ink;
    this.applyStyle();
    if (this.image) this.repaint(this.visible);
  }

  segments(): Int32Array {
    return this.buffer.slice(0, this.visible * 4);
  }

  dispose(): void {
    this.disposed = true;
    this.cancel();
    this.tracer = null;
  }

  private cancel(): void {
    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
    this.running = false;
  }

  private pump(): void {
    if (this.disposed || this.running || !this.tracer) return;
    this.running = true;
    this.step();
  }

  private step = (): void => {
    this.frame = 0;
    const tracer = this.tracer;
    if (this.disposed || !tracer) {
      this.running = false;
      return;
    }

    const started = performance.now();
    const from = this.generated;
    while (performance.now() - started < BUDGET_MS && this.generated < this.wanted) {
      if (this.generated * 4 >= this.buffer.length) {
        const grown = new Int32Array(this.buffer.length * 2);
        grown.set(this.buffer);
        this.buffer = grown;
      }
      tracer.next(this.buffer, this.generated * 4);
      this.generated++;
    }
    this.elapsedMs = performance.now() - this.startedAt;

    if (this.generated > from) {
      if (this.visible === from) {
        tracePath(this.ctx, this.buffer, this.settings.singleLine, from, this.generated).stroke();
        this.visible = this.generated;
      } else {
        this.repaint(this.generated);
      }
    }

    const finished = this.generated >= this.wanted;
    this.emit(finished);
    if (finished) this.running = false;
    else this.frame = requestAnimationFrame(this.step);
  };

  private applyStyle(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.lineWidth = this.settings.strokeWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = this.settings.singleLine ? 'round' : 'butt';
    ctx.strokeStyle = this.ink;
  }

  private resize(): void {
    const image = this.image;
    if (!image) return;
    const width = Math.max(1, Math.round(image.width * this.scale));
    const height = Math.max(1, Math.round(image.height * this.scale));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.applyStyle();
  }

  private clear(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
  }

  private repaint(count: number): void {
    this.clear();
    if (count > 0) tracePath(this.ctx, this.buffer, this.settings.singleLine, 0, count).stroke();
    this.visible = count;
  }

  private emit(force: boolean): void {
    const now = performance.now();
    const running = this.running && this.generated < this.wanted;
    if (!force && running && now - this.lastStatusAt < STATUS_INTERVAL_MS) return;
    this.lastStatusAt = now;
    this.onStatus({
      generated: this.visible,
      target: this.wanted,
      running,
      elapsedMs: this.elapsedMs,
      preview: this.preview,
    });
  }
}
