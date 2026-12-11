import { useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type { ToastMessage } from '../types/ourtube';

interface ToastRegionProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
  regionLabel: string;
  closeLabel: string;
}

function ToastCard({
  toast,
  onDismiss,
  closeLabel,
}: {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
  closeLabel: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.setAttribute('popover', 'manual');
    if (typeof el.showPopover === 'function') {
      try {
        el.showPopover();
      } catch {
        // Fallback handled via CSS/DOM visibility
      }
    }
    return () => {
      if (typeof el.hidePopover === 'function') {
        try {
          el.hidePopover();
        } catch {
          // Ignore already hidden
        }
      }
    };
  }, [toast.id]);

  return (
    <div
      ref={ref}
      className={`toast-item ${toast.tone === 'warn' ? 'is-warn' : ''}`}
    >
      {toast.tone === 'warn' ? (
        <AlertTriangle size={16} style={{ color: 'var(--warn)', flexShrink: 0 }} />
      ) : (
        <CheckCircle2 size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
      )}
      <span style={{ flex: 1 }}>{toast.text}</span>
      {toast.actionLabel && toast.onAction && (
        <button
          type="button"
          className="btn-ghost btn-ghost-accent"
          onClick={() => {
            toast.onAction?.();
            onDismiss(toast.id);
          }}
        >
          {toast.actionLabel}
        </button>
      )}
      <button
        type="button"
        className="btn-ghost"
        onClick={() => onDismiss(toast.id)}
        aria-label={closeLabel}
      >
        <X size={14} />
      </button>
    </div>
  );
}

export function ToastRegion({
  toasts,
  onDismiss,
  regionLabel,
  closeLabel,
}: ToastRegionProps) {
  const liveRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const latest = toasts[toasts.length - 1];
    if (!latest) return;

    const docWithNotify = document as Document & {
      ariaNotify?: (text: string, options?: { priority?: 'normal' | 'high' }) => void;
    };

    const message = latest.actionLabel
      ? `${latest.text} Actions available`
      : latest.text;

    if (typeof docWithNotify.ariaNotify === 'function') {
      docWithNotify.ariaNotify(message, { priority: 'normal' });
    } else if (liveRef.current) {
      liveRef.current.textContent = message;
    }
  }, [toasts]);

  return (
    <>
      <p className="visually-hidden">Notifications</p>
      <div ref={liveRef} className="visually-hidden" aria-live="polite" />
      <div className="toast-region" role="region" aria-label={regionLabel}>
        {toasts.map((toast) => (
          <ToastCard
            key={toast.id}
            toast={toast}
            onDismiss={onDismiss}
            closeLabel={closeLabel}
          />
        ))}
      </div>
    </>
  );
}
