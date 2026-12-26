import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckCircle2, ArrowLeft, MapPin, CreditCard, Truck, Store, Clock } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getOrderWithItems } from "@/lib/queries";
import { isFeatureOn } from "@/lib/settings";
import { fmtARS, fmtDateTime, ORDER_STATUS_LABEL, ORDER_STATUS_STYLE, type OrderStatus } from "@/lib/format";
import { ProductThumb } from "@/components/store/ProductCard";
import GuestUpgradeForm from "@/components/store/GuestUpgradeForm";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nuevo?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const session = await requireUser(`/cuenta/pedidos/${id}`);
  if (session.role !== "buyer") redirect("/admin");

  const data = await getOrderWithItems(Number(id));
  if (!data || data.order.user_id !== session.uid) notFound();
  const { order, items } = data;

  const steps = ["pendiente", "confirmado", "en_preparacion", "enviado", "entregado"];
  const currentIdx = steps.indexOf(order.status);
  const cancelled = order.status === "cancelado";

  return (
    <div className="container-x py-8">
      {sp.nuevo === "1" && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-brand/30 bg-brand-light p-4">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-brand-dark" />
          <div>
            <p className="font-bold text-brand-dark">¡Pedido confirmado!</p>
            <p className="text-sm text-brand-dark">
              Registramos tu pedido <b>#{order.id}</b>. El vendedor va a contactarte para coordinar el pago y la entrega.
            </p>
          </div>
        </div>
      )}

      {session.isGuest && (await isFeatureOn("registro_clientes")) && (
        <div className="mb-6">
          <GuestUpgradeForm name={order.user_name ?? session.name} email={order.user_email ?? session.email} />
        </div>
      )}

      <Link href="/cuenta/pedidos" className="mb-4 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-brand">
        <ArrowLeft className="h-4 w-4" /> Volver a mis compras
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">Pedido #{order.id}</h1>
          <p className="mt-1 text-sm text-gray-500">Realizado el {fmtDateTime(order.created_at)}</p>
        </div>
        <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${ORDER_STATUS_STYLE[order.status as OrderStatus] ?? "bg-gray-100 text-gray-600"}`}>
          {ORDER_STATUS_LABEL[order.status as OrderStatus] ?? order.status}
        </span>
      </div>

      {/* Timeline */}
      {!cancelled ? (
        <div className="card mt-6 p-5">
          <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-gray-500">Seguimiento del pedido</h2>
          <ol className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-0">
            {steps.map((s, i) => {
              const done = i <= currentIdx;
              return (
                <li key={s} className="flex items-center gap-3 sm:flex-1 sm:flex-col sm:gap-2 sm:text-center">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? "bg-brand text-white" : "bg-gray-100 text-gray-400"} ${i < steps.length - 1 ? "sm:relative sm:z-10" : ""}`}>
                    {i + 1}
                  </span>
                  <div className="sm:flex sm:w-full sm:flex-col sm:items-center">
                    <span className={`text-sm font-semibold ${done ? "text-gray-900" : "text-gray-400"}`}>{ORDER_STATUS_LABEL[s as OrderStatus]}</span>
                  </div>
                  {i < steps.length - 1 && <span className={`hidden h-0.5 flex-1 sm:block sm:w-full ${i < currentIdx ? "bg-brand" : "bg-gray-200"}`} />}
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">
          Este pedido fue cancelado. Si tenés dudas, contactá al vendedor de la tienda.
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* Items */}
        <section className="card p-5">
          <h2 className="mb-3 text-lg font-bold text-gray-900">Productos ({items.length})</h2>
          <div className="divide-y divide-gray-100">
            {items.map((it) => (
              <div key={it.id} className="flex items-center gap-4 py-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-gray-50">
                  <ProductThumb image={it.image} name={it.product_name} className="h-full w-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-gray-800">{it.product_name}</p>
                  <p className="text-xs text-gray-500">
                    {it.store_name} · {it.quantity} × {fmtARS(it.unit_price)} por {it.unit}
                  </p>
                </div>
                <p className="text-sm font-extrabold text-gray-900">{fmtARS(it.line_total)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Summary */}
        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-gray-500">Resumen de pago</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">Subtotal</dt><dd className="font-semibold">{fmtARS(order.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Envío</dt><dd className="font-semibold">{order.shipping === 0 ? "Gratis" : fmtARS(order.shipping)}</dd></div>
              <div className="flex justify-between border-t border-gray-100 pt-2 text-base"><dt className="font-bold">Total</dt><dd className="font-extrabold text-brand">{fmtARS(order.total)}</dd></div>
            </dl>
            <div className="mt-4 space-y-2 border-t border-gray-100 pt-3 text-sm">
              <p className="flex items-center gap-2 text-gray-600"><CreditCard className="h-4 w-4 text-brand" /> {order.payment_method}</p>
              <p className="flex items-center gap-2 text-gray-600">
                {order.delivery_method === "envio" ? <Truck className="h-4 w-4 text-brand" /> : <Store className="h-4 w-4 text-brand" />}
                {order.delivery_method === "envio" ? "Envío a domicilio" : "Retiro en tienda"}
              </p>
              {order.delivery_method === "envio" && (
                <p className="flex items-start gap-2 text-gray-600">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  <span>
                    {order.address}
                    {order.city ? `, ${order.city}` : ""}
                    {order.province ? `, ${order.province}` : ""}
                    {order.zip ? ` (CP ${order.zip})` : ""}
                  </span>
                </p>
              )}
              {order.notes && (
                <p className="flex items-start gap-2 text-gray-600">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> <span className="italic">“{order.notes}”</span>
                </p>
              )}
            </div>
          </div>
          <Link href="/productos" className="btn-outline w-full">Volver a comprar</Link>
        </aside>
      </div>
    </div>
  );
}
