import { redirect } from "next/navigation";
import { ShieldCheck, UserPlus, ShoppingBag, Store, Users } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { fmtDate, fmtARS, ROLE_LABEL } from "@/lib/format";
import { homeFor, KIND_LABEL, FUNCS, resolveStaff, type FuncKey, type StaffKind } from "@/lib/panel";
import StaffUserModal from "@/components/admin/StaffUserModal";
import StaffUserActions from "@/components/admin/StaffUserActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Usuarios — Dueño" };

type Row = {
  id: number; name: string; email: string; role: string; phone: string | null; created_at: string;
  is_owner: number | null; staff_kind: string | null; perms: string | null;
  orders_count: number; orders_total: number; store_name: string | null;
};

const KIND_BADGE: Record<StaffKind, string> = {
  administrativo: "bg-navy/10 text-navy",
  caja: "bg-yellow/30 text-ink",
  vendedor: "bg-brand-light text-brand-dark",
};

export default async function AdminCustomersPage() {
  const session = await requirePanelUser();
  // v28: la gestión de usuarios es exclusiva del DUEÑO
  if (!session.owner) redirect(homeFor(session));
  const db = await getDb();

  const rows = await db.all(`SELECT u.*,
              (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders_count,
              COALESCE((SELECT SUM(o.total) FROM orders o WHERE o.user_id = u.id AND o.status != 'cancelado'),0) AS orders_total,
              (SELECT s.name FROM stores s WHERE s.owner_user_id = u.id LIMIT 1) AS store_name
       FROM users u ORDER BY u.id`) as Row[];

  const buyers = rows.filter((r) => r.role === "buyer");
  // equipo del panel: dueño + administrativos + caja + vendedores
  const staff = rows
    .filter((r) => r.role === "admin" || r.role === "vendor")
    .map((r) => ({ row: r, ...resolveStaff(r) }))
    .sort((a, b) => Number(b.owner) - Number(a.owner) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.row.id - b.row.id);

  const owners = staff.filter((s) => s.owner);
  const rest = staff.filter((s) => !s.owner);
  const byKind = (k: StaffKind) => rest.filter((s) => s.kind === k).length;

  const funcLabel = (k: FuncKey) => FUNCS.find((f) => f.key === k)?.label ?? k;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-gray-900">
            <ShieldCheck className="h-6 w-6 text-amber" /> Usuarios y permisos
          </h2>
          <p className="text-sm text-gray-500">
            Solo vos (dueño) ves esta pantalla. Creá usuarios del equipo con su tipo y elegí qué funciones tiene cada uno.
          </p>
        </div>
        <StaffUserModal />
      </div>

      {/* Tarjetas resumen */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="card flex items-center gap-4 p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-yellow"><ShieldCheck className="h-5 w-5" /></span>
          <div><p className="text-2xl font-extrabold text-gray-900">{owners.length}</p><p className="text-xs font-semibold text-gray-500">Dueño{owners.length === 1 ? "" : "s"}</p></div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy/10 text-navy"><Users className="h-5 w-5" /></span>
          <div><p className="text-2xl font-extrabold text-gray-900">{byKind("administrativo")}</p><p className="text-xs font-semibold text-gray-500">Administrativos</p></div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-yellow/30 text-ink"><Users className="h-5 w-5" /></span>
          <div><p className="text-2xl font-extrabold text-gray-900">{byKind("caja")}</p><p className="text-xs font-semibold text-gray-500">Caja</p></div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-light text-brand"><Store className="h-5 w-5" /></span>
          <div><p className="text-2xl font-extrabold text-gray-900">{byKind("vendedor")}</p><p className="text-xs font-semibold text-gray-500">Vendedores</p></div>
        </div>
      </div>

      {/* Equipo del panel */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
          <div>
            <h3 className="font-bold text-gray-900">Equipo con acceso al panel</h3>
            <p className="text-xs text-gray-500">El dueño tiene acceso a absolutamente todo. Cada usuario entra solo a las funciones tildadas.</p>
          </div>
        </div>
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[900px] text-left text-sm" data-testid="staff-table">
            <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Funciones</th>
                <th className="px-4 py-3">Tienda</th>
                <th className="px-4 py-3">Registro</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {staff.map(({ row: u, owner, kind, perms }) => (
                <tr key={u.id} className="hover:bg-gray-50/60" data-testid={`staff-row-${u.id}`}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${owner ? "bg-navy" : kind === "vendedor" ? "bg-brand" : "bg-amber"}`}>{u.name.slice(0, 1)}</span>
                      <div>
                        <p className="font-semibold text-gray-800">{u.name}</p>
                        <p className="text-xs text-gray-400">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {owner ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-navy px-2.5 py-1 text-[11px] font-bold text-yellow">
                        <ShieldCheck className="h-3 w-3" /> Dueño
                      </span>
                    ) : (
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${KIND_BADGE[kind]}`}>{KIND_LABEL[kind]}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {owner ? (
                      <span className="text-xs font-bold text-gray-700">Acceso total</span>
                    ) : perms.length === 0 ? (
                      <span className="text-xs font-semibold text-gray-400">Sin funciones</span>
                    ) : (
                      <div className="flex flex-wrap gap-1" data-testid={`staff-perms-${u.id}`}>
                        {perms.map((k) => (
                          <span key={k} className="rounded-md bg-gray-100 px-2 py-0.5 text-[10.5px] font-bold text-gray-600">{funcLabel(k)}</span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">{u.store_name ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-gray-500">{fmtDate(u.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end">
                      <StaffUserActions
                        user={{ id: u.id, name: u.name, email: u.email, kind, perms, owner }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
              {staff.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-gray-400">Todavía no hay usuarios del equipo.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Compradores */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 font-bold text-gray-900"><ShoppingBag className="h-4 w-4 text-amber" /> Cuentas de compradores ({buyers.length})</h3>
            <p className="text-xs text-gray-500">Clientes de la tienda: no entran al panel.</p>
          </div>
        </div>
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">Registro</th>
                <th className="px-4 py-3 text-right">Pedidos</th>
                <th className="px-4 py-3 text-right">Total comprado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {buyers.map((u) => (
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
                    <span className="rounded-full bg-yellow/30 px-2.5 py-1 text-[11px] font-bold text-ink">{ROLE_LABEL[u.role]}</span>
                  </td>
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

const KIND_ORDER: StaffKind[] = ["administrativo", "caja", "vendedor"];
