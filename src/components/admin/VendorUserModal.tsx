"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X, Loader2, UserPlus, AlertCircle, CheckCircle2 } from "lucide-react";
import { createVendorUserAction } from "@/lib/actions/admin";

export default function VendorUserModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);

  function handle(formData: FormData) {
    setError("");
    startTransition(async () => {
      const res = await createVendorUserAction(formData);
      if (!res.ok) {
        setError(res.error ?? "Error.");
        return;
      }
      setOk(true);
      router.refresh();
      window.setTimeout(() => {
        setOpen(false);
        setOk(false);
      }, 1200);
    });
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-primary"><UserPlus className="h-4 w-4" /> Nuevo vendedor</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <h3 className="text-lg font-bold text-gray-900">Crear cuenta de vendedor</h3>
              <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100"><X className="h-4 w-4" /></button>
            </div>
            <form action={handle} className="space-y-4 p-5">
              {error && (
                <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </p>
              )}
              {ok && (
                <p className="flex items-start gap-2 rounded-lg bg-brand-light p-3 text-sm font-semibold text-brand-dark">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Cuenta creada.
                </p>
              )}
              <div>
                <label className="label">Nombre y apellido *</label>
                <input name="name" required className="input py-2.5" placeholder="Ej: Gonzalo Pérez" />
              </div>
              <div>
                <label className="label">Correo electrónico *</label>
                <input name="email" type="email" required className="input py-2.5" placeholder="vendedor@tienda.com" />
              </div>
              <div>
                <label className="label">Contraseña inicial *</label>
                <input name="password" required minLength={6} className="input py-2.5" placeholder="Mínimo 6 caracteres" />
              </div>
              <p className="rounded-lg bg-gray-50 p-3 text-xs text-gray-500">
                Después, desde la sección <b>Tiendas</b>, vinculá este correo como responsable de una tienda para que pueda gestionar productos y pedidos.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setOpen(false)} className="btn-outline">Cancelar</button>
                <button type="submit" disabled={pending} className="btn-primary">
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} Crear vendedor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
