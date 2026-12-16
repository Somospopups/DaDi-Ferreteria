import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, MapPin, CreditCard, Truck, Store, Phone, Clock, User } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { can, homeFor } from "@/lib/panel";
import { getOrderWithItems } from "@/lib/queries";
import { fmtARS, fmtDateTime, ORDER_STATUS_LABEL, ORDER_STATUS_STYLE, type OrderStatus } from "@/lib/format";
import { ProductThumb } from "@/components/store/ProductCard";
import OrderStatusSelect from "@/components/admin/OrderStatusSelect";

export const dynamic = "force-dynamic";

export default async function AdminOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requirePanelUser();
  if (!can(session, "pedidos")) redirect(homeFor(session));
  const data = await getOrderWithItems(Number(id));
  if (!data) notFound();

  const isVendor = session.role === "vendor";
  const { order, items } = data;

  // Vendor can only see orders that include their store's products, and only their lines
  let visibleItems = items;
  if (isVendor) {
    visibleItems = items.filter((it) => it.store_id !== null && it.store_id === session.storeId);
    if (visibleItems.length === 0) redirect("/admin/orders");
  }

  const visibleSubtotal = visibleItems.reduce((a, i) => a + i.line_total, 0);
  const total = isVendor ? visibleSubtotal : order.total;

  return (
    <div className="space-y-5">
      <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-brand">
        <ArrowLeft className="h-4 w-4" /> Volver a pedidos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">Pedido #{order.id}</h2>
          <p className="mt-1 text-sm text-gray-500">Creado el {fmtDateTime(order.created_at)}</p>
          <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-bold ${ORDER_STATUS_STYLE[order.status as OrderStatus] ?? "bg-gray-100 text-gray-600"}`}>
            {ORDER_STATUS_LABEL[order.status as OrderStatus] ?? order.status}
          </span>
        </div>
        <div className="w-full sm:w-auto">
          <p className="label">Cambiar estado del pedido</p>
          <OrderStatusSelect orderId={order.id} current={order.status} />
          {isVendor && <p className="mt-1 text-[11px] text-gray-400">Como vendedor, el estado aplica a todo el pedido del cliente.</p>}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        {/* Items */}
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
            <h3 className="font-bold text-gray-900">Productos del pedido ({visibleItems.length})</h3>
            {isVendor && <span className="text-xs font-semibold text-gray-400">Solo ítems de tu tienda</span>}
          </div>
          <div className="divide-y divide-gray-100">
            {visibleItems.map((it) => (
              <div key={it.id} className="flex items-center gap-4 px-5 py-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-gray-50">
                  <ProductThumb image={it.image} name={it.product_name} className="h-full w-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-800">{it.product_name}</p>
                  <p className="text-xs text-gray-500">
                    {it.store_name} · {it.quantity} × {fmtARS(it.unit_price)} por {it.unit}
                  </p>
                </div>
                <p className="text-sm font-extrabold text-gray-900">{fmtARS(it.line_total)}</p>
              </div>
            ))}
          </div>
          <div className="border-t border-gray-100 bg-gray-50 px-5 py-4">
            <dl className="ml-auto w-full max-w-xs space-y-1.5 text-sm">
              {!isVendor && (
                <>
                  <div className="flex justify-between"><dt className="text-gray-500">Subtotal</dt><dd className="font-semibold">{fmtARS(order.subtotal)}</dd></div>
                  <div className="flex justify-between"><dt className="text-gray-500">Envío</dt><dd className="font-semibold">{order.shipping === 0 ? "Gratis" : fmtARS(order.shipping)}</dd></div>
                </>
              )}
              {isVendor && (
                <div className="flex justify-between"><dt className="text-gray-500">Subtotal de tu tienda</dt><dd className="font-semibold">{fmtARS(visibleSubtotal)}</dd></div>
              )}
              <div className="flex justify-between border-t border-gray-200 pt-1.5 text-base">
                <dt className="font-bold">{isVendor ? "Total tienda" : "Total"}</dt>
                <dd className="font-extrabold text-brand">{fmtARS(total)}</dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Customer & delivery */}
        <aside className="space-y-4">
          <div className="card p-5">
            <h3 className="mb-3 flex items-center gap-2 font-bold text-gray-900"><User className="h-4 w-4 text-brand" /> Cliente</h3>
            <p className="text-sm font-bold text-gray-900">{order.user_name}</p>
            <p className="text-xs text-gray-500">{order.user_email}</p>
            {order.phone && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-600"><Phone className="h-3.5 w-3.5" /> {order.phone}</p>
            )}
          </div>

          <div className="card p-5">
            <h3 className="mb-3 flex items-center gap-2 font-bold text-gray-900">
              {order.delivery_method === "envio" ? <Truck className="h-4 w-4 text-brand" /> : <Store className="h-4 w-4 text-brand" />}
              Entrega
            </h3>
            <p className="text-sm font-semibold text-gray-800">
              {order.delivery_method === "envio" ? "Envío a domicilio / obra" : "Retiro en tienda"}
            </p>
            {order.delivery_method === "envio" && (
              <p className="mt-1 flex items-start gap-1.5 text-sm text-gray-600">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                <span>
                  {order.address}
                  {order.city ? `, ${order.city}` : ""}
                  {order.province ? `, ${order.province}` : ""}
                  {order.zip ? ` (CP ${order.zip})` : ""}
                </span>
              </p>
            )}
          </div>

          <div className="card p-5">
            <h3 className="mb-3 flex items-center gap-2 font-bold text-gray-900"><CreditCard className="h-4 w-4 text-brand" /> Pago</h3>
            <p className="text-sm font-semibold text-gray-800">{order.payment_method}</p>
            {order.notes && (
              <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span className="italic">“{order.notes}”</span>
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
