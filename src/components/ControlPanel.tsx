import { Copy, FileCode2, FileImage, FileText, PenTool, RotateCcw } from 'lucide-react';
import { PAGES } from '../export/formats';
import type { Background } from '../export/formats';
import { useHasLines, useWorkspace, workspace } from '../state/hooks';
import { ASPECT_RATIOS, DEFAULT_SETTINGS, PRESETS, lineCount, strokeWidthPx } from '../state/settings';
import type { Settings } from '../state/settings';
import { Segmented } from './Segmented';
import { Slider } from './Slider';
import { Switch } from './Switch';

const BACKGROUND_OPTIONS: { value: Background; label: string }[] = [
  { value: 'transparent', label: 'Transparent' },
  { value: 'white', label: 'White' },
  { value: 'paper', label: 'Paper' },
];

const SCALE_OPTIONS: { value: string; label: string }[] = [
  { value: '1', label: '1×' },
  { value: '2', label: '2×' },
  { value: '4', label: '4×' },
];

const PAGE_OPTIONS = PAGES.map((page) => ({ value: page.id, label: page.name }));

export function ControlPanel() {
  const state = useWorkspace();
  const hasLines = useHasLines();
  const settings = state.settings;
  const size = state.preparedSize;
  const ready = hasLines && size !== null;

  function live<K extends keyof Settings>(key: K) {
    return (value: Settings[K]) => workspace.update(key, value, false);
  }

  function commit<K extends keyof Settings>(key: K) {
    return (value: Settings[K]) => workspace.update(key, value, true);
  }

  const framed = settings.padding > 0 || settings.aspectRatio !== '';
  const ratioLabel = ASPECT_RATIOS.find((item) => item.value === settings.aspectRatio)?.label ?? 'Original';
  const summary = [
    ratioLabel,
    settings.padding > 0 ? `${settings.padding}% padding` : null,
    settings.extend && framed ? 'extended' : null,
    settings.vignette ? 'vignette' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const page = PAGES.find((item) => item.id === state.page) ?? PAGES[0];
  const groups = [...new Set(ASPECT_RATIOS.map((item) => item.group).filter(Boolean))];

  return (
    <aside className="panel" aria-label="Controls">
      <section className="panel-section">
        <h2 className="section-title">Presets</h2>
        <div className="chips">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="chip"
              aria-pressed={state.activePreset === preset.id}
              title={preset.hint}
              data-preset={preset.id}
              onClick={() => workspace.applyPreset(preset.id)}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <h2 className="section-title">Drawing</h2>
          <button
            type="button"
            className="link-button"
            onClick={() => workspace.resetSettings()}
            disabled={state.activePreset === 'balanced' && settings.aspectRatio === '' && settings.padding === 0 && !settings.extend && !settings.vignette}
          >
            <RotateCcw size={12} aria-hidden="true" />
            Reset
          </button>
        </div>
        <Slider
          label="Lines"
          setting="lines"
          value={settings.lines}
          defaultValue={DEFAULT_SETTINGS.lines}
          format={(value) => lineCount(value).toLocaleString()}
          onInput={live('lines')}
          onCommit={commit('lines')}
        />
        <Slider
          label="Contrast"
          setting="contrast"
          value={settings.contrast}
          defaultValue={DEFAULT_SETTINGS.contrast}
          step={10}
          onInput={live('contrast')}
          onCommit={commit('contrast')}
        />
        <Slider
          label="Definition"
          setting="definition"
          value={settings.definition}
          defaultValue={DEFAULT_SETTINGS.definition}
          step={10}
          onInput={live('definition')}
          onCommit={commit('definition')}
        />
        <Switch
          label="Single line"
          hint="One continuous path, or many separate strokes"
          setting="singleLine"
          checked={settings.singleLine}
          onChange={commit('singleLine')}
        />
        <Slider
          label="Stroke width"
          setting="strokeWidth"
          value={settings.strokeWidth}
          defaultValue={DEFAULT_SETTINGS.strokeWidth}
          format={(value) => `${strokeWidthPx(value)} px`}
          onInput={live('strokeWidth')}
          onCommit={commit('strokeWidth')}
        />
      </section>

      <section className="panel-section">
        <details className="group">
          <summary className="group-summary">
            <span className="section-title">Canvas</span>
            <span className="group-note">{summary}</span>
          </summary>
          <div className="group-body">
            <div className="field">
              <div className="field-head">
                <label className="field-label" htmlFor="aspect-ratio">
                  Aspect ratio
                </label>
              </div>
              <select
                id="aspect-ratio"
                className="select"
                value={settings.aspectRatio}
                data-setting="aspectRatio"
                onChange={(event) => commit('aspectRatio')(event.currentTarget.value)}
              >
                <option value="">Original</option>
                {groups.map((group) => (
                  <optgroup key={group} label={group}>
                    {ASPECT_RATIOS.filter((item) => item.group === group).map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <Slider
              label="Padding"
              setting="padding"
              value={settings.padding}
              defaultValue={DEFAULT_SETTINGS.padding}
              max={25}
              format={(value) => `${value}%`}
              onInput={live('padding')}
              onCommit={commit('padding')}
            />
            <Switch
              label="Extend image"
              hint={framed ? 'Fill the margin with a blurred continuation' : 'Add padding or change the ratio first'}
              setting="extend"
              checked={settings.extend && framed}
              disabled={!framed}
              onChange={commit('extend')}
            />
            <Switch
              label="Vignette"
              hint="Fade the edges toward white"
              setting="vignette"
              checked={settings.vignette}
              onChange={commit('vignette')}
            />
            {settings.vignette && (
              <div className="sub-fields">
                <Slider
                  label="Distance"
                  setting="vignetteDistance"
                  value={settings.vignetteDistance}
                  defaultValue={DEFAULT_SETTINGS.vignetteDistance}
                  onInput={live('vignetteDistance')}
                  onCommit={commit('vignetteDistance')}
                />
                <Slider
                  label="Hardness"
                  setting="vignetteHardness"
                  value={settings.vignetteHardness}
                  defaultValue={DEFAULT_SETTINGS.vignetteHardness}
                  onInput={live('vignetteHardness')}
                  onCommit={commit('vignetteHardness')}
                />
                <Switch
                  label="Square"
                  setting="vignetteSquare"
                  checked={settings.vignetteSquare}
                  onChange={commit('vignetteSquare')}
                />
              </div>
            )}
          </div>
        </details>
      </section>

      <section className="panel-section">
        <h2 className="section-title">Export</h2>
        <div className="export-grid">
          <button type="button" className="export-btn" disabled={!ready} onClick={() => void workspace.exportPng()}>
            <FileImage size={18} aria-hidden="true" />
            <span>
              <strong>PNG</strong>
              <small>
                {size ? `${size.width * state.pngScale} × ${size.height * state.pngScale}` : 'image'}
              </small>
            </span>
          </button>
          <button type="button" className="export-btn" disabled={!ready} onClick={() => workspace.exportSvg()}>
            <FileCode2 size={18} aria-hidden="true" />
            <span>
              <strong>SVG</strong>
              <small>vector path</small>
            </span>
          </button>
          <button type="button" className="export-btn" disabled={!ready} onClick={() => workspace.exportTxt()}>
            <FileText size={18} aria-hidden="true" />
            <span>
              <strong>TXT</strong>
              <small>x,y rows</small>
            </span>
          </button>
          <button type="button" className="export-btn" disabled={!ready} onClick={() => workspace.exportGcode()}>
            <PenTool size={18} aria-hidden="true" />
            <span>
              <strong>G-code</strong>
              <small>{page.name}, mm</small>
            </span>
          </button>
        </div>

        <div className="field">
          <span className="field-label">Background</span>
          <Segmented
            label="Background"
            value={state.background}
            options={BACKGROUND_OPTIONS}
            onChange={(value) => workspace.setBackground(value)}
            setting="background"
          />
        </div>
        <div className="field">
          <span className="field-label">PNG size</span>
          <Segmented
            label="PNG size"
            value={String(state.pngScale)}
            options={SCALE_OPTIONS}
            onChange={(value) => workspace.setPngScale(Number(value))}
            setting="pngScale"
          />
        </div>
        <div className="field">
          <span className="field-label">G-code page</span>
          <Segmented
            label="G-code page"
            value={state.page}
            options={PAGE_OPTIONS}
            onChange={(value) => workspace.setPage(value)}
            setting="page"
          />
        </div>

        <button type="button" className="btn copy-button" disabled={!ready} onClick={() => void workspace.copySvg()}>
          <Copy size={14} aria-hidden="true" />
          Copy SVG
        </button>
      </section>

      <footer className="panel-foot">
        <p>Everything runs in this tab. Your images are never uploaded.</p>
        <p>
          Sample photographs are CC0 images from{' '}
          <a href="https://clevelandart.org" target="_blank" rel="noreferrer">
            The Cleveland Museum of Art
          </a>{' '}
          Open Access.
        </p>
        <p>
          <a href="https://github.com/shubhu121/plotline" target="_blank" rel="noreferrer">
            Source on GitHub
          </a>
        </p>
      </footer>
    </aside>
  );
}
