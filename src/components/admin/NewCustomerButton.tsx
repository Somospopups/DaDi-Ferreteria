"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, X, Loader2, AlertCircle } from "lucide-react";
import { saveCustomerAction } from "@/lib/actions/customers";

const FIELDS: { k: "name" | "email" | "phone" | "address" | "city" | "province" | "zip" | "cuit"; label: string; placeholder: string; type?: string; required?: boolean }[] = [
  { k: "name", label: "Nombre y apellido / Razón social *", placeholder: "Ej: Juan Pérez", required: true },
  { k: "email", label: "Correo electrónico *", placeholder: "juan@correo.com", type: "email", required: true },
  { k: "phone", label: "Teléfono / WhatsApp", placeholder: "5493514000000", type: "tel" },
  { k: "address", label: "Dirección", placeholder: "Calle, número, piso/depto" },
  { k: "city", label: "Ciudad", placeholder: "Ej: Mattaldi" },
  { k: "province", label: "Provincia", placeholder: "Córdoba" },
  { k: "zip", label: "Código postal", placeholder: "6272" },
  { k: "cuit", label: "CUIT / CUIL", placeholder: "20-12345678-9" },
];

export default function NewCustomerButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function handle(formData: FormData) {
    setError("");
    const data = {
      id: 0,
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      address: String(formData.get("address") ?? ""),
      city: String(formData.get("city") ?? ""),
      province: String(formData.get("province") ?? ""),
      zip: String(formData.get("zip") ?? ""),
      cuit: String(formData.get("cuit") ?? ""),
    };
    startTransition(async () => {
      const res = await saveCustomerAction(data);
      if (!res.ok) {
        setError(res.error ?? "No se pudo crear el cliente.");
        return;
      }
      setOpen(false);
      if (res.id) router.push(`/admin/clientes/${res.id}`);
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
            <form action={handle} className="space-y-3.5 p-5">
              {error && (
                <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </p>
              )}
              {FIELDS.map((f) => (
                <div key={f.k}>
                  <label className="label">{f.label}</label>
                  <input
                    name={f.k}
                    type={f.type ?? "text"}
                    required={f.required}
                    className="input py-2.5"
                    placeholder={f.placeholder}
                  />
                </div>
              ))}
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
