import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { Columns2, Eye, Image as ImageIcon, Maximize2, PenTool, ZoomIn, ZoomOut } from 'lucide-react';
import { usePlotterStatus, useWorkspace, workspace } from '../state/hooks';
import type { SourceView, ViewMode } from '../state/workspace';
import { Segmented } from './Segmented';

const MAX_ZOOM = 8;
const MAX_BACKING_SCALE = 2;
const MIN_BACKING_SCALE = 0.2;
const EDGE = 24;

type Point = { x: number; y: number };
type Layout = { stageW: number; fitW: number; fitH: number; top: number; availH: number };

const VIEW_OPTIONS: { value: ViewMode; label: string; icon: React.ReactNode }[] = [
  { value: 'drawing', label: 'Drawing', icon: <PenTool size={13} aria-hidden="true" /> },
  { value: 'split', label: 'Split', icon: <Columns2 size={13} aria-hidden="true" /> },
  { value: 'source', label: 'Source', icon: <ImageIcon size={13} aria-hidden="true" /> },
];

const SOURCE_OPTIONS: { value: SourceView; label: string }[] = [
  { value: 'original', label: 'Original' },
  { value: 'prepared', label: 'As drawn' },
];

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function clampPan(pan: Point, zoom: number, layout: Layout): Point {
  const width = layout.fitW * zoom;
  const height = layout.fitH * zoom;
  const x = width <= layout.stageW - EDGE * 2 ? 0 : clamp(pan.x, layout.stageW - width - EDGE, EDGE);
  const y = height <= layout.availH - EDGE * 2 ? 0 : clamp(pan.y, layout.availH - height - EDGE, EDGE);
  return { x, y };
}

function StatusBar({ loading, width, height }: { loading: boolean; width: number; height: number }) {
  const status = usePlotterStatus();
  const done = !status.running && status.generated > 0 && status.generated === status.target;
  return (
    <div className="stage-status">
      <span className={`status-dot${status.running ? ' is-running' : ''}`} aria-hidden="true" />
      {loading ? (
        <span>Loading image…</span>
      ) : (
        <>
          <span>
            <strong>{status.generated.toLocaleString()}</strong> {status.generated === 1 ? 'line' : 'lines'}
          </span>
          {status.running && (
            <span className="status-dim">
              {status.preview ? 'preview' : `of ${status.target.toLocaleString()}`}
            </span>
          )}
          <span className="status-dim">
            {width} × {height}
          </span>
          {done && <span className="status-dim">{(status.elapsedMs / 1000).toFixed(2)} s</span>}
        </>
      )}
    </div>
  );
}

function ProgressBar() {
  const status = usePlotterStatus();
  const progress = status.target > 0 ? clamp(status.generated / status.target, 0, 1) : 0;
  return (
    <div className="stage-progress" aria-hidden="true">
      <i style={{ transform: `scaleX(${progress})`, opacity: status.running ? 1 : 0 }} />
    </div>
  );
}

function Announcer() {
  const status = usePlotterStatus();
  const done = !status.running && status.generated > 0 && status.generated === status.target;
  return (
    <span className="visually-hidden" role="status" aria-live="polite">
      {done ? `Drawing complete: ${status.generated} lines.` : ''}
    </span>
  );
}

