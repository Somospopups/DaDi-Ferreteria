import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listOrdersByUser } from "@/lib/queries";
import { fmtARS, fmtDate, ORDER_STATUS_LABEL, ORDER_STATUS_STYLE, type OrderStatus } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mis compras" };

export default async function MisPedidosPage() {
  const session = await requireUser("/cuenta/pedidos");
  if (session.role !== "buyer") redirect("/admin");
  const orders = await listOrdersByUser(session.uid);
  const db = await getDb();
  const counts = new Map<number, number>();
  await Promise.all(
    orders.map(async (o) => {
      const r = await db.get<{ c: number }>("SELECT COUNT(*) AS c FROM order_items WHERE order_id = ?", o.id);
      counts.set(o.id, r?.c ?? 0);
    })
  );

  return (
    <div className="container-x py-8">
      <div className="mb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-brand">Mi cuenta</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-gray-900">Mis compras</h1>
        <p className="mt-1 text-sm text-gray-500">Historial de pedidos realizados en el ecosistema.</p>
      </div>

      {orders.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 p-16 text-center">
          <ShoppingBag className="h-10 w-10 text-gray-300" />
          <p className="text-lg font-bold text-gray-800">Todavía no tenés compras</p>
          <p className="text-sm text-gray-500">Cuando confirmes tu primer pedido lo vas a ver acá con su seguimiento.</p>
          <Link href="/productos" className="btn-primary mt-2">Explorar catálogo</Link>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto thin-scroll">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-4 py-3">Pedido</th>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Ítems</th>
                  <th className="px-4 py-3">Entrega</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map((o) => {
                  const itemsCount = counts.get(o.id) ?? 0;
                  return (
                    <tr key={o.id} className="hover:bg-gray-50/60">
                      <td className="px-4 py-3 font-bold text-gray-900">#{o.id}</td>
                      <td className="px-4 py-3 text-gray-600">{fmtDate(o.created_at)}</td>
                      <td className="px-4 py-3 text-gray-600">{itemsCount}</td>
                      <td className="px-4 py-3 text-gray-600">{o.delivery_method === "envio" ? "Envío a domicilio" : "Retiro en tienda"}</td>
                      <td className="px-4 py-3 font-semibold">{fmtARS(o.total)}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold ${ORDER_STATUS_STYLE[o.status as OrderStatus] ?? "bg-gray-100 text-gray-600"}`}>
                          {ORDER_STATUS_LABEL[o.status as OrderStatus] ?? o.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link href={`/cuenta/pedidos/${o.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
                          Ver detalle <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
