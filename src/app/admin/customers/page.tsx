import { redirect } from "next/navigation";
import { ShieldCheck, Users, Store } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { homeFor, resolveStaff, type StaffKind } from "@/lib/panel";
import StaffUserModal from "@/components/admin/StaffUserModal";
import StaffTable, { type StaffRow } from "@/components/admin/StaffTable";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Equipo — Dueño" };

type Row = {
  id: number; name: string; email: string; role: string; phone: string | null; created_at: string;
  is_owner: number | null; staff_kind: string | null; perms: string | null;
  store_name: string | null;
};

export default async function AdminCustomersPage() {
  const session = await requirePanelUser();
  // v28: la gestión del equipo es exclusiva del DUEÑO
  if (!session.owner) redirect(homeFor(session));
  const db = await getDb();

  const rows = await db.all(`SELECT u.*,
              (SELECT s.name FROM stores s WHERE s.owner_user_id = u.id LIMIT 1) AS store_name
       FROM users u ORDER BY u.id`) as Row[];

  // equipo del panel: dueño + administrativos + caja + vendedores
  const staff = rows
    .filter((r) => r.role === "admin" || r.role === "vendor")
    .map((r) => ({ row: r, ...resolveStaff(r) }))
    .sort((a, b) => Number(b.owner) - Number(a.owner) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.row.id - b.row.id);

  const owners = staff.filter((s) => s.owner);
  const rest = staff.filter((s) => !s.owner);
  const byKind = (k: StaffKind) => rest.filter((s) => s.kind === k).length;

  const staffRows: StaffRow[] = staff.map(({ row: u, owner, kind, perms }) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    kind,
    perms,
    owner,
    store_name: u.store_name,
    created_at: u.created_at,
  }));

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Equipo" icon={<ShieldCheck className="h-6 w-6" />} description="Creá usuarios con su tipo y elegí qué funciones tiene cada uno. Esta pantalla la ves solo vos." actions={<StaffUserModal />} />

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
            <h3 className="font-bold text-gray-900">Con acceso al panel</h3>
            <p className="text-xs text-gray-500">El dueño tiene acceso a absolutamente todo. Cada usuario entra solo a las funciones tildadas.</p>
          </div>
        </div>
        <StaffTable rows={staffRows} />
      </div>
    </div>
  );
}

const KIND_ORDER: StaffKind[] = ["administrativo", "caja", "vendedor"];
