"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, X, Loader2, AlertCircle, Sparkles } from "lucide-react";
import { saveCustomerAction, lookupCuitAction } from "@/lib/actions/customers";
import { cuitDigits, formatCuit } from "@/lib/cuit";
import { CONDICION_IVA_OPTIONS } from "@/lib/arca-fe-types";

type FieldKey = "name" | "email" | "phone" | "address" | "city" | "province" | "zip" | "cuit";

const FIELDS: { k: FieldKey; label: string; placeholder: string; type?: string; required?: boolean }[] = [
  { k: "name", label: "Nombre y apellido / Razón social *", placeholder: "Ej: Juan Pérez", required: true },
  { k: "email", label: "Correo electrónico *", placeholder: "juan@correo.com", type: "email", required: true },
  { k: "phone", label: "Teléfono / WhatsApp", placeholder: "5493514000000", type: "tel" },
  { k: "address", label: "Dirección", placeholder: "Calle, número, piso/depto" },
  { k: "city", label: "Ciudad", placeholder: "Ej: Mattaldi" },
  { k: "province", label: "Provincia", placeholder: "Córdoba" },
  { k: "zip", label: "Código postal", placeholder: "6272" },
  { k: "cuit", label: "CUIT / CUIL", placeholder: "20-12345678-9" },
];

const EMPTY: Record<FieldKey, string> = {
  name: "", email: "", phone: "", address: "", city: "", province: "", zip: "", cuit: "",
};
const DEFAULT_IVA = "5";

export default function NewCustomerButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [form, setForm] = useState<Record<FieldKey, string>>(EMPTY);
  const [ivaCond, setIvaCond] = useState(DEFAULT_IVA);
  const [arcaBusy, setArcaBusy] = useState(false);
  const [arcaMsg, setArcaMsg] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);

  function set(k: FieldKey, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function reset() {
    setForm(EMPTY);
    setIvaCond(DEFAULT_IVA);
    setError("");
    setArcaMsg(null);
  }

  async function lookupArca() {
    setArcaMsg(null);
    setArcaBusy(true);
    try {
      const res = await lookupCuitAction(form.cuit);
      if (!res.ok) { setArcaMsg({ tone: "err", text: res.error }); return; }
      if (!res.found) { setArcaMsg({ tone: "warn", text: res.error }); return; }
      const p = res.person;
      setForm((f) => ({
        ...f,
        cuit: formatCuit(p.cuit),
        name: f.name.trim() ? f.name : p.name,
        address: f.address.trim() ? f.address : p.address ?? "",
        city: f.city.trim() ? f.city : p.city ?? "",
        province: f.province.trim() ? f.province : p.province ?? "",
        zip: f.zip.trim() ? f.zip : p.zip ?? "",
      }));
      if (p.condicionIva && [1, 4, 5, 6, 7].includes(p.condicionIva)) setIvaCond(String(p.condicionIva));
      setArcaMsg({
        tone: "ok",
        text: `✓ ARCA: ${p.name}${p.condicion ? " · " + p.condicion : ""}${p.address ? " · " + p.address : ""}. Completá el correo y guardá.`,
      });
    } catch {
      setArcaMsg({ tone: "err", text: "No se pudo consultar ARCA. Probá de nuevo." });
    } finally {
      setArcaBusy(false);
    }
  }

  function handle(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    startTransition(async () => {
      const res = await saveCustomerAction({ id: 0, ...form, ivaCond: Number(ivaCond) });
      if (!res.ok) {
        setError(res.error ?? "No se pudo crear el cliente.");
        return;
      }
      setOpen(false);
      reset();
      if (res.id) router.push(`/admin/clientes?ficha=${res.id}`);
      router.refresh();
    });
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-primary">
        <UserPlus className="h-4 w-4" /> Nuevo cliente
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <h3 className="flex items-center gap-2 text-lg font-bold text-gray-900">
                <UserPlus className="h-5 w-5 text-brand" /> Nuevo cliente
              </h3>
              <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handle} className="space-y-3.5 p-5">
              {error && (
                <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </p>
              )}
              {FIELDS.map((f) => {
                if (f.k === "cuit") {
                  return (
                    <div key={f.k}>
                      <label className="label">{f.label}</label>
                      <div className="flex gap-2">
                        <input
                          name={f.k}
                          value={form.cuit}
                          onChange={(e) => set("cuit", e.target.value)}
                          onBlur={(e) => {
                            const d = cuitDigits(e.target.value);
                            if (d.length === 11) set("cuit", formatCuit(d));
                          }}
                          className="input py-2.5"
                          placeholder={f.placeholder}
                        />
                        <button
                          type="button"
                          onClick={lookupArca}
                          disabled={arcaBusy || cuitDigits(form.cuit).length !== 11}
                          title="Traer nombre y domicilio desde ARCA y completar solo"
                          className="btn shrink-0 gap-1.5 border border-amber/40 bg-yellow/20 px-3 py-2 text-xs font-bold text-ink hover:bg-yellow/40"
                        >
                          {arcaBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-amber" />}
                          Buscar
                        </button>
                      </div>
                      {arcaMsg && (
                        <p className={`mt-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                          arcaMsg.tone === "ok" ? "bg-brand-light text-brand-dark" : arcaMsg.tone === "warn" ? "bg-yellow/25 text-ink" : "bg-rose-50 text-rose-700"
                        }`}>
                          {arcaMsg.text}
                        </p>
                      )}
                    </div>
                  );
                }
                return (
                  <div key={f.k}>
                    <label className="label">{f.label}</label>
                    <input
                      name={f.k}
                      type={f.type ?? "text"}
                      required={f.required}
                      value={form[f.k]}
                      onChange={(e) => set(f.k, e.target.value)}
                      className="input py-2.5"
                      placeholder={f.placeholder}
                    />
                  </div>
                );
              })}
              <div>
                <label className="label">Condición frente al IVA</label>
                <select value={ivaCond} onChange={(e) => setIvaCond(e.target.value)} className="input py-2.5">
                  {CONDICION_IVA_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <p className="rounded-lg bg-bone p-2.5 text-[11px] leading-relaxed text-gray-500">
                Se crea la cuenta del cliente con una contraseña temporal aleatoria. El cliente podrá ingresar con su correo pidiéndote la
                clave, o registrándose de nuevo si lo preferís.
              </p>
              <button type="submit" disabled={pending} className="btn-primary w-full py-2.5">
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                {pending ? "Creando…" : "Crear cliente"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
