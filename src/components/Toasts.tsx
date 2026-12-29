import { useWorkspace, workspace } from '../state/hooks';

export function Toasts() {
  const { toasts } = useWorkspace();
  if (toasts.length === 0) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast${toast.kind === 'error' ? ' is-error' : ''}`}>
          {toast.message}
          <button type="button" onClick={() => workspace.dismissToast(toast.id)} aria-label="Dismiss">
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
