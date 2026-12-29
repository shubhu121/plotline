import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useWorkspace, workspace } from '../state/hooks';

const SHORTCUTS: [string, string][] = [
  ['O', 'Open an image'],
  ['Ctrl / ⌘ + V', 'Paste an image'],
  ['V', 'Cycle drawing, split and source view'],
  ['Space (hold)', 'Compare with the source'],
  ['+ / − / 0', 'Zoom in, zoom out, fit'],
  ['R', 'Redraw with a new seed'],
  ['Ctrl / ⌘ + Z', 'Undo'],
  ['Ctrl / ⌘ + Shift + Z', 'Redo'],
  ['T', 'Toggle the theme'],
  ['?', 'Show this list'],
];

export function ShortcutsDialog() {
  const { shortcutsOpen } = useWorkspace();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (shortcutsOpen && !dialog.open) dialog.showModal();
    if (!shortcutsOpen && dialog.open) dialog.close();
  }, [shortcutsOpen]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="shortcuts-title"
      onClose={() => workspace.setShortcutsOpen(false)}
      onClick={(event) => {
        if (event.target === event.currentTarget) workspace.setShortcutsOpen(false);
      }}
    >
      <div className="dialog-head">
        <h2 id="shortcuts-title">Keyboard shortcuts</h2>
        <button
          type="button"
          className="btn icon-btn"
          onClick={() => workspace.setShortcutsOpen(false)}
          aria-label="Close"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <dl className="shortcuts">
        {SHORTCUTS.map(([keys, description]) => (
          <div key={keys}>
            <dt>{keys}</dt>
            <dd>{description}</dd>
          </div>
        ))}
      </dl>
      <p className="dialog-note">Drop an image anywhere on the page to open it.</p>
    </dialog>
  );
}