export function Stage() {

  const state = useWorkspace();
  const stageRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const drawRef = useRef<HTMLCanvasElement>(null);
  const originalRef = useRef<HTMLCanvasElement>(null);
  const preparedRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [dpr, setDpr] = useState(() => window.devicePixelRatio || 1);
  const [split, setSplit] = useState(0.5);
  const [, force] = useReducer((count: number) => count + 1, 0);
  const view = useRef({ zoom: 1, pan: { x: 0, y: 0 } as Point });
  const layoutRef = useRef<Layout>({ stageW: 0, fitW: 0, fitH: 0, top: 0, availH: 0 });
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const splitDragging = useRef(false);
  const appliedScale = useRef(0);

  const size = state.preparedSize ?? { width: 1080, height: 1080 };
  const compact = window.matchMedia('(max-width: 1023px)').matches;
  const pad = compact ? 14 : 28;
  const top = compact
    ? state.view === 'drawing'
      ? 52
      : 92
    : state.view === 'drawing' || window.innerWidth >= 1200
      ? 64
      : 104;
  const bottom = compact ? 40 : 52;
  const availW = Math.max(60, box.width - pad * 2);
  const availH = Math.max(60, box.height - top - bottom);
  const fit = Math.min(availW / size.width, availH / size.height);
  const layout: Layout = { stageW: box.width, fitW: size.width * fit, fitH: size.height * fit, top, availH };
  layoutRef.current = layout;

  const displayScale = fit * view.current.zoom;
  const backingScale = clamp(Math.round(displayScale * dpr * 50) / 50, MIN_BACKING_SCALE, MAX_BACKING_SCALE);
  const initialScale = useRef<number | null>(null);
  if (initialScale.current === null) initialScale.current = backingScale;

  const zoomTo = useCallback((requested: number, clientX?: number, clientY?: number) => {
    const current = view.current;
    const frame = layoutRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    const next = clamp(requested, 1, MAX_ZOOM);
    const px = clientX !== undefined && rect ? clientX - rect.left : frame.stageW / 2;
    const py = clientY !== undefined && rect ? clientY - rect.top : frame.top + frame.availH / 2;
    const originX = (frame.stageW - frame.fitW * current.zoom) / 2 + current.pan.x;
    const originY = frame.top + (frame.availH - frame.fitH * current.zoom) / 2 + current.pan.y;
    const sheetX = (px - originX) / current.zoom;
    const sheetY = (py - originY) / current.zoom;
    const panX = px - sheetX * next - (frame.stageW - frame.fitW * next) / 2;
    const panY = py - sheetY * next - frame.top - (frame.availH - frame.fitH * next) / 2;
    current.zoom = next;
    current.pan = clampPan({ x: panX, y: panY }, next, frame);
    force();
  }, []);

  const fitView = useCallback(() => {
    view.current.zoom = 1;
    view.current.pan = { x: 0, y: 0 };
    force();
  }, []);

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const measure = () => setBox({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    const media = window.matchMedia('(max-width: 1023px)');
    const onDpr = () => setDpr(window.devicePixelRatio || 1);
    media.addEventListener('change', measure);
    window.addEventListener('resize', onDpr);
    return () => {
      observer.disconnect();
      media.removeEventListener('change', measure);
      window.removeEventListener('resize', onDpr);
    };
  }, []);

  useEffect(() => {
    fitView();
  }, [size.width, size.height, fitView]);

  useLayoutEffect(() => {
    const canvas = drawRef.current;
    if (!canvas) return;
    workspace.attachCanvas(canvas, initialScale.current ?? 1);
    return () => workspace.detachCanvas();
  }, []);

  useEffect(() => {
    if (backingScale === appliedScale.current) return;
    const immediate = appliedScale.current === 0 || view.current.zoom === 1;
    const timer = window.setTimeout(
      () => {
        appliedScale.current = backingScale;
        workspace.setViewScale(backingScale);
      },
      immediate ? 0 : 90,
    );
    return () => window.clearTimeout(timer);
  }, [backingScale]);

  useEffect(() => {
    const original = originalRef.current;
    const source = workspace.getSourceCanvas();
    if (!original || !source) return;
    original.width = source.width;
    original.height = source.height;
    original.getContext('2d')?.drawImage(source, 0, 0);
  }, [state.imageVersion]);

  useEffect(() => {
    const prepared = preparedRef.current;
    const image = workspace.getPreparedImage();
    if (!prepared || !image) return;
    if (prepared.width !== image.width) prepared.width = image.width;
    if (prepared.height !== image.height) prepared.height = image.height;
    prepared.getContext('2d')?.putImageData(image, 0, 0);
  }, [state.preparedVersion]);

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const overSheet = sheetRef.current?.contains(event.target as Node) ?? false;
      if (!event.ctrlKey && !event.metaKey && !overSheet) return;
      event.preventDefault();
      const delta = event.deltaMode === 1 ? event.deltaY * 32 : event.deltaY;
      zoomTo(view.current.zoom * Math.exp(-delta * 0.0016), event.clientX, event.clientY);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [zoomTo]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const range = target instanceof HTMLInputElement && target.type === 'range';
      const typing =
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (target?.isContentEditable ?? false) ||
        (tag === 'INPUT' && !range);
      if (typing) return;

      if (event.key === '=' || event.key === '+') {
        event.preventDefault();
        zoomTo(view.current.zoom * 1.25);
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        zoomTo(view.current.zoom / 1.25);
      } else if (event.key === '0') {
        event.preventDefault();
        fitView();
      } else if (event.key === ' ' && (tag === undefined || tag === 'BODY' || tag === 'DIV')) {
        event.preventDefault();
        workspace.setComparing(true);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === ' ') workspace.setComparing(false);
    };
    const onBlur = () => workspace.setComparing(false);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [zoomTo, fitView]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button, [data-no-pan]')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: view.current.zoom };
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.current.size === 1) {
      if (view.current.zoom <= 1) return;
      view.current.pan = clampPan(
        { x: view.current.pan.x + dx, y: view.current.pan.y + dy },
        view.current.zoom,
        layoutRef.current,
      );
      force();
      return;
    }

    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      zoomTo(pinch.current.zoom * (distance / pinch.current.distance), (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    pinch.current = null;
  };

  const onSplitDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    splitDragging.current = true;
  };

  const onSplitMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!splitDragging.current) return;
    const rect = sheetRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    setSplit(clamp((event.clientX - rect.left) / rect.width, 0.02, 0.98));
  };

  const onSplitUp = () => {
    splitDragging.current = false;
  };

  const onSplitKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.key === 'ArrowLeft' ? -0.02 : 0.02;
    setSplit((value) => clamp(value + step, 0.02, 0.98));
  };

  const { zoom, pan } = view.current;
  const sheetW = layout.fitW * zoom;
  const sheetH = layout.fitH * zoom;
  const sheetX = (layout.stageW - sheetW) / 2 + pan.x;
  const sheetY = layout.top + (layout.availH - sheetH) / 2 + pan.y;
  const sourceVisible = state.view !== 'drawing' || state.comparing;
  const showDrawing = state.view !== 'source' && !state.comparing;

  const sheetStyle: CSSProperties = {
    width: layout.fitW,
    height: layout.fitH,
    transform: `translate(${sheetX}px, ${sheetY}px) scale(${zoom})`,
  };

  return (
    <section
      className="stage"
      ref={stageRef}
      aria-label="Drawing"
      data-zoomed={zoom > 1}
      style={{ touchAction: zoom > 1 ? 'none' : 'pan-y' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div className="stage-toolbar stage-toolbar-start">
        <Segmented
          label="View"
          value={state.view}
          options={VIEW_OPTIONS}
          onChange={(value) => workspace.setView(value)}
          setting="view"
        />
        {state.view !== 'drawing' && (
          <Segmented
            label="Source"
            value={state.sourceView}
            options={SOURCE_OPTIONS}
            onChange={(value) => workspace.setSourceView(value)}
            setting="source-view"
          />
        )}
      </div>

      <div className="stage-toolbar stage-toolbar-end">
        {state.view === 'drawing' && (
          <button
            type="button"
            className={`chip-button${state.comparing ? ' is-active' : ''}`}
            aria-pressed={state.comparing}
            title="Hold to compare with the source (Space)"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              workspace.setComparing(true);
            }}
            onPointerUp={() => workspace.setComparing(false)}
            onPointerCancel={() => workspace.setComparing(false)}
            onLostPointerCapture={() => workspace.setComparing(false)}
            onKeyDown={(event) => {
              if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault();
                workspace.setComparing(true);
              }
            }}
            onKeyUp={(event) => {
              if (event.key === ' ' || event.key === 'Enter') workspace.setComparing(false);
            }}
            onBlur={() => workspace.setComparing(false)}
          >
            <Eye size={14} aria-hidden="true" />
            <span>Compare</span>
          </button>
        )}
        <div className="zoom" role="group" aria-label="Zoom">
          <button
            type="button"
            className="zoom-btn"
            onClick={() => zoomTo(view.current.zoom / 1.25)}
            aria-label="Zoom out"
            title="Zoom out (−)"
          >
            <ZoomOut size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="zoom-readout"
            data-action="zoom-100"
            onClick={() => zoomTo(layoutRef.current.fitW > 0 ? size.width / layoutRef.current.fitW : 1)}
            aria-label="Zoom to 100%"
            title="Zoom to 100%"
          >
            {Math.round(displayScale * 100)}%
          </button>
          <button
            type="button"
            className="zoom-btn"
            onClick={() => zoomTo(view.current.zoom * 1.25)}
            aria-label="Zoom in"
            title="Zoom in (+)"
          >
            <ZoomIn size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="zoom-btn"
            data-action="zoom-fit"
            onClick={fitView}
            aria-label="Fit to view"
            title="Fit to view (0)"
          >
            <Maximize2 size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="sheet"
        ref={sheetRef}
        style={sheetStyle}
        onDoubleClick={(event) => {
          if (view.current.zoom > 1.01) fitView();
          else zoomTo(2.5, event.clientX, event.clientY);
        }}
      >
        <span className="mark mark-tl" aria-hidden="true" />
        <span className="mark mark-tr" aria-hidden="true" />
        <span className="mark mark-bl" aria-hidden="true" />
        <span className="mark mark-br" aria-hidden="true" />
        <canvas
          ref={originalRef}
          className="source"
          style={{
            visibility: sourceVisible && state.sourceView === 'original' ? 'visible' : 'hidden',
            clipPath: state.view === 'split' ? `inset(0 ${(1 - split) * 100}% 0 0)` : undefined,
          }}
        />
        <canvas
          ref={preparedRef}
          className="source"
          style={{
            visibility: sourceVisible && state.sourceView === 'prepared' ? 'visible' : 'hidden',
            clipPath: state.view === 'split' ? `inset(0 ${(1 - split) * 100}% 0 0)` : undefined,
          }}
        />
        <canvas
          id="draw"
          ref={drawRef}
          className="drawing"
          style={{
            visibility: showDrawing ? 'visible' : 'hidden',
            clipPath: state.view === 'split' ? `inset(0 0 0 ${split * 100}%)` : undefined,
          }}
        />
        {state.view === 'split' && (
          <>
            <span className="split-line" style={{ left: `${split * 100}%` }} aria-hidden="true" />
            <div
              className="split-handle"
              data-no-pan
              role="separator"
              aria-orientation="vertical"
              aria-label="Compare source and drawing"
              aria-valuemin={2}
              aria-valuemax={98}
              aria-valuenow={Math.round(split * 100)}
              tabIndex={0}
              style={{ left: `${split * 100}%` }}
              onPointerDown={onSplitDown}
              onPointerMove={onSplitMove}
              onPointerUp={onSplitUp}
              onPointerCancel={onSplitUp}
              onKeyDown={onSplitKey}
            >
              <Columns2 size={15} aria-hidden="true" />
            </div>
          </>
        )}
      </div>

      <StatusBar loading={state.loading} width={size.width} height={size.height} />
      <ProgressBar />
      <Announcer />
    </section>
  );
}
