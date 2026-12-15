"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X, Loader2, Save, AlertCircle } from "lucide-react";
import { saveStoreAction } from "@/lib/actions/admin";

type StoreData = {
  id?: number;
  name?: string;
  type?: string;
  description?: string | null;
  city?: string | null;
  province?: string | null;
  phone?: string | null;
  color?: string;
  active?: number;
  owner_email?: string | null;
};

export default function StoreFormModal({ trigger, store }: { trigger: React.ReactNode; store?: StoreData }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function handle(formData: FormData) {
    setError("");
    startTransition(async () => {
      const res = await saveStoreAction(formData);
      if (!res.ok) {
        setError(res.error ?? "Error al guardar.");
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <span onClick={() => setOpen(true)} className="contents cursor-pointer">{trigger}</span>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-2xl thin-scroll" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <h3 className="text-lg font-bold text-gray-900">{store?.id ? "Editar tienda" : "Nueva tienda"}</h3>
              <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100"><X className="h-4 w-4" /></button>
            </div>
            <form action={handle} className="space-y-4 p-5">
              {store?.id && <input type="hidden" name="id" value={store.id} />}
              {error && (
                <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </p>
              )}
              <div>
                <label className="label">Nombre de la tienda *</label>
                <input name="name" required defaultValue={store?.name ?? ""} className="input py-2.5" placeholder="Ej: Corralón del Sur" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Tipo</label>
                  <select name="type" defaultValue={store?.type ?? "distribuidor"} className="input py-2.5">
                    <option value="distribuidor">Distribuidor</option>
                    <option value="fabricante">Fabricante</option>
                  </select>
                </div>
                <div>
                  <label className="label">Color de marca</label>
                  <input name="color" type="color" defaultValue={store?.color ?? "#15814b"} className="input h-[42px] p-1" />
                </div>
              </div>
              <div>
                <label className="label">Descripción</label>
                <textarea name="description" defaultValue={store?.description ?? ""} className="input min-h-20 py-2.5" placeholder="Rubro, servicios, zona de entrega…" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Ciudad</label>
                  <input name="city" defaultValue={store?.city ?? ""} className="input py-2.5" placeholder="Córdoba" />
                </div>
                <div>
                  <label className="label">Provincia</label>
                  <input name="province" defaultValue={store?.province ?? ""} className="input py-2.5" placeholder="Córdoba" />
                </div>
                <div>
                  <label className="label">Teléfono / WhatsApp</label>
                  <input name="phone" defaultValue={store?.phone ?? ""} className="input py-2.5" placeholder="5493514000000" />
                </div>
                <div>
                  <label className="label">Correo del responsable</label>
                  <input name="owner_email" type="email" defaultValue={store?.owner_email ?? ""} className="input py-2.5" placeholder="vendedor@tienda.com" />
                  <p className="mt-1 text-[11px] text-gray-400">Debe ser un usuario con rol Vendedor ya creado.</p>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                <input type="checkbox" name="active" defaultChecked={store ? Boolean(store.active) : true} className="h-4 w-4 accent-[#15814b]" />
                Tienda activa (visible en el ecosistema)
              </label>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setOpen(false)} className="btn-outline">Cancelar</button>
                <button type="submit" disabled={pending} className="btn-primary">
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Guardar tienda
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
