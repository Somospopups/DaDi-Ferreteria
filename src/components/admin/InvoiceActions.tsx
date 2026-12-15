"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import ComprobanteShare from "./ComprobanteShare";
import { emitCreditNoteAction } from "@/lib/actions/customers";

/** Botonera + acción de anular con NC electrónica, para la página de una factura */
export default function InvoiceActions({
  invoiceId, userId, codigo, pdfUrl, phone, email, mensaje,
  emitida, anuladaPor,
}: {
  invoiceId: number; userId: number; codigo: string; pdfUrl: string;
  phone: string | null; email: string; mensaje: string;
  emitida: boolean; anuladaPor: string | null;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; detalle?: string[] } | null>(null);

  function anular() {
    setErr(null);
    setBusy(true);
    startTransition(async () => {
      const res = await emitCreditNoteAction(userId, invoiceId);
      setBusy(false);
      if (!res.ok) {
        setErr({ text: res.error, detalle: res.detalle });
        return;
      }
      router.push(`/admin/clientes/${userId}/notas-credito/${res.id}`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <ComprobanteShare
        kind="factura"
        id={invoiceId}
        userId={userId}
        codigo={codigo}
        pdfUrl={pdfUrl}
        phone={phone}
        email={email}
        mensaje={mensaje}
        puedeAnular={emitida && !anuladaPor}
        onAnular={anular}
        anularBusy={busy}
      />
      {anuladaPor && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
          Esta factura está ANULADA por la nota de crédito {anuladaPor}.
        </p>
      )}
      {err && (
        <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          <p className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{err.text}{err.detalle && err.detalle.length ? " — " + err.detalle.join(" · ") : ""}</span>
          </p>
        </div>
      )}
      {busy && (
        <p className="flex items-center gap-1.5 text-xs text-gray-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Emitiendo la nota de crédito en ARCA… puede tardar unos segundos.
        </p>
      )}
    </div>
  );
}
