"use client";

import { useState, useTransition } from "react";
import { FileDown, Printer, Share2, MessageCircle, Mail, Link2, Check, Loader2, X, AlertCircle, ReceiptText, Ban } from "lucide-react";
import { shareInvoiceAction, shareCreditNoteAction } from "@/lib/actions/customers";

/**
 * Botonera de un comprobante (factura o NC):
 * PDF (A4), ticket 80mm, imprimir, compartir por WhatsApp / correo / copiar link,
 * y (si es factura emitida) anular con Nota de Crédito electrónica.
 */
export default function ComprobanteShare({
  kind, id, userId, codigo, pdfUrl,
  /** Datos para armar el link público */
  phone, email,
  mensaje, // mensaje base para WhatsApp (sin el link)
  puedeAnular = false,
  onAnular,
  anularBusy = false,
}: {
  kind: "factura" | "nota_credito";
  id: number;
  userId: number;
  codigo: string;
  pdfUrl: string;
  phone?: string | null;
  email?: string | null;
  mensaje: string;
  puedeAnular?: boolean;
  onAnular?: () => void;
  anularBusy?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [token, setToken] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [confirmAnular, setConfirmAnular] = useState(false);

  const base = typeof window !== "undefined" ? window.location.origin : "";
  const link = token ? `${base}/comprobante/${token}` : null;

  function asegurarLink(): Promise<string | null> {
    if (link) return Promise.resolve(link);
    return new Promise((resolve) => {
      startTransition(async () => {
        const res = kind === "factura" ? await shareInvoiceAction(userId, id) : await shareCreditNoteAction(userId, id);
        if (!res.ok || !res.token) {
          setMsg({ tone: "err", text: res.error ?? "No se pudo generar el link." });
          resolve(null);
          return;
        }
        const l = `${base}/comprobante/${res.token}`;
        setToken(res.token);
        resolve(l);
      });
    });
  }

  async function abrir(accion: "wa" | "mail" | "copiar") {
    setMsg(null);
    const l = await asegurarLink();
    if (!l) return;
    const texto = `${mensaje} ${l}`;
    if (accion === "wa") {
      const d = (phone ?? "").replace(/\D/g, "");
      if (d.length < 8) { setMsg({ tone: "err", text: "El cliente no tiene teléfono cargado." }); return; }
      const num = d.startsWith("54") ? d : "54" + d;
      window.open(`https://wa.me/${num}?text=${encodeURIComponent(texto)}`, "_blank");
    } else if (accion === "mail") {
      if (!email) { setMsg({ tone: "err", text: "El cliente no tiene correo cargado." }); return; }
      window.location.href = `mailto:${email}?subject=${encodeURIComponent(`Comprobante ${codigo} — DA-DI Ferretería`)}&body=${encodeURIComponent(texto)}`;
    } else {
      try {
        await navigator.clipboard.writeText(l);
        setMsg({ tone: "ok", text: "Link copiado ✓" });
        window.setTimeout(() => setMsg(null), 2000);
      } catch {
        setMsg({ tone: "err", text: l });
      }
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <a href={pdfUrl} target="_blank" rel="noreferrer" className="btn-primary gap-1.5 px-3 py-2 text-xs">
          <FileDown className="h-3.5 w-3.5" /> PDF
        </a>
        <a href={`${pdfUrl}?formato=ticket`} target="_blank" rel="noreferrer" title="Ticket para impresora térmica de 80 mm" className="btn gap-1.5 border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">
          <ReceiptText className="h-3.5 w-3.5" /> Ticket 80mm
        </a>
        <button onClick={() => window.print()} className="btn gap-1.5 border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">
          <Printer className="h-3.5 w-3.5" /> Imprimir
        </button>
        <button
          onClick={() => setOpen((v) => !v)}
          className="btn gap-1.5 bg-[#25d366] px-3 py-2 text-xs font-bold text-white hover:brightness-95"
        >
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Share2 className="h-3.5 w-3.5" />} Compartir…
        </button>
        {puedeAnular && !confirmAnular && (
          <button onClick={() => setConfirmAnular(true)} className="btn gap-1.5 border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:border-rose-400">
            <Ban className="h-3.5 w-3.5" /> Anular con NC
          </button>
        )}
      </div>

      {open && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-bone/70 p-2.5">
          <button onClick={() => abrir("wa")} className="inline-flex items-center gap-1.5 rounded-full bg-[#25d366] px-3 py-1.5 text-xs font-bold text-white hover:brightness-95">
            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
          </button>
          <button onClick={() => abrir("mail")} className="inline-flex items-center gap-1.5 rounded-full bg-navy px-3 py-1.5 text-xs font-bold text-yellow hover:bg-black">
            <Mail className="h-3.5 w-3.5" /> Correo
          </button>
          <button onClick={() => abrir("copiar")} className="inline-flex items-center gap-1.5 rounded-full border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">
            <Link2 className="h-3.5 w-3.5" /> Copiar link
          </button>
          {link && (
            <code className="max-w-full truncate rounded bg-white px-2 py-1 text-[10px] text-gray-500">{link}</code>
          )}
          <button onClick={() => setOpen(false)} className="ml-auto rounded p-1 text-gray-400 hover:bg-gray-100" title="Cerrar">
            <X className="h-3.5 w-3.5" />
          </button>
          <p className="w-full text-[11px] text-gray-500">
            Se comparte un link privado con la vista online del comprobante (y botón para bajar el PDF). No requiere que el cliente inicie sesión.
          </p>
        </div>
      )}

      {confirmAnular && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-semibold text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          Se va a emitir en ARCA una <b>Nota de Crédito</b> que anula esta factura. ¿Confirmás?
          <button
            onClick={() => { setConfirmAnular(false); onAnular?.(); }}
            disabled={anularBusy}
            className="rounded bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {anularBusy ? "Emitiendo…" : "Sí, anular en ARCA"}
          </button>
          <button onClick={() => setConfirmAnular(false)} className="rounded border border-gray-300 bg-white px-2.5 py-1 font-bold text-gray-600">
            No
          </button>
        </div>
      )}

      {msg && (
        <p className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${msg.tone === "ok" ? "bg-brand-light text-brand-dark" : "bg-rose-50 text-rose-700"}`}>
          {msg.tone === "ok" ? <Check className="mr-1 inline h-3 w-3" /> : null}
          {msg.text}
        </p>
      )}
    </div>
  );
}
