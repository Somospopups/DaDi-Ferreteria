"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, MapPin, CreditCard, Truck, Store, Phone, Clock, User } from "lucide-react";
import { fmtARS, fmtDateTime, ORDER_STATUS_LABEL, ORDER_STATUS_STYLE, type OrderStatus } from "@/lib/format";
import { getOrderDetailAction } from "@/lib/actions/customers";
import { updateOrderStatusAction } from "@/lib/actions/admin";
import { ProductThumb } from "@/components/store/ProductThumb";
import { ORDER_STATUSES } from "@/lib/format";

type Order = {
  id: number; status: string; subtotal: number; shipping: number; total: number;
  payment_method: string | null; delivery_method: string | null;
  address: string | null; city: string | null; province: string | null; zip: string | null;
  phone: string | null; notes: string | null; created_at: string;
  user_name?: string; user_email?: string;
};
type Item = {
  id: number; product_name: string; unit: string | null; image: string | null;
  unit_price: number; quantity: number; line_total: number; store_name?: string;
};

/** Pedido completo (ítems, entrega, pago, estado), para ver DENTRO de la ficha del cliente */
export default function PedidoInline({ orderId, onLoaded }: { orderId: number; onLoaded?: (id: number) => void }) {
  const [d, setD] = useState<{ order: Order; items: Item[] } | null>(null);
  const [err, setErr] = useState("");
  const [status, setStatus] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [smsg, setSmsg] = useState("");

  const loadedRef = useRef(false);
  const load = useCallback(async () => {
    const res = await getOrderDetailAction(orderId);
    if (res.ok) {
      setD({ order: res.order as Order, items: res.items as unknown as Item[] });
      setStatus(res.order.status);
      setErr("");
      if (!loadedRef.current) { loadedRef.current = true; onLoaded?.(orderId); }
    } else setErr(res.error);
  }, [orderId, onLoaded]);

  useEffect(() => { load(); }, [load]);

  async function changeStatus(next: string) {
    setStatus(next);
    setSmsg("");
    setSaving(true);
    const res = await updateOrderStatusAction(orderId, next);
    setSaving(false);
    if (!res.ok) {
      setSmsg(res.error ?? "No se pudo cambiar el estado.");
      setStatus(d?.order.status ?? next);
      return;
    }
    setSmsg("Estado actualizado ✓");
    window.setTimeout(() => setSmsg(""), 2200);
    if (d) setD({ ...d, order: { ...d.order, status: next } });
  }

  if (!d) {
    // v34: sin cartel "Cargando pedido…": silueta suave mientras llega
    if (err) {
      return (
        <div className="flex items-center gap-2 rounded-xl border border-gray-100 bg-white px-4 py-10 text-sm font-bold text-gray-600">
          <AlertCircle className="h-4 w-4 text-rose-600" /> {err}
        </div>
      );
    }
    return (
      <div className="animate-pulse space-y-4" aria-busy="true">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="h-6 w-40 rounded bg-gray-200/70" />
            <div className="h-4 w-56 rounded bg-gray-100" />
          </div>
          <div className="h-10 w-44 rounded-lg bg-gray-100" />
        </div>
        <div className="h-64 rounded-xl border border-gray-100 bg-white" />
      </div>
    );
  }

  const { order, items } = d;

  return (
    <div className="space-y-4" data-testid="pedido-inline">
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
          <div className="flex items-center gap-2">
            <select value={status} disabled={saving} onChange={(e) => changeStatus(e.target.value)} className="input w-auto min-w-48 py-2.5 font-semibold">
              {ORDER_STATUSES.map((x) => <option key={x} value={x}>{ORDER_STATUS_LABEL[x]}</option>)}
            </select>
            {saving && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
          </div>
          {smsg && <p className={`mt-1 text-xs font-semibold ${smsg.includes("✓") ? "text-brand-dark" : "text-rose-600"}`}>{smsg}</p>}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_330px]">
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-5 py-3">
            <h3 className="font-bold text-gray-900">Productos del pedido ({items.length})</h3>
          </div>
          <div className="divide-y divide-gray-100">
            {items.map((it) => (
              <div key={it.id} className="flex items-center gap-4 px-5 py-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-gray-50">
                  <ProductThumb image={it.image} name={it.product_name} className="h-full w-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-800">{it.product_name}</p>
                  <p className="text-xs text-gray-500">{it.store_name} · {it.quantity} × {fmtARS(it.unit_price)} por {it.unit}</p>
                </div>
                <p className="text-sm font-extrabold text-gray-900">{fmtARS(it.line_total)}</p>
              </div>
            ))}
          </div>
          <div className="border-t border-gray-100 bg-bone/60 px-5 py-4">
            <dl className="ml-auto w-full max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">Subtotal</dt><dd className="font-semibold">{fmtARS(order.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Envío</dt><dd className="font-semibold">{order.shipping === 0 ? "Gratis" : fmtARS(order.shipping)}</dd></div>
              <div className="flex justify-between border-t border-gray-200 pt-1.5 text-base">
                <dt className="font-bold">Total</dt>
                <dd className="font-extrabold text-brand">{fmtARS(order.total)}</dd>
              </div>
            </dl>
          </div>
        </section>

        <aside className="space-y-3">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="mb-2 flex items-center gap-2 font-bold text-gray-900"><User className="h-4 w-4 text-brand" /> Cliente</h3>
            <p className="text-sm font-bold text-gray-900">{order.user_name}</p>
            <p className="text-xs text-gray-500">{order.user_email}</p>
            {order.phone && <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-600"><Phone className="h-3.5 w-3.5" /> {order.phone}</p>}
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="mb-2 flex items-center gap-2 font-bold text-gray-900">
              {order.delivery_method === "envio" ? <Truck className="h-4 w-4 text-brand" /> : <Store className="h-4 w-4 text-brand" />}
              Entrega
            </h3>
            <p className="text-sm font-semibold text-gray-800">{order.delivery_method === "envio" ? "Envío a domicilio / obra" : "Retiro en tienda"}</p>
            {order.delivery_method === "envio" && (
              <p className="mt-1 flex items-start gap-1.5 text-sm text-gray-600">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                <span>{order.address}{order.city ? `, ${order.city}` : ""}{order.province ? `, ${order.province}` : ""}{order.zip ? ` (CP ${order.zip})` : ""}</span>
              </p>
            )}
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="mb-2 flex items-center gap-2 font-bold text-gray-900"><CreditCard className="h-4 w-4 text-brand" /> Pago</h3>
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
