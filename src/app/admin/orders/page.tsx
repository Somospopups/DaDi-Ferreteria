import Link from "next/link";
import { redirect } from "next/navigation";
import { can, homeFor } from "@/lib/panel";
import { requirePanelUser } from "@/lib/auth";
import { listOrdersPanel } from "@/lib/queries";
import { ORDER_STATUSES, ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/format";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import OrdersTable from "@/components/admin/OrdersTable";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pedidos — Admin" };

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const session = await requirePanelUser();
  if (!can(session, "pedidos")) redirect(homeFor(session));
  const sp = await searchParams;
  const isVendor = session.role === "vendor";
  const storeId = isVendor ? session.storeId : null;

  const rows = await listOrdersPanel(storeId, { status: sp.status, limit: 200 });

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Pedidos"
        description={`${rows.length} pedidos ${sp.status ? `en estado "${ORDER_STATUS_LABEL[sp.status as OrderStatus] ?? sp.status}"` : "en total"}${isVendor ? " con productos de tu tienda" : ""}`}
      />

      {/* Status tabs */}
      <div className="flex flex-wrap gap-2">
        <Link href="/admin/orders" className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${!sp.status ? "bg-navy text-white" : "bg-white text-gray-600 hover:bg-gray-100"}`}>
          Todos
        </Link>
        {ORDER_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/admin/orders?status=${s}`}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${sp.status === s ? "bg-navy text-white" : "bg-white text-gray-600 hover:bg-gray-100"}`}
          >
            {ORDER_STATUS_LABEL[s]}
          </Link>
        ))}
      </div>

      <OrdersTable rows={rows} />
    </div>
  );
}
