import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, CircleHelp, Image as ImageIcon, Moon, Redo2, Sun, Undo2, Upload } from 'lucide-react';
import { useWorkspace, workspace } from '../state/hooks';
import { SAMPLES, sampleUrl } from '../state/samples';
import { Logo } from './Logo';

export function TopBar() {
  const state = useWorkspace();
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const open = () => fileRef.current?.click();
    window.addEventListener('plotline:open', open);
    return () => window.removeEventListener('plotline:open', open);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const nextTheme = state.theme === 'dark' ? 'light' : 'dark';

  return (
    <header className="topbar">
      <div className="brand">
        <Logo />
        <span className="brand-name">Plotline</span>
      </div>

      <div className="file" title={state.imageName}>
        <span className="file-name">{state.imageName || 'Loading…'}</span>
        {state.imageSize && (
          <span className="file-meta">
            {state.imageSize.width} × {state.imageSize.height}
          </span>
        )}
      </div>

      <div className="topbar-actions">
        <input
          ref={fileRef}
          className="visually-hidden"
          type="file"
          accept="image/*"
          aria-label="Open an image"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) void workspace.loadFile(file);
            event.currentTarget.value = '';
          }}
        />
        <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()}>
          <Upload size={15} aria-hidden="true" />
          <span className="btn-label">Open image</span>
        </button>

        <div className="menu" ref={menuRef}>
          <button
            type="button"
            className="btn"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <ImageIcon size={15} aria-hidden="true" />
            <span className="btn-label">Samples</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          {menuOpen && (
            <div className="menu-pop" role="menu">
              {SAMPLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  role="menuitem"
                  className="menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    void workspace.loadSample(sample.id);
                  }}
                >
                  <img src={sampleUrl(sample)} alt="" loading="lazy" />
                  <span className="menu-item-text">
                    <strong>{sample.name}</strong>
                    <small>{sample.credit}</small>
                  </span>
                  {state.imageName === sample.name && <Check size={14} aria-hidden="true" />}
                </button>
              ))}
            </div>
          )}
        </div>

        <span className="topbar-sep" aria-hidden="true" />

        <button
          type="button"
          className="btn icon-btn"
          onClick={() => workspace.undo()}
          disabled={!state.canUndo}
          aria-label={state.undoLabel ? `Undo ${state.undoLabel}` : 'Undo'}
          title={state.undoLabel ? `Undo ${state.undoLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)'}
        >
          <Undo2 size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="btn icon-btn"
          onClick={() => workspace.redo()}
          disabled={!state.canRedo}
          aria-label={state.redoLabel ? `Redo ${state.redoLabel}` : 'Redo'}
          title={state.redoLabel ? `Redo ${state.redoLabel} (Ctrl+Shift+Z)` : 'Redo (Ctrl+Shift+Z)'}
        >
          <Redo2 size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="btn icon-btn"
          onClick={() => workspace.setTheme(nextTheme)}
          aria-label={`Switch to ${nextTheme} theme`}
          title={`Switch to ${nextTheme} theme (T)`}
        >
          {state.theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="btn icon-btn"
          onClick={() => workspace.setShortcutsOpen(true)}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
        >
          <CircleHelp size={16} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
