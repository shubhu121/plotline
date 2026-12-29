import { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { ControlPanel } from './components/ControlPanel';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { Stage } from './components/Stage';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { useWorkspace, workspace } from './state/hooks';
import { DEFAULT_SAMPLE } from './state/samples';
import type { ViewMode } from './state/workspace';

const NEXT_VIEW: Record<ViewMode, ViewMode> = { drawing: 'split', split: 'source', source: 'drawing' };

function hasFiles(event: DragEvent): boolean {
  const types = event.dataTransfer?.types;
  return types ? Array.from(types).includes('Files') : false;
}

export function App() {
  const state = useWorkspace();
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  useEffect(() => {
    void workspace.loadSample(DEFAULT_SAMPLE.id);
  }, []);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (!item.type.startsWith('image/')) continue;
        const file = item.getAsFile();
        if (!file) continue;
        event.preventDefault();
        void workspace.loadFile(file);
        return;
      }
    };

    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current += 1;
      setDragging(true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      const file = event.dataTransfer?.files?.[0];
      if (file) void workspace.loadFile(file);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const range = target instanceof HTMLInputElement && target.type === 'range';
      const typing =
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (target?.isContentEditable ?? false) ||
        (tag === 'INPUT' && !range);
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (mod && key === 'z') {
        if (typing) return;
        event.preventDefault();
        if (event.shiftKey) workspace.redo();
        else workspace.undo();
        return;
      }
      if (mod && key === 'y') {
        if (typing) return;
        event.preventDefault();
        workspace.redo();
        return;
      }
      if (mod && key === 'o') {
        event.preventDefault();
        window.dispatchEvent(new Event('plotline:open'));
        return;
      }
      if (mod || event.altKey || typing) return;

      if (key === 'o') window.dispatchEvent(new Event('plotline:open'));
      else if (key === 'v') workspace.setView(NEXT_VIEW[workspace.getState().view]);
      else if (key === 'r') workspace.redraw();
      else if (key === 't') workspace.setTheme(workspace.getState().theme === 'dark' ? 'light' : 'dark');
      else if (key === '?') workspace.setShortcutsOpen(true);
    };

    window.addEventListener('paste', onPaste);
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <div className="app">
      <TopBar />
      <Stage />
      <ControlPanel />
      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-frame">
            <Upload size={28} />
            <span>Drop the image to draw it</span>
          </div>
        </div>
      )}
      <ShortcutsDialog />
      <Toasts />
      <span className="visually-hidden" role="status" aria-live="polite">
        {state.loading ? 'Loading image.' : ''}
      </span>
    </div>
  );
}
