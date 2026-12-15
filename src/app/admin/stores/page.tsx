import Link from "next/link";
import { Plus, Store, Star, MapPin } from "lucide-react";
import { requirePanel } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import StoreToggle from "@/components/admin/StoreToggle";
import StoreFormModal from "@/components/admin/StoreFormModal";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tiendas — Admin" };

type Row = {
  id: number; name: string; slug: string; type: string; city: string | null; province: string | null;
  rating: number; color: string; active: number; created_at: string; owner_email: string | null; owner_name: string | null; product_count: number; sales: number;
};

export default async function AdminStoresPage() {
  const session = await requirePanel();
  const isAdmin = session.role === "admin";
  const db = getDb();

  const rows = db
    .prepare(
      `SELECT s.*, u.email AS owner_email, u.name AS owner_name,
              (SELECT COUNT(*) FROM products p WHERE p.store_id = s.id AND p.active = 1) AS product_count,
              COALESCE((SELECT SUM(oi.line_total) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.store_id = s.id AND o.status != 'cancelado'),0) AS sales
       FROM stores s LEFT JOIN users u ON u.id = s.owner_user_id
       ${isAdmin ? "" : "WHERE s.owner_user_id = ?"}
       ORDER BY s.name`
    )
    .all(...(isAdmin ? [] : [session.uid])) as Row[];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">Tiendas</h2>
          <p className="text-sm text-gray-500">
            {rows.length} {rows.length === 1 ? "tienda" : "tiendas"} {isAdmin ? "en el ecosistema" : "a tu cargo"}
          </p>
        </div>
        {isAdmin && <StoreFormModal trigger={<span className="btn-primary"><Plus className="h-4 w-4" /> Nueva tienda</span>} />}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((s) => (
          <div key={s.id} className="card flex flex-col p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-lg font-black text-white" style={{ background: s.color }}>
                {s.name.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-bold text-gray-900">{s.name}</p>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${s.active ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-500"}`}>
                    {s.active ? "Activa" : "Pausada"}
                  </span>
                </div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                  {s.type === "fabricante" ? "Fabricante" : "Distribuidor"} · desde {fmtDate(s.created_at)}
                </p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-gray-500">
                  <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {s.city ?? "—"}</span>
                  <span className="flex items-center gap-1 text-amber-600"><Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {s.rating.toFixed(1)}</span>
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 text-center text-xs">
              <div className="rounded-lg bg-gray-50 p-2.5">
                <p className="font-extrabold text-gray-900">{s.product_count}</p>
                <p className="text-gray-400">productos activos</p>
              </div>
              <div className="rounded-lg bg-gray-50 p-2.5">
                <p className="font-extrabold text-gray-900">{new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 }).format(s.sales)}</p>
                <p className="text-gray-400">ARS vendidos</p>
              </div>
            </div>

            <div className="mt-3 text-xs text-gray-500">
              <p><span className="font-semibold text-gray-600">Responsable:</span> {s.owner_name ?? "Sin asignar"} {s.owner_email ? `(${s.owner_email})` : ""}</p>
            </div>

            <div className="mt-auto flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
              <Link href={`/tiendas/${s.slug}`} className="text-xs font-bold text-brand hover:underline">Ver tienda pública →</Link>
              <div className="flex items-center gap-1">
                {isAdmin && <StoreFormModal store={{ ...s, owner_email: s.owner_email ?? "" }} trigger={<button className="btn-ghost px-3 py-1.5 text-xs">Editar</button>} />}
                {isAdmin && <StoreToggle id={s.id} active={Boolean(s.active)} />}
              </div>
            </div>
          </div>
        ))}
        {rows.length === 0 && (
          <div className="card col-span-full p-12 text-center">
            <Store className="mx-auto h-8 w-8 text-gray-300" />
            <p className="mt-2 text-sm text-gray-500">Todavía no hay tiendas.</p>
          </div>
        )}
      </div>
    </div>
  );
}
