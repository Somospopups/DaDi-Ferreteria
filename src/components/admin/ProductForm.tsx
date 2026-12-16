"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Save, ArrowLeft, AlertCircle, CheckCircle2 } from "lucide-react";
import { saveProductAction } from "@/lib/actions/admin";
import { UNITS } from "@/lib/format";

type Cat = { id: number; name: string; parentName?: string };
type StoreOpt = { id: number; name: string };

export default function ProductForm({
  product,
  categories,
  stores,
  lockedStore,
}: {
  product?: {
    id: number;
    name: string;
    brand: string | null;
    description: string | null;
    price: number;
    unit: string;
    stock: number;
    image: string | null;
    category_id: number | null;
    store_id: number;
    featured: number;
    active: number;
    sku?: string | null;
    supplier_code?: string | null;
    cost?: number | null;
    margin?: number | null;
    iva?: number | null;
    discounts?: string | null;
  };
  categories: Cat[];
  stores: StoreOpt[];
  lockedStore?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);
  const [image, setImage] = useState(product?.image ?? "");

  const sampleImages = [
    "/img/products/cemento.jpg",
    "/img/products/ladrillos.jpg",
    "/img/products/hierro.jpg",
    "/img/products/chapa.jpg",
    "/img/products/pintura.jpg",
    "/img/products/placa_yeso.jpg",
    "/img/products/perfil.jpg",
    "/img/products/ceramica.jpg",
    "/img/products/caneria.jpg",
  ];

  function handleSubmit(formData: FormData) {
    setError("");
    setOk(false);
    startTransition(async () => {
      const res = await saveProductAction(formData);
      if (!res.ok) {
        setError(res.error ?? "No se pudo guardar.");
        return;
      }
      setOk(true);
      if (!product) {
        router.push(`/admin/products/${res.id}?creado=1`);
      } else {
        router.refresh();
        window.setTimeout(() => setOk(false), 2000);
      }
    });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/admin/products" className="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-brand">
            <ArrowLeft className="h-4 w-4" /> Volver a productos
          </Link>
          <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">
            {product ? "Editar producto" : "Nuevo producto"}
          </h2>
          <p className="text-sm text-gray-500">
            {product ? `ID ${product.id} · los cambios se reflejan en la tienda pública` : "Completá los datos para publicarlo en el catálogo"}
          </p>
        </div>
      </div>

      <form action={handleSubmit} className="space-y-5">
        {product && <input type="hidden" name="id" value={product.id} />}
        {lockedStore && product && <input type="hidden" name="store_id" value={product.store_id} />}

        {error && (
          <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}
        {ok && (
          <p className="flex items-start gap-2 rounded-lg bg-brand-light p-3 text-sm font-semibold text-brand-dark">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Cambios guardados correctamente.
          </p>
        )}

        <div className="card space-y-4 p-5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-gray-500">Información principal</h3>
          <div>
            <label className="label">Nombre del producto *</label>
            <input name="name" required defaultValue={product?.name} className="input py-2.5" placeholder="Ej: Cemento CPC 40 — bolsa de 50 kg" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Marca</label>
              <input name="brand" defaultValue={product?.brand ?? ""} className="input py-2.5" placeholder="Ej: Cóndor" />
            </div>
            <div>
              <label className="label">Categoría</label>
              <select name="category_id" defaultValue={product?.category_id ?? ""} className="input py-2.5">
                <option value="">Sin categoría</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.parentName ? `${c.parentName} › ${c.name}` : c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label">Descripción</label>
            <textarea name="description" defaultValue={product?.description ?? ""} className="input min-h-28 py-2.5" placeholder="Detalles técnicos, rendimiento, presentación…" />
          </div>
        </div>

        <div className="card space-y-4 p-5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-gray-500">Precio e inventario</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Precio (ARS) *</label>
              <input name="price" type="number" min={0} step="0.01" required defaultValue={product?.price} className="input py-2.5" placeholder="0" />
            </div>
            <div>
              <label className="label">Unidad de venta</label>
              <select name="unit" defaultValue={product?.unit ?? "unidad"} className="input py-2.5">
                {UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Stock disponible</label>
              <input name="stock" type="number" min={0} defaultValue={product?.stock ?? 0} className="input py-2.5" />
            </div>
          </div>
        </div>

        {product?.sku && (
          <div className="card space-y-3 p-5">
            <h3 className="text-sm font-bold uppercase tracking-wider text-gray-500">Datos de la lista del proveedor</h3>
            <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg bg-bone px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Código de artículo</p>
                <p className="font-mono font-bold text-gray-800">{product.sku}</p>
              </div>
              {product.supplier_code && (
                <div className="rounded-lg bg-bone px-3 py-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Código del proveedor</p>
                  <p className="font-mono font-bold text-gray-800">{product.supplier_code}</p>
                </div>
              )}
              <div className="rounded-lg bg-bone px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Precio costo</p>
                <p className="font-bold text-gray-800">{product.cost != null ? "$ " + new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(product.cost) : "—"}</p>
              </div>
              <div className="rounded-lg bg-bone px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Margen · IVA</p>
                <p className="font-bold text-gray-800">{product.margin != null ? product.margin + "%" : "—"}{product.iva != null ? ` · IVA ${product.iva}%` : ""}</p>
              </div>
            </div>
            {product.discounts && (
              <p className="text-xs text-gray-500"><b>Descuentos por cantidad:</b> {product.discounts}</p>
            )}
            <p className="text-[11px] text-gray-400">Estos datos vienen de la lista importada. Si cambiás el precio a mano, la próxima importación lo vuelve a calcular con el costo y el margen de la lista nueva.</p>
          </div>
        )}

        <div className="card space-y-4 p-5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-gray-500">Publicación</h3>
          <div>
            <label className="label">Tienda vendedora *</label>
            <select name="store_id" defaultValue={product?.store_id ?? stores[0]?.id} disabled={lockedStore} className="input py-2.5 disabled:bg-gray-100">
              {stores.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Imagen (URL o ruta)</label>
            <input name="image" value={image} onChange={(e) => setImage(e.target.value)} className="input py-2.5" placeholder="/img/products/cemento.jpg  o  https://…" />
            <div className="mt-2 flex flex-wrap gap-2">
              {sampleImages.map((src) => (
                <button
                  type="button"
                  key={src}
                  onClick={() => setImage(src)}
                  className={`h-12 w-12 overflow-hidden rounded-lg border-2 ${image === src ? "border-brand" : "border-transparent hover:border-gray-300"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
            {image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="Vista previa" className="mt-3 h-28 w-28 rounded-lg border border-gray-200 object-cover" />
            )}
          </div>
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <input type="checkbox" name="active" defaultChecked={product ? Boolean(product.active) : true} className="h-4 w-4 accent-[#15814b]" />
              Activo (visible en la tienda)
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <input type="checkbox" name="featured" defaultChecked={Boolean(product?.featured)} className="h-4 w-4 accent-[#15814b]" />
              Destacado en portada
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <Link href="/admin/products" className="btn-outline">Cancelar</Link>
          <button type="submit" disabled={pending} className="btn-primary px-6">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {product ? "Guardar cambios" : "Publicar producto"}
          </button>
        </div>
      </form>
    </div>
  );
}
