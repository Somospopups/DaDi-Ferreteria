"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";

/**
 * Diálogos propios estilo iOS (v26).
 * Nunca se usan los popups nativos del navegador (alert / confirm / prompt):
 * todo aparece dentro de la web, con animación de apertura, cierre y pulsado.
 */

const EXIT_MS = 190;

/** Mantiene el diálogo montado durante la animación de cierre. */
function useDialogPresence(open: boolean, exitMs = EXIT_MS) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const t = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, exitMs);
    return () => window.clearTimeout(t);
  }, [open, mounted, exitMs]);
  return { mounted, closing };
}

export function IosDialog({
  open,
  onClose,
  children,
  dismissOnBackdrop = true,
  className = "",
  testId = "ios-dialog",
  labelledBy,
}: {
  open: boolean;
  onClose?: () => void;
  children: ReactNode;
  dismissOnBackdrop?: boolean;
  className?: string;
  testId?: string;
  labelledBy?: string;
}) {
  const { mounted, closing } = useDialogPresence(open);
  const panelRef = useRef<HTMLDivElement>(null);

  // Escape = cerrar
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Foco al panel (accesibilidad) y bloqueo del scroll de fondo
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div className={`ios-layer ${closing ? "ios-layer-out" : "ios-layer-in"}`} data-state={closing ? "closing" : "open"}>
      <div
        className="ios-backdrop"
        data-testid={`${testId}-backdrop`}
        onClick={dismissOnBackdrop ? onClose : undefined}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        data-testid={testId}
        className={`ios-panel outline-none ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}

/** Alerta de confirmación estilo iOS: título, mensaje y dos botones (Cancelar / acción). */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Aceptar",
  cancelLabel = "Cancelar",
  tone = "danger",
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  return (
    <IosDialog
      open={open}
      onClose={() => {
        if (!busy) onCancel();
      }}
      dismissOnBackdrop={false}
      className="ios-alert"
      testId="ios-confirm"
      labelledBy={titleId}
    >
      <div className="px-5 pb-4 pt-5 text-center">
        <h2 id={titleId} data-testid="ios-confirm-title" className="text-[17px] font-semibold leading-snug tracking-[-0.01em] text-gray-900">
          {title}
        </h2>
        {message && (
          <div data-testid="ios-confirm-msg" className="mt-1.5 whitespace-pre-line text-[13px] leading-[1.45] text-gray-600">
            {message}
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 border-t border-black/[0.08]">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          data-testid="ios-confirm-cancel"
          className="ios-alert-btn border-r border-black/[0.08] font-semibold text-[#007aff] disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          data-testid="ios-confirm-ok"
          className={`ios-alert-btn font-semibold disabled:opacity-50 ${tone === "danger" ? "text-[#ff3b30]" : "text-[#007aff]"}`}
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : confirmLabel}
        </button>
      </div>
    </IosDialog>
  );
}

/** Modal (formularios) con el mismo marco animado estilo iOS. */
export function IosModal({
  open,
  onClose,
  children,
  className = "",
  testId = "ios-modal",
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  testId?: string;
  labelledBy?: string;
}) {
  return (
    <IosDialog open={open} onClose={onClose} dismissOnBackdrop className={`ios-sheet ${className}`} testId={testId} labelledBy={labelledBy}>
      {children}
    </IosDialog>
  );
}
