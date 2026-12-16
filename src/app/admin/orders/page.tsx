import Link from "next/link";
import { redirect } from "next/navigation";
import { can, homeFor } from "@/lib/panel";
import { ArrowRight, ShoppingCart, Truck, Store } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { listOrdersPanel } from "@/lib/queries";
import { fmtARS, fmtDate, ORDER_STATUSES, ORDER_STATUS_LABEL, ORDER_STATUS_STYLE, type OrderStatus } from "@/lib/format";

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
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">Pedidos</h2>
        <p className="text-sm text-gray-500">
          {rows.length} pedidos {sp.status ? `en estado "${ORDER_STATUS_LABEL[sp.status as OrderStatus] ?? sp.status}"` : "en total"}
          {isVendor ? " con productos de tu tienda" : ""}
        </p>
      </div>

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

      <div className="card overflow-hidden">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-4 py-3">Pedido</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Entrega</th>
                <th className="px-4 py-3">Pago</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((o) => (
                <tr key={o.id} className="hover:bg-gray-50/60">
                  <td className="px-4 py-3 font-bold text-navy">#{o.id}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-gray-800">{o.user_name}</p>
                    <p className="text-xs text-gray-400">{o.user_email}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{fmtDate(o.created_at)}</td>
                  <td className="px-4 py-3 text-gray-600">
                    <span className="flex items-center gap-1.5 text-xs font-medium">
                      {o.delivery_method === "envio" ? <Truck className="h-3.5 w-3.5 text-gray-400" /> : <Store className="h-3.5 w-3.5 text-gray-400" />}
                      {o.delivery_method === "envio" ? o.city ?? "Envío" : "Retiro"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500">{o.payment_method}</td>
                  <td className="px-4 py-3 text-right font-extrabold">{fmtARS(o.total)}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${ORDER_STATUS_STYLE[o.status as OrderStatus] ?? "bg-gray-100 text-gray-600"}`}>
                      {ORDER_STATUS_LABEL[o.status as OrderStatus] ?? o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/admin/orders/${o.id}`} className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
                      Gestionar <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center">
                    <ShoppingCart className="mx-auto h-8 w-8 text-gray-300" />
                    <p className="mt-2 text-sm text-gray-500">No hay pedidos con este filtro.</p>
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
