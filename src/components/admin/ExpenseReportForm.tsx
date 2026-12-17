"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, FileUp, Loader2, Send, X } from "lucide-react";
import { createExpenseReportAction } from "@/lib/actions/expenses";

const CATEGORIES = [
  "Combustible",
  "Comida y viáticos",
  "Insumos",
  "Herramientas",
  "Transporte",
  "Mantenimiento",
  "Servicios",
  "Otro",
];
const PAYMENT_METHODS = [
  "Efectivo",
  "Transferencia",
  "Tarjeta de débito",
  "Tarjeta de crédito",
  "Cuenta corriente",
  "Otro",
];

export default function ExpenseReportForm({
  initialDate,
}: {
  initialDate: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState<{
    url: string;
    name: string;
    isImage: boolean;
  } | null>(null);

  // Liberamos la URL temporal del preview cuando cambia o se desmonta el componente.
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );

  function clearPreview() {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
  }

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    clearPreview();
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    setPreview({
      url: URL.createObjectURL(file),
      name: file.name,
      isImage: file.type.startsWith("image/"),
    });
  }

  function removeFile() {
    clearPreview();
    if (fileRef.current) fileRef.current.value = "";
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);
    const form = event.currentTarget;
    const data = new FormData(form);
    startTransition(async () => {
      const result = await createExpenseReportAction(data);
      if (!result.ok) {
        setError(result.error ?? "No se pudo enviar la rendición.");
        return;
      }
      formRef.current?.reset();
      removeFile();
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <>
      <section className="card space-y-3 p-5">
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-gray-300 p-3 hover:border-brand">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-light text-brand">
            <FileUp className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-sm text-gray-800">Adjuntar comprobante</b>
            <span className="block text-xs text-gray-500">
              PDF, JPG o PNG · máximo 600 KB
            </span>
          </span>
          <input
            ref={fileRef}
            form="expense-report-form"
            name="receipt"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            onChange={onFileChange}
            className="max-w-[150px] text-xs text-gray-500 file:mr-2 file:rounded-lg file:border-0 file:bg-gray-100 file:px-2 file:py-1.5 file:text-xs file:font-semibold"
          />
        </label>
        {preview && (
          <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50/60 p-3">
            {preview.isImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview.url}
                alt="Vista previa del comprobante"
                className="h-20 w-20 shrink-0 rounded-lg border border-gray-200 object-cover"
              />
            ) : (
              <a
                href={preview.url}
                target="_blank"
                rel="noreferrer"
                className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-brand hover:border-brand"
              >
                <FileText className="h-8 w-8" />
              </a>
            )}
            <div className="min-w-0 flex-1">
              <b className="block truncate text-sm text-gray-800">
                {preview.name}
              </b>
              <a
                href={preview.url}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-semibold text-brand hover:underline"
              >
                {preview.isImage ? "Ver en grande" : "Abrir PDF"}
              </a>
            </div>
            <button
              type="button"
              onClick={removeFile}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              aria-label="Quitar comprobante"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-gray-100 px-5 py-4">
          <h3 className="font-bold text-gray-900">Nueva rendición</h3>
          <p className="mt-1 text-xs text-gray-500">
            Completá los datos del gasto. El comprobante es opcional.
          </p>
        </div>
        <form
          id="expense-report-form"
          ref={formRef}
          onSubmit={submit}
          className="space-y-4 p-5"
        >
          {error && (
            <p
              role="alert"
              className="rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-700"
            >
              {error}
            </p>
          )}
          {saved && (
            <p
              role="status"
              className="rounded-lg bg-brand-light p-3 text-sm font-semibold text-brand-dark"
            >
              Rendición enviada. Quedó pendiente de revisión.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="label">Fecha del gasto *</span>
              <input
                name="expense_date"
                type="date"
                required
                defaultValue={initialDate}
                className="input"
              />
            </label>
            <label className="block">
              <span className="label">Monto (ARS) *</span>
              <input
                name="amount"
                type="number"
                required
                min="0.01"
                step="0.01"
                placeholder="0,00"
                className="input"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Concepto *</span>
              <input
                name="concept"
                required
                minLength={3}
                maxLength={180}
                placeholder="Ej.: combustible para entrega en zona norte"
                className="input"
              />
            </label>
            <label className="block">
              <span className="label">Categoría *</span>
              <select
                name="category"
                required
                defaultValue=""
                className="input"
              >
                <option value="" disabled>
                  Seleccionar…
                </option>
                {CATEGORIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">Medio de pago *</span>
              <select
                name="payment_method"
                required
                defaultValue=""
                className="input"
              >
                <option value="" disabled>
                  Seleccionar…
                </option>
                {PAYMENT_METHODS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">Proveedor / comercio</span>
              <input
                name="vendor_name"
                maxLength={120}
                placeholder="Nombre o razón social"
                className="input"
              />
            </label>
            <label className="block">
              <span className="label">Sucursal / área</span>
              <input
                name="area"
                maxLength={100}
                placeholder="Ej.: depósito, ventas, Mattaldi"
                className="input"
              />
            </label>
          </div>

          <details className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
            <summary className="cursor-pointer text-sm font-bold text-gray-700">
              Datos del comprobante fiscal (opcionales)
            </summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="label">Tipo</span>
                <select name="fiscal_type" defaultValue="" className="input">
                  <option value="">Sin especificar</option>
                  <option>Factura A</option>
                  <option>Factura B</option>
                  <option>Factura C</option>
                  <option>Ticket</option>
                  <option>Recibo</option>
                  <option>Otro</option>
                </select>
              </label>
              <label className="block">
                <span className="label">Número</span>
                <input
                  name="fiscal_number"
                  maxLength={80}
                  placeholder="0001-00001234"
                  className="input"
                />
              </label>
              <label className="block">
                <span className="label">CUIT del proveedor</span>
                <input
                  name="vendor_cuit"
                  inputMode="numeric"
                  maxLength={15}
                  placeholder="20-12345678-9"
                  className="input"
                />
              </label>
            </div>
          </details>

          <label className="block">
            <span className="label">Detalle</span>
            <textarea
              name="notes"
              rows={2}
              maxLength={1500}
              placeholder="Detalle de la factura: ítems, cantidades, importes…"
              className="input resize-y"
            />
          </label>
          <div className="flex justify-end">
            <button type="submit" disabled={pending} className="btn-primary">
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {pending ? "Enviando…" : "Enviar rendición"}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
