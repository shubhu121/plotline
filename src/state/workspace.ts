import type { GrayImage } from '../engine/trace';
import { decodeImage, grayToImageData, planeToGray, preparePlane } from '../pipeline';
import type { DecodedImage } from '../pipeline';
import { Plotter } from '../render/plotter';
import type { PlotterStatus } from '../render/plotter';
import { PAGES, downloadBlob, slug, toCoordsText, toGcode, toPngBlob, toSvg } from '../export/formats';
import type { Background, Drawing } from '../export/formats';
import { DEFAULT_SAMPLE, SAMPLES, sampleUrl } from './samples';
import {
  DEFAULT_SETTINGS,
  GENERATION_KEYS,
  LABELS,
  PRESETS,
  SOURCE_KEYS,
  lineCount,
  matchPreset,
  sanitizeSettings,
  sameSettings,
  toSourceSettings,
  toTraceSettings,
} from './settings';
import type { Settings } from './settings';

export type ViewMode = 'drawing' | 'split' | 'source';
export type SourceView = 'original' | 'prepared';
export type Theme = 'light' | 'dark';
export type Toast = { id: number; message: string; kind: 'info' | 'error' };

export type WorkspaceState = {
  settings: Settings;
  activePreset: string | null;
  imageName: string;
  imageSize: { width: number; height: number } | null;
  preparedSize: { width: number; height: number } | null;
  imageVersion: number;
  preparedVersion: number;
  seed: number;
  view: ViewMode;
  sourceView: SourceView;
  comparing: boolean;
  theme: Theme;
  background: Background;
  pngScale: number;
  page: string;
  loading: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  toasts: Toast[];
  shortcutsOpen: boolean;
};

type Entry = { settings: Settings; label: string };

const PREVIEW_LINES = 900;
const LIVE_INTERVAL_MS = 80;
const HISTORY_LIMIT = 200;
const INK_LIGHT = '#17191e';
const INK_DARK = '#e9effc';
const STORAGE_SETTINGS = 'plotline.settings.v1';
const STORAGE_THEME = 'plotline.theme';
const STORAGE_EXPORT = 'plotline.export.v1';

function readJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    return;
  }
}

