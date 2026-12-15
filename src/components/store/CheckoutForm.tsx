"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CreditCard, Landmark, Banknote, Truck, Store, Loader2 } from "lucide-react";
import { readCart, clearCart, CART_EVENT, cartSubtotal, type CartItem } from "@/lib/cart";
import { fmtARS, FREE_SHIPPING_FROM, SHIPPING_COST } from "@/lib/format";
import { placeOrderAction } from "@/lib/actions/orders";

const PROVINCES = ["Córdoba", "Buenos Aires", "CABA", "Santa Fe", "Mendoza", "Entre Ríos", "Tucumán", "Salta", "Neuquén", "Río Negro", "Chaco", "Corrientes", "Misiones", "San Juan", "San Luis", "La Pampa", "Chubut", "Santa Cruz", "Tierra del Fuego", "Catamarca", "La Rioja", "Santiago del Estero", "Formosa", "Jujuy"];

export default function CheckoutForm({
  userName,
  userEmail,
  payments = ["Mercado Pago", "Transferencia bancaria", "Tarjeta de crédito", "Efectivo"],
  allowEnvio = true,
  allowRetiro = true,
}: {
  userName: string;
  userEmail: string;
  payments?: string[];
  allowEnvio?: boolean;
  allowRetiro?: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [delivery, setDelivery] = useState<"envio" | "retiro">(allowEnvio ? "envio" : "retiro");
  const [payment, setPayment] = useState(payments[0] ?? "Efectivo");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("Córdoba");
  const [zip, setZip] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const update = () => setItems(readCart());
    update();
    setLoaded(true);
    window.addEventListener(CART_EVENT, update);
    return () => window.removeEventListener(CART_EVENT, update);
  }, []);

  const subtotal = cartSubtotal(items);
  const shipping = delivery === "envio" && subtotal < FREE_SHIPPING_FROM ? SHIPPING_COST : 0;
  const total = subtotal + shipping;

  if (loaded && items.length === 0) {
    return (
      <div className="container-x flex flex-col items-center py-20 text-center">
        <h1 className="text-2xl font-extrabold text-gray-900">No hay productos para comprar</h1>
        <p className="mt-1 text-sm text-gray-500">Agregá productos al carrito antes de iniciar la compra.</p>
        <Link href="/productos" className="btn-primary mt-5 px-6 py-3">Ir al catálogo</Link>
      </div>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (delivery === "envio" && (!address.trim() || !city.trim())) {
      setError("Completá la dirección y la ciudad de entrega.");
      return;
    }
    startTransition(async () => {
      const res = await placeOrderAction({
        items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
        paymentMethod: payment,
        deliveryMethod: delivery,
        address,
        city,
        province,
        zip,
        phone,
        notes,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      clearCart();
      router.push(`/cuenta/pedidos/${res.orderId}?nuevo=1`);
    });
  }

  const ALL_PAY = [
    { v: "Mercado Pago", icon: CreditCard, desc: "Tarjetas, débito y cuotas según disponibilidad" },
    { v: "Transferencia bancaria", icon: Landmark, desc: "Te enviamos los datos al confirmar el pedido" },
    { v: "Tarjeta de crédito", icon: CreditCard, desc: "Hasta 3 cuotas sin interés con bancos seleccionados" },
    { v: "Efectivo", icon: Banknote, desc: "Al retirar en tienda o contra entrega" },
  ];
  const payOptions = ALL_PAY.filter((o) => payments.includes(o.v));

  return (
    <div className="container-x py-8">
      <Link href="/carrito" className="mb-4 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-brand">
        <ArrowLeft className="h-4 w-4" /> Volver al carrito
      </Link>
      <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">Finalizar compra</h1>
      <p className="mt-1 text-sm text-gray-500">Comprás como <span className="font-semibold text-gray-700">{userName}</span> ({userEmail})</p>

      <form onSubmit={submit} className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {/* Delivery */}
          <section className="card p-5">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-gray-500">1 · Modalidad de entrega</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {allowEnvio && (
                <button
                  type="button"
                  onClick={() => setDelivery("envio")}
                  className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left transition ${delivery === "envio" ? "border-brand bg-brand-soft" : "border-gray-200 hover:border-gray-300"}`}
                >
                  <Truck className={`mt-0.5 h-5 w-5 shrink-0 ${delivery === "envio" ? "text-brand" : "text-gray-400"}`} />
                  <span>
                    <span className="block text-sm font-bold text-gray-900">Envío a obra o domicilio</span>
                    <span className="block text-xs text-gray-500">Gratis desde {fmtARS(FREE_SHIPPING_FROM)} · si no, {fmtARS(SHIPPING_COST)}</span>
                  </span>
                </button>
              )}
              {allowRetiro && (
                <button
                  type="button"
                  onClick={() => setDelivery("retiro")}
                  className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left transition ${delivery === "retiro" ? "border-brand bg-brand-soft" : "border-gray-200 hover:border-gray-300"}`}
                >
                  <Store className={`mt-0.5 h-5 w-5 shrink-0 ${delivery === "retiro" ? "text-brand" : "text-gray-400"}`} />
                  <span>
                    <span className="block text-sm font-bold text-gray-900">Retiro en tienda</span>
                    <span className="block text-xs text-gray-500">Sin cargo · coordiná con el vendedor</span>
                  </span>
                </button>
              )}
              {!allowEnvio && !allowRetiro && (
                <p className="rounded-xl border border-yellow bg-yellow/20 p-4 text-sm font-semibold text-ink">
                  Las entregas están pausadas por el momento. Consultanos por WhatsApp.
                </p>
              )}
            </div>

            {delivery === "envio" && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="label">Dirección de entrega *</label>
                  <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle, número, piso/depto, obra" />
                </div>
                <div>
                  <label className="label">Ciudad *</label>
                  <input className="input" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ej: Córdoba" />
                </div>
                <div>
                  <label className="label">Provincia</label>
                  <select className="input" value={province} onChange={(e) => setProvince(e.target.value)}>
                    {PROVINCES.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Código postal</label>
                  <input className="input" value={zip} onChange={(e) => setZip(e.target.value)} placeholder="5000" />
                </div>
                <div>
                  <label className="label">Teléfono de contacto</label>
                  <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="351 400 0000" />
                </div>
              </div>
            )}
            <div className="mt-4">
              <label className="label">Notas para el vendedor (opcional)</label>
              <textarea className="input min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Horario de entrega, referencias, aclaraciones…" />
            </div>
          </section>

          {/* Payment */}
          <section className="card p-5">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-gray-500">2 · Medio de pago</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {payOptions.map((o) => (
                <button
                  key={o.v}
                  type="button"
                  onClick={() => setPayment(o.v)}
                  className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left transition ${payment === o.v ? "border-brand bg-brand-soft" : "border-gray-200 hover:border-gray-300"}`}
                >
                  <o.icon className={`mt-0.5 h-5 w-5 shrink-0 ${payment === o.v ? "text-brand" : "text-gray-400"}`} />
                  <span>
                    <span className="block text-sm font-bold text-gray-900">{o.v}</span>
                    <span className="block text-xs text-gray-500">{o.desc}</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              Demo: el pago no se procesa realmente. El pedido queda registrado como <b>pendiente</b> para que el vendedor lo gestione.
            </p>
          </section>
        </div>

        {/* Summary */}
        <aside className="h-fit">
          <div className="card sticky top-32 p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500">Tu pedido ({items.reduce((a, i) => a + i.qty, 0)} ítems)</h2>
            <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1 thin-scroll">
              {items.map((it) => (
                <li key={it.productId} className="flex justify-between gap-2 text-sm">
                  <span className="line-clamp-2 text-gray-600">
                    <b className="text-gray-800">{it.qty}×</b> {it.name}
                  </span>
                  <span className="shrink-0 font-semibold">{fmtARS(it.price * it.qty)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-t border-gray-100 pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-500">Subtotal</dt>
                <dd className="font-semibold">{fmtARS(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Envío</dt>
                <dd className="font-semibold">{shipping === 0 ? "Gratis" : fmtARS(shipping)}</dd>
              </div>
              <div className="flex justify-between border-t border-gray-100 pt-2 text-base">
                <dt className="font-bold">Total</dt>
                <dd className="font-extrabold text-brand">{fmtARS(total)}</dd>
              </div>
            </dl>

            {error && (
              <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
              </p>
            )}

            <button type="submit" disabled={pending || items.length === 0} className="btn-primary mt-4 w-full py-3 text-base">
              {pending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Procesando…
                </>
              ) : (
                <>Confirmar pedido · {fmtARS(total)}</>
              )}
            </button>
            <p className="mt-3 text-center text-[11px] text-gray-400">
              Al confirmar aceptás los términos y condiciones y la política de devoluciones (Ley 24.240).
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
