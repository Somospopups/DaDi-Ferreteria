import { redirect } from "next/navigation";
import { Users, UserPlus, ShoppingBag, Store } from "lucide-react";
import { requirePanel } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { fmtDate, fmtARS, ROLE_LABEL } from "@/lib/format";
import VendorUserModal from "@/components/admin/VendorUserModal";

export const dynamic = "force-dynamic";
export const metadata = { title: "Usuarios — Admin" };

type Row = {
  id: number; name: string; email: string; role: string; phone: string | null; created_at: string;
  orders_count: number; orders_total: number; store_name: string | null;
};

export default async function AdminCustomersPage() {
  const session = await requirePanel();
  if (session.role !== "admin") redirect("/admin");
  const db = getDb();

  const rows = db
    .prepare(
      `SELECT u.*,
              (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders_count,
              COALESCE((SELECT SUM(o.total) FROM orders o WHERE o.user_id = u.id AND o.status != 'cancelado'),0) AS orders_total,
              (SELECT s.name FROM stores s WHERE s.owner_user_id = u.id LIMIT 1) AS store_name
       FROM users u ORDER BY u.id`
    )
    .all() as Row[];

  const buyers = rows.filter((r) => r.role === "buyer");
  const vendors = rows.filter((r) => r.role === "vendor");
  const admins = rows.filter((r) => r.role === "admin");

  const roleBadge = (role: string) =>
    role === "admin" ? "bg-navy/10 text-navy" : role === "vendor" ? "bg-brand-light text-brand" : "bg-amber-100 text-amber-800";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">Usuarios</h2>
          <p className="text-sm text-gray-500">Cuentas únicas del ecosistema: compradores, vendedores y administradores.</p>
        </div>
        <VendorUserModal />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card flex items-center gap-4 p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><ShoppingBag className="h-5 w-5" /></span>
          <div><p className="text-2xl font-extrabold text-gray-900">{buyers.length}</p><p className="text-xs font-semibold text-gray-500">Compradores</p></div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-light text-brand"><Store className="h-5 w-5" /></span>
          <div><p className="text-2xl font-extrabold text-gray-900">{vendors.length}</p><p className="text-xs font-semibold text-gray-500">Vendedores</p></div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy/10 text-navy"><Users className="h-5 w-5" /></span>
          <div><p className="text-2xl font-extrabold text-gray-900">{admins.length}</p><p className="text-xs font-semibold text-gray-500">Administradores</p></div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">Tienda</th>
                <th className="px-4 py-3">Registro</th>
                <th className="px-4 py-3 text-right">Pedidos</th>
                <th className="px-4 py-3 text-right">Total comprado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-bold text-gray-600">{u.name.slice(0, 1)}</span>
                      <div>
                        <p className="font-semibold text-gray-800">{u.name}</p>
                        <p className="text-xs text-gray-400">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${roleBadge(u.role)}`}>{ROLE_LABEL[u.role]}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">{u.store_name ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-gray-500">{fmtDate(u.created_at)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-gray-700">{u.orders_count}</td>
                  <td className="px-4 py-3 text-right font-semibold text-gray-700">{fmtARS(u.orders_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
