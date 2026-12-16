import Link from "next/link";
import { Plus, Search, Pencil, PackageX, Upload } from "lucide-react";
import { requirePanel } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { fmtARS } from "@/lib/format";
import { ProductThumb } from "@/components/store/ProductCard";
import ProductRowActions from "@/components/admin/ProductRowActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Productos — Admin" };

type Row = {
  id: number;
  name: string;
  brand: string | null;
  sku: string | null;
  price: number;
  unit: string;
  stock: number;
  image: string | null;
  active: number;
  featured: number;
  store_id: number;
  store_name: string;
  category_name: string | null;
};

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; store?: string; state?: string; low?: string }>;
}) {
  const session = await requirePanel();
  const sp = await searchParams;
  const isVendor = session.role === "vendor";
  const db = getDb();

  const stores = isVendor
    ? (db.prepare("SELECT id, name FROM stores WHERE owner_user_id = ? ORDER BY name").all(session.uid) as { id: number; name: string }[])
    : (db.prepare("SELECT id, name FROM stores ORDER BY name").all() as { id: number; name: string }[]);

  const where: string[] = ["1=1"];
  const params: unknown[] = [];
  if (isVendor) {
    where.push("p.store_id IN (SELECT id FROM stores WHERE owner_user_id = ?)");
    params.push(session.uid);
  }
  if (sp.q) {
    where.push("(p.name LIKE ? OR p.brand LIKE ?)");
    params.push(`%${sp.q}%`, `%${sp.q}%`);
  }
  if (sp.store) {
    where.push("p.store_id = ?");
    params.push(Number(sp.store));
  }
  if (sp.state === "activos") where.push("p.active = 1");
  if (sp.state === "inactivos") where.push("p.active = 0");
  if (sp.low === "1") where.push("p.stock < 30");

  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.brand, p.sku, p.price, p.unit, p.stock, p.image, p.active, p.featured, p.store_id,
              s.name AS store_name, c.name AS category_name
       FROM products p JOIN stores s ON s.id = p.store_id LEFT JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(" AND ")} ORDER BY p.id DESC LIMIT 300`
    )
    .all(...params) as Row[];

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q: sp.q, store: sp.store, state: sp.state, low: sp.low, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/admin/products?${s}` : "/admin/products";
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">Productos</h2>
          <p className="text-sm text-gray-500">
            {rows.length} productos {isVendor ? "de tu tienda" : "en el ecosistema"} · {sp.low === "1" ? "con stock bajo" : "gestión de catálogo"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/products/importar" className="btn-outline"><Upload className="h-4 w-4" /> Importar lista</Link>
          <Link href="/admin/products/new" className="btn-primary"><Plus className="h-4 w-4" /> Nuevo producto</Link>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <form className="flex flex-wrap items-center gap-3" action="/admin/products">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Buscar por nombre o marca…" className="input pl-9" />
          </div>
          <select name="store" defaultValue={sp.store ?? ""} className="input w-auto min-w-40">
            <option value="">Todas las tiendas</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select name="state" defaultValue={sp.state ?? ""} className="input w-auto min-w-36">
            <option value="">Todos los estados</option>
            <option value="activos">Activos</option>
            <option value="inactivos">Inactivos</option>
          </select>
          <button className="btn-navy">Filtrar</button>
          {(sp.q || sp.store || sp.state || sp.low) && (
            <Link href="/admin/products" className="text-sm text-gray-500 hover:text-brand">Limpiar</Link>
          )}
        </form>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <Link href={qs({ state: "activos", low: undefined })} className={`rounded-full px-3 py-1 font-semibold ${sp.state === "activos" ? "bg-brand text-white" : "bg-gray-100 text-gray-600"}`}>Activos</Link>
          <Link href={qs({ state: "inactivos", low: undefined })} className={`rounded-full px-3 py-1 font-semibold ${sp.state === "inactivos" ? "bg-brand text-white" : "bg-gray-100 text-gray-600"}`}>Inactivos</Link>
          <Link href={qs({ low: "1", state: undefined })} className={`rounded-full px-3 py-1 font-semibold ${sp.low === "1" ? "bg-yellow text-ink" : "bg-yellow/20 text-ink"}`}>⚠ Stock bajo (&lt;30)</Link>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-4 py-3">Producto</th>
                <th className="px-4 py-3">Tienda</th>
                <th className="px-4 py-3">Categoría</th>
                <th className="px-4 py-3 text-right">Precio</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-center">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50/60">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                        <ProductThumb image={p.image} name={p.name} className="h-full w-full" />
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-1 max-w-[300px] font-semibold text-gray-800">{p.name}</p>
                        <p className="text-xs text-gray-400">{p.brand ?? "Sin marca"}{p.sku ? ` · Cód. ${p.sku}` : ""} · ID {p.id}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-gray-600">{p.store_name}</td>
                  <td className="px-4 py-2.5 text-xs text-gray-500">{p.category_name ?? "—"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">{fmtARS(p.price)}</td>
                  <td className={`whitespace-nowrap px-4 py-2.5 text-right font-bold ${p.stock < 30 ? "text-amber-600" : "text-gray-800"}`}>{p.stock.toLocaleString("es-AR")}</td>
                  <td className="px-4 py-2.5 text-center">
                    {p.active ? (
                      <span className="rounded-full bg-brand-light px-2 py-0.5 text-[11px] font-bold text-brand-dark">Activo</span>
                    ) : (
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-bold text-gray-500">Inactivo</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-1">
                      <Link href={`/admin/products/${p.id}`} className="rounded-lg p-2 text-gray-500 hover:bg-brand-light hover:text-brand" title="Editar">
                        <Pencil className="h-4 w-4" />
                      </Link>
                      <ProductRowActions id={p.id} active={Boolean(p.active)} />
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-14 text-center">
                    <PackageX className="mx-auto h-8 w-8 text-gray-300" />
                    <p className="mt-2 text-sm text-gray-500">No hay productos con estos filtros.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
