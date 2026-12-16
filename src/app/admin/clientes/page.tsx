import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { can, homeFor } from "@/lib/panel";
import { getDb } from "@/lib/db";
import { fichaQueries, buildFichaData, type FichaResults } from "@/lib/ficha-server";
import type { CustomerFichaData } from "@/lib/customer-types";
import CustomerList, { type CustomerRow } from "@/components/admin/CustomerList";
import NewCustomerButton from "@/components/admin/NewCustomerButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clientes — Admin" };

export default async function AdminClientesPage({
  searchParams,
}: {
  searchParams: Promise<{ ficha?: string }>;
}) {
  const session = await requirePanelUser();
  // la ficha también se abre desde Facturación (por eso alcanza con una de las dos funciones)
  if (!can(session, "clientes") && !can(session, "facturacion")) redirect(homeFor(session));
  const db = await getDb();

  // v28: qué puede hacer dentro de la ficha (dueño → ambas)
  const perms = {
    clientes: can(session, "clientes"),
    facturacion: can(session, "facturacion"),
  };

  // v34: si la URL trae ?ficha=N (enlace directo, recarga, "atrás"), la ficha se carga
  // ACÁ en el servidor y llega armada: aparece de una, sin pantalla de espera.
  // Además la lista de clientes y la ficha salen JUNTAS en un solo viaje a la base.
  const sp = await searchParams;
  const fichaId = Number(sp?.ficha);
  const wantFicha = Number.isInteger(fichaId) && fichaId > 0 ? fichaId : null;

  const results = await db.allMany<[CustomerRow[], ...unknown[]]>([
    {
      sql: `SELECT u.id, u.name, u.email, u.phone, u.city, u.cuit, u.created_at,
              (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders_count,
              COALESCE((SELECT SUM(o.total) FROM orders o WHERE o.user_id = u.id AND o.status != 'cancelado'),0) AS orders_total,
              (SELECT MAX(o.created_at) FROM orders o WHERE o.user_id = u.id) AS last_order,
              (SELECT COUNT(*) FROM customer_notes n WHERE n.user_id = u.id) AS notes_count,
              COALESCE((SELECT SUM(o.total) FROM orders o WHERE o.user_id = u.id AND o.status != 'cancelado' AND COALESCE(o.paid,0) = 0),0) AS debt_total,
              (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id AND o.status != 'cancelado' AND COALESCE(o.paid,0) = 0) AS debt_count
       FROM users u WHERE u.role = 'buyer' ORDER BY u.name COLLATE NOCASE`,
    },
    ...(wantFicha ? fichaQueries(wantFicha) : []),
  ]);

  const rows = results[0] as CustomerRow[];
  let initialFicha: CustomerFichaData | null = null;
  if (wantFicha) {
    const built = buildFichaData(results.slice(1) as FichaResults);
    if (built.ok) initialFicha = built.data;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-gray-900">
            <Users className="h-6 w-6 text-brand" /> Clientes
          </h2>
          <p className="text-sm text-gray-500">
            Datos, compras, remitos, notas de crédito y anotaciones en un solo lugar.
          </p>
        </div>
        {perms.clientes && <NewCustomerButton />}
      </div>

      <CustomerList rows={rows} perms={perms} initialFicha={initialFicha} />
    </div>
  );
}
