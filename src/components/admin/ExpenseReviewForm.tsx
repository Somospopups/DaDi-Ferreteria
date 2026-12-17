"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, RotateCcw, X } from "lucide-react";
import { updateExpenseStatusAction, type ExpenseStatus } from "@/lib/actions/expenses";

export default function ExpenseReviewForm({ id, status }: { id: number; status: ExpenseStatus }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function update(next: ExpenseStatus, form: HTMLFormElement) {
    setError("");
    const data = new FormData(form);
    data.set("id", String(id));
    data.set("status", next);
    startTransition(async () => {
      const result = await updateExpenseStatusAction(data);
      if (!result.ok) {
        setError(result.error ?? "No se pudo actualizar el estado.");
        return;
      }
      router.refresh();
    });
  }

  if (status === "rechazado" || status === "reintegrado") return null;

  return (
    <form className="mt-3 space-y-2" onSubmit={(e) => e.preventDefault()}>
      <input name="admin_note" maxLength={1000} placeholder="Nota para la persona (opcional)" className="input py-2 text-xs" />
      {error && <p role="alert" className="text-xs font-semibold text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {status === "pendiente" && <>
          <button type="button" disabled={pending} onClick={(e) => update("aprobado", e.currentTarget.form!)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-light px-3 py-2 text-xs font-bold text-brand-dark disabled:opacity-50">{pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Aprobar</button>
          <button type="button" disabled={pending} onClick={(e) => update("rechazado", e.currentTarget.form!)} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50"><X className="h-3.5 w-3.5" /> Rechazar</button>
        </>}
        {status === "aprobado" && <button type="button" disabled={pending} onClick={(e) => update("reintegrado", e.currentTarget.form!)} className="inline-flex items-center gap-1.5 rounded-lg bg-yellow/30 px-3 py-2 text-xs font-bold text-ink disabled:opacity-50">{pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} Marcar reintegrado</button>}
      </div>
    </form>
  );
}