function readTheme(): Theme {
  const stored = readJson(STORAGE_THEME);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function hashPlane(values: Float32Array): number {
  let hash = 0x811c9dc5;
  const step = Math.max(1, Math.floor(values.length / 8192));
  for (let i = 0; i < values.length; i += step) {
    hash ^= Math.round(values[i]) & 0xff;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash ^ values.length) >>> 0;
}

export class Workspace {
  private state: WorkspaceState;
  private readonly listeners = new Set<() => void>();
  private status: PlotterStatus = { generated: 0, target: 0, running: false, elapsedMs: 0, preview: false };
  private readonly statusListeners = new Set<() => void>();
  private source: DecodedImage | null = null;
  private gray: GrayImage | null = null;
  private preparedImage: ImageData | null = null;
  private plotter: Plotter | null = null;
  private applied: Settings | null = null;
  private past: Entry[] = [];
  private present: Entry;
  private future: Entry[] = [];
  private livePending: Settings | null = null;
  private liveTimer: number | null = null;
  private loadToken = 0;
  private toastId = 0;
  private sourceViewPinned = false;

  constructor() {
    const settings = sanitizeSettings(readJson(STORAGE_SETTINGS));
    const stored = readJson(STORAGE_EXPORT) as { background?: unknown; pngScale?: unknown; page?: unknown } | null;
    const theme = readTheme();
    this.present = { settings, label: 'Defaults' };
    this.state = {
      settings,
      activePreset: matchPreset(settings),
      imageName: '',
      imageSize: null,
      preparedSize: null,
      imageVersion: 0,
      preparedVersion: 0,
      seed: 1,
      view: 'drawing',
      sourceView: 'original',
      comparing: false,
      theme,
      background: stored?.background === 'white' || stored?.background === 'paper' ? stored.background : 'transparent',
      pngScale: stored?.pngScale === 2 || stored?.pngScale === 4 ? stored.pngScale : 1,
      page: PAGES.some((page) => page.id === stored?.page) ? (stored?.page as string) : 'a4',
      loading: true,
      canUndo: false,
      canRedo: false,
      undoLabel: null,
      redoLabel: null,
      toasts: [],
      shortcutsOpen: false,
    };
    this.applyTheme();
  }

  getState = (): WorkspaceState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getStatus = (): PlotterStatus => this.status;

  subscribeStatus = (listener: () => void): (() => void) => {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  };

  getSourceCanvas(): HTMLCanvasElement | null {
    return this.source ? this.source.canvas : null;
  }

  getPreparedImage(): ImageData | null {
    return this.preparedImage;
  }

  attachCanvas(canvas: HTMLCanvasElement, scale: number): void {
    this.plotter?.dispose();
    this.plotter = new Plotter(canvas, this.onStatus);
    this.plotter.setInk(this.state.theme === 'dark' ? INK_DARK : INK_LIGHT);
    this.plotter.setScale(scale);
    if (this.gray) {
      this.plotter.setImage(this.gray);
      this.applied = null;
      this.applyEngine(this.state.settings, false);
    }
  }

  detachCanvas(): void {
    this.plotter?.dispose();
    this.plotter = null;
  }

  setViewScale(scale: number): void {
    this.plotter?.setScale(scale);
  }

  async loadSample(id: string): Promise<void> {
    const sample = SAMPLES.find((item) => item.id === id) ?? DEFAULT_SAMPLE;
    this.setState({ loading: true });
    try {
      const response = await fetch(sampleUrl(sample));
      if (!response.ok) throw new Error(`Request failed with ${response.status}`);
      await this.load(await response.blob(), sample.name);
    } catch {
      this.setState({ loading: false });
      this.notify('The sample image could not be loaded.', 'error');
    }
  }

  async loadFile(file: File): Promise<void> {
    const looksLikeImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i.test(file.name);
    if (!looksLikeImage) {
      this.notify('That file is not an image.', 'error');
      return;
    }
    await this.load(file, file.name);
  }

  update<K extends keyof Settings>(key: K, value: Settings[K], commit: boolean): void {
    const current = this.state.settings;
    if (current[key] === value) {
      if (commit) {
        this.flushLive();
        this.applyEngine(current, false);
        this.commit(current, LABELS[key]);
      }
      return;
    }

    const next = { ...current, [key]: value };
    const patch: Partial<WorkspaceState> = { settings: next, activePreset: matchPreset(next) };
    if ((SOURCE_KEYS as readonly string[]).includes(key) && !this.sourceViewPinned) patch.sourceView = 'prepared';
    this.setState(patch);

    if (key === 'lines') {
      this.flushLive();
      this.applyEngine(next, false);
      if (commit) this.commit(next, LABELS.lines);
      return;
    }

    if (commit) {
      this.flushLive();
      this.applyEngine(next, false);
      this.commit(next, LABELS[key]);
      return;
    }

    this.scheduleLive(next);
  }

  applyPreset(id: string): void {
    const preset = PRESETS.find((item) => item.id === id);
    if (!preset) return;
    this.replaceSettings({ ...this.state.settings, ...preset.settings }, preset.name);
  }

  resetSettings(): void {
    this.replaceSettings({ ...DEFAULT_SETTINGS }, 'Defaults');
  }

  undo(): void {
    const entry = this.past.pop();
    if (!entry) return;
    this.future.unshift(this.present);
    this.present = entry;
    this.restorePresent();
  }

  redo(): void {
    const entry = this.future.shift();
    if (!entry) return;
    this.past.push(this.present);
    this.present = entry;
    this.restorePresent();
  }

  redraw(): void {
    if (!this.plotter || !this.gray) return;
    const seed = (Math.floor(Math.random() * 0x100000000) ^ this.state.seed) >>> 0;
    this.setState({ seed });
    this.flushLive();
    this.applied = null;
    this.applyEngine(this.state.settings, false);
  }

  setView(view: ViewMode): void {
    this.setState({ view, comparing: false });
  }

  setSourceView(sourceView: SourceView): void {
    this.sourceViewPinned = true;
    this.setState({ sourceView });
  }

  setComparing(comparing: boolean): void {
    if (this.state.comparing !== comparing) this.setState({ comparing });
  }

  setTheme(theme: Theme): void {
    if (theme === this.state.theme) return;
    this.setState({ theme });
    this.applyTheme();
    writeJson(STORAGE_THEME, theme);
  }

  setBackground(background: Background): void {
    this.setState({ background });
    this.persistExport();
  }

  setPngScale(pngScale: number): void {
    this.setState({ pngScale });
    this.persistExport();
  }

  setPage(page: string): void {
    this.setState({ page });
    this.persistExport();
  }

  setShortcutsOpen(shortcutsOpen: boolean): void {
    this.setState({ shortcutsOpen });
  }

  dismissToast(id: number): void {
    this.setState({ toasts: this.state.toasts.filter((toast) => toast.id !== id) });
  }

  notify(message: string, kind: 'info' | 'error' = 'info'): void {
    const id = ++this.toastId;
    this.setState({ toasts: [...this.state.toasts.slice(-2), { id, message, kind }] });
    window.setTimeout(() => this.dismissToast(id), kind === 'error' ? 5000 : 2600);
  }

  async exportPng(): Promise<void> {
    const drawing = this.drawing();
    if (!drawing) return;
    try {
      const blob = await toPngBlob(drawing, this.state.background, this.state.pngScale);
      downloadBlob(blob, `${this.fileStem()}.png`);
    } catch {
      this.notify('The PNG could not be exported.', 'error');
    }
  }

  exportSvg(): void {
    const drawing = this.drawing();
    if (!drawing) return;
    const svg = toSvg(drawing, this.state.background, `Plotline drawing of ${this.state.imageName}`);
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${this.fileStem()}.svg`);
  }

  exportTxt(): void {
    const drawing = this.drawing();
    if (!drawing) return;
    const text = toCoordsText(drawing);
    const name = `plotline-${slug(this.state.imageName) || 'drawing'}-${drawing.width}x${drawing.height}.txt`;
    downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), name);
  }

  exportGcode(): void {
    const drawing = this.drawing();
    if (!drawing) return;
    const page = PAGES.find((item) => item.id === this.state.page) ?? PAGES[0];
    const gcode = toGcode(drawing, page, `Plotline drawing of ${this.state.imageName}`);
    downloadBlob(new Blob([gcode], { type: 'text/plain;charset=utf-8' }), `${this.fileStem()}.gcode`);
  }

  async copySvg(): Promise<void> {
    const drawing = this.drawing();
    if (!drawing) return;
    try {
      await navigator.clipboard.writeText(toSvg(drawing, this.state.background, `Plotline drawing of ${this.state.imageName}`));
      this.notify('SVG copied to the clipboard.');
    } catch {
      this.notify('The clipboard is not available in this browser.', 'error');
    }
  }

  private setState(patch: Partial<WorkspaceState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private onStatus = (status: PlotterStatus): void => {
    this.status = status;
    this.statusListeners.forEach((listener) => listener());
  };

  private applyTheme(): void {
    document.documentElement.dataset.theme = this.state.theme;
    this.plotter?.setInk(this.state.theme === 'dark' ? INK_DARK : INK_LIGHT);
  }

  private persistExport(): void {
    writeJson(STORAGE_EXPORT, {
      background: this.state.background,
      pngScale: this.state.pngScale,
      page: this.state.page,
    });
  }

  private async load(blob: Blob, name: string): Promise<void> {
    const token = ++this.loadToken;
    this.setState({ loading: true });
    try {
      const decoded = await decodeImage(blob, name);
      if (token !== this.loadToken) return;
      this.source = decoded;
      this.sourceViewPinned = false;
      this.setState({
        loading: false,
        imageName: name,
        imageSize: { width: decoded.plane.width, height: decoded.plane.height },
        imageVersion: this.state.imageVersion + 1,
        seed: hashPlane(decoded.plane.l),
        sourceView: 'original',
      });
      this.flushLive();
      this.applied = null;
      this.applyEngine(this.state.settings, false);
    } catch {
      if (token !== this.loadToken) return;
      this.setState({ loading: false });
      this.notify('That image could not be read.', 'error');
    }
  }

  private replaceSettings(next: Settings, label: string): void {
    this.setState({ settings: next, activePreset: matchPreset(next) });
    this.flushLive();
    this.applyEngine(next, false);
    this.commit(next, label);
  }

  private restorePresent(): void {
    const { settings, label } = this.present;
    this.setState({
      settings,
      activePreset: matchPreset(settings),
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      undoLabel: this.past.length ? label : null,
      redoLabel: this.future.length ? this.future[0].label : null,
    });
    this.flushLive();
    this.applyEngine(settings, false);
    writeJson(STORAGE_SETTINGS, settings);
  }

  private commit(next: Settings, label: string): void {
    if (sameSettings(next, this.present.settings)) return;
    this.past.push(this.present);
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.present = { settings: next, label };
    this.future = [];
    this.setState({
      canUndo: true,
      canRedo: false,
      undoLabel: label,
      redoLabel: null,
    });
    writeJson(STORAGE_SETTINGS, next);
  }

  private scheduleLive(next: Settings): void {
    this.livePending = next;
    if (this.liveTimer !== null) return;
    this.runLive();
    this.liveTimer = window.setTimeout(this.onLiveTick, LIVE_INTERVAL_MS);
  }

  private runLive(): void {
    const next = this.livePending;
    this.livePending = null;
    if (next) this.applyEngine(next, true);
  }

  private onLiveTick = (): void => {
    this.liveTimer = null;
    if (!this.livePending) return;
    this.runLive();
    this.liveTimer = window.setTimeout(this.onLiveTick, LIVE_INTERVAL_MS);
  };

  private flushLive(): void {
    if (this.liveTimer !== null) {
      window.clearTimeout(this.liveTimer);
      this.liveTimer = null;
    }
    if (this.livePending) {
      const next = this.livePending;
      this.livePending = null;
      this.applyEngine(next, true);
    }
  }

  private applyEngine(next: Settings, preview: boolean): void {
    const previous = this.applied;
    this.applied = next;
    if (!this.plotter || !this.source) return;

    const target = preview ? Math.min(lineCount(next.lines), PREVIEW_LINES) : lineCount(next.lines);
    const sourceChanged = previous === null || SOURCE_KEYS.some((key) => previous[key] !== next[key]);
    const generationChanged = previous === null || GENERATION_KEYS.some((key) => previous[key] !== next[key]);

    if (sourceChanged) {
      this.gray = planeToGray(preparePlane(this.source.plane, toSourceSettings(next)));
      this.preparedImage = grayToImageData(this.gray);
      this.plotter.setImage(this.gray);
      this.setState({
        preparedSize: { width: this.gray.width, height: this.gray.height },
        preparedVersion: this.state.preparedVersion + 1,
      });
      this.plotter.start(toTraceSettings(next), this.state.seed, target, preview);
      return;
    }

    if (generationChanged) {
      this.plotter.start(toTraceSettings(next), this.state.seed, target, preview);
      return;
    }

    if (target !== this.plotter.target) this.plotter.setTarget(target);
  }

  private drawing(): Drawing | null {
    if (!this.plotter || !this.gray) return null;
    const trace = toTraceSettings(this.state.settings);
    return {
      segments: this.plotter.segments(),
      count: this.plotter.count,
      width: this.gray.width,
      height: this.gray.height,
      singleLine: trace.singleLine,
      strokeWidth: trace.strokeWidth,
    };
  }

  private fileStem(): string {
    const name = slug(this.state.imageName) || 'drawing';
    return `plotline-${name}-${this.plotter?.count ?? 0}-lines`;
  }
}
