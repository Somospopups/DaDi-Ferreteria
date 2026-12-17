"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { createExpenseReportAction } from "@/lib/actions/expenses";
import InvoiceSheet from "./InvoiceSheet";

/**
 * Nueva rendición (v45): la planilla arma la cabecera fiscal, el detalle de
 * ítems y el cuadre al centavo. El formulario solo envía y muestra el estado.
 */
export default function ExpenseReportForm({ initialDate }: { initialDate: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);
    const form = event.currentTarget;

    // nada de mandar a medias: primero lo que está marcado en rojo
    const pendiente = form.querySelector<HTMLElement>('[data-falta="si"]');
    if (pendiente) {
      setError("Faltan datos marcados en rojo. Completalos y volvé a enviar.");
      pendiente.scrollIntoView({ behavior: "smooth", block: "center" });
      if (pendiente.matches("input, select, textarea")) {
        (pendiente as HTMLInputElement).focus({ preventScroll: true });
      }
      return;
    }

    const data = new FormData(form);
    startTransition(async () => {
      const result = await createExpenseReportAction(data);
      if (!result.ok) {
        setError(result.error ?? "No se pudo enviar la rendición.");
        return;
      }
      formRef.current?.reset();
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <form id="expense-report-form" ref={formRef} onSubmit={submit} className="space-y-4">
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p>}
      {saved && <p role="status" className="rounded-lg bg-brand-light p-3 text-sm font-semibold text-brand-dark">Rendición enviada. Quedó pendiente de revisión.</p>}

      <InvoiceSheet initialDate={initialDate} />

      <div className="flex flex-wrap items-center justify-end gap-3">
        <p className="mr-auto text-[11px] text-gray-500">Revisá el cuadre antes de enviar: si no cierra, el revisor lo va a ver.</p>
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {pending ? "Enviando…" : "Enviar rendición"}
        </button>
      </div>
    </form>
  );
}
