import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Search, Upload } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { can, homeFor } from "@/lib/panel";
import { getDb } from "@/lib/db";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ProductsTable from "@/components/admin/ProductsTable";

export const dynamic = "force-dynamic";
export const metadata = { title: "Productos — Admin" };

const SORT_MAP: Record<string, string> = {
  name: "p.name",
  store: "s.name",
  category: "c.name",
  price: "p.price",
  stock: "p.stock",
  active: "p.active",
  id: "p.id",
};
const PAGE_SIZES = [25, 50, 100];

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
  searchParams: Promise<{
    q?: string; store?: string; state?: string; low?: string;
    page?: string; perPage?: string; sort?: string; dir?: string;
  }>;
}) {
  const session = await requirePanelUser();
  if (!can(session, "productos")) redirect(homeFor(session));
  const sp = await searchParams;
  const perPageNum = Number(sp.perPage);
  const PAGE_SIZE = PAGE_SIZES.includes(perPageNum) ? perPageNum : 100;
  const sortKey = sp.sort && SORT_MAP[sp.sort] ? sp.sort : "id";
  const dir = sp.dir === "asc" ? "asc" : "desc";
  const orderSql = `ORDER BY ${SORT_MAP[sortKey]} ${dir === "asc" ? "ASC" : "DESC"}, p.id DESC`;
  const isVendor = session.role === "vendor";
  const db = await getDb();

  // Single-store MVP: una única tienda por cliente/marca.
  // Se fuerza modo single-store aunque la DB tenga registros legacy de multitienda.
  // Productos/clientes: visibles para todo el equipo (mismo catálogo). La tienda canónica se usa para altas/importaciones.
  const canonicalStore = (await db.get(
    "SELECT id, name FROM stores WHERE active = 1 ORDER BY id LIMIT 1"
  )) as { id: number; name: string } | undefined;
  const stores = canonicalStore ? [canonicalStore] : [];
  const singleStore = canonicalStore ?? null;

  const where: string[] = ["1=1"];
  const params: unknown[] = [];
  // Sin filtro por tienda: catálogo único compartido por admin y vendedores.

  if (sp.q) {
    where.push("(p.name LIKE ? OR p.brand LIKE ? OR p.sku LIKE ?)");
    params.push(`%${sp.q}%`, `%${sp.q}%`, `%${sp.q}%`);
  }
  if (sp.state === "activos") where.push("p.active = 1");
  if (sp.state === "inactivos") where.push("p.active = 0");
  if (sp.low === "1") where.push("p.stock < 30");

  const whereSql = where.join(" AND ");
  const fromSql = "FROM products p JOIN stores s ON s.id = p.store_id LEFT JOIN categories c ON c.id = p.category_id";
  const total = (await db.get<{ c: number }>(`SELECT COUNT(*) AS c ${fromSql} WHERE ${whereSql}`, ...params))?.c ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(sp.page ?? 1) || 1), pages);
  const offset = (page - 1) * PAGE_SIZE;
  const rows = await db.all(`SELECT p.id, p.name, p.brand, p.sku, p.price, p.unit, p.stock, p.image, p.active, p.featured, p.store_id,
              s.name AS store_name, c.name AS category_name
       ${fromSql}
       WHERE ${whereSql} ${orderSql} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, offset) as Row[];

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    // los filtros conservan orden y tamaño de página; al cambiarlos se vuelve a la 1
    const merged = {
      q: sp.q,
      store: sp.store,
      state: sp.state,
      low: sp.low,
      perPage: sp.perPage,
      sort: sp.sort,
      dir: sp.dir,
      page: undefined,
      ...patch,
    };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/admin/products?${s}` : "/admin/products";
  };
  const baseHref = qs({ page: undefined });
  const firstShown = total === 0 ? 0 : offset + 1;
  const lastShown = Math.min(offset + rows.length, total);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Productos"
        description={`${total.toLocaleString("es-AR")} productos en la tienda${pages > 1 ? ` · mostrando ${firstShown.toLocaleString("es-AR")}–${lastShown.toLocaleString("es-AR")}` : ""}${sp.low === "1" ? " · con stock bajo" : ""}`}
        actions={<><Link href="/admin/products/importar" className="btn-outline"><Upload className="h-4 w-4" /> Importar lista</Link><Link href="/admin/products/new" className="btn-primary"><Plus className="h-4 w-4" /> Nuevo producto</Link></>}
      />

      {/* Filters */}
      <div className="card p-4">
        <form className="flex flex-wrap items-center gap-3" action="/admin/products">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Buscar por nombre o marca…" className="input pl-9" />
          </div>
          {!singleStore && (
            <select name="store" defaultValue={sp.store ?? ""} className="input w-auto min-w-40">
              <option value="">Todas las tiendas</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}
          <select name="state" defaultValue={sp.state ?? ""} className="input w-auto min-w-36">
            <option value="">Todos los estados</option>
            <option value="activos">Activos</option>
            <option value="inactivos">Inactivos</option>
          </select>
          <button className="btn-navy">Filtrar</button>
          {(sp.q || (!singleStore && sp.store) || sp.state || sp.low) && (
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
      <ProductsTable
        key={`${sortKey}-${dir}-${PAGE_SIZE}-${sp.q ?? ""}-${sp.store ?? ""}-${sp.state ?? ""}-${sp.low ?? ""}`}
        rows={rows}
        total={total}
        page={page}
        perPage={PAGE_SIZE}
        sort={sortKey}
        dir={dir}
        baseHref={baseHref}
        showStore={!singleStore}
      />
    </div>
  );
}
