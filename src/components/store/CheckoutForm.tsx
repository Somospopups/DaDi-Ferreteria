"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CreditCard, Landmark, Banknote, Truck, Store, Loader2, UserPlus, ChevronDown } from "lucide-react";
import { readCart, clearCart, CART_EVENT, cartSubtotal, type CartItem } from "@/lib/cart";
import { fmtARS, FREE_SHIPPING_FROM, SHIPPING_COST } from "@/lib/format";
import { placeOrderAction } from "@/lib/actions/orders";

const PROVINCES = ["Córdoba", "Buenos Aires", "CABA", "Santa Fe", "Mendoza", "Entre Ríos", "Tucumán", "Salta", "Neuquén", "Río Negro", "Chaco", "Corrientes", "Misiones", "San Juan", "San Luis", "La Pampa", "Chubut", "Santa Cruz", "Tierra del Fuego", "Catamarca", "La Rioja", "Santiago del Estero", "Formosa", "Jujuy"];

export default function CheckoutForm({
  userName,
  userEmail,
  userPhone = "",
  needsContact = false,
  allowRegistration = true,
  payments = ["Mercado Pago", "Transferencia bancaria", "Tarjeta de crédito", "Efectivo"],
  allowEnvio = true,
  allowRetiro = true,
}: {
  userName: string;
  userEmail: string;
  userPhone?: string;
  needsContact?: boolean;
  allowRegistration?: boolean;
  payments?: string[];
  allowEnvio?: boolean;
  allowRetiro?: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [delivery, setDelivery] = useState<"envio" | "retiro">(allowEnvio ? "envio" : "retiro");
  const [payment, setPayment] = useState(payments[0] ?? "Efectivo");
  const [name, setName] = useState(userName);
  const [email, setEmail] = useState(userEmail);
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("Córdoba");
  const [zip, setZip] = useState("");
  const [phone, setPhone] = useState(userPhone);
  const [notes, setNotes] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState("");
  const [emailInUse, setEmailInUse] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const update = () => setItems(readCart());
    update();
    setLoaded(true);
    window.addEventListener(CART_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(CART_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  const subtotal = cartSubtotal(items);
  const shipping = delivery === "envio" && subtotal < FREE_SHIPPING_FROM ? SHIPPING_COST : 0;
  const total = subtotal + shipping;
  const wantsAccount = Boolean(password || password2);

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
    setEmailInUse(false);
    if (delivery === "envio" && (!address.trim() || !city.trim())) {
      setError("Completá la dirección y la ciudad de entrega.");
      return;
    }
    if (needsContact) {
      if (name.trim().length < 2) {
        setError("Ingresá tu nombre y apellido.");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError("Ingresá un correo electrónico válido.");
        return;
      }
      if (wantsAccount) {
        if (password.length < 6) {
          setError("La contraseña debe tener al menos 6 caracteres.");
          return;
        }
        if (password !== password2) {
          setError("Las contraseñas no coinciden.");
          return;
        }
      }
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
        ...(needsContact ? { name, email, ...(wantsAccount ? { password, password2 } : {}) } : {}),
      });
      if (!res.ok) {
        setError(res.error);
        setEmailInUse(res.code === "email_en_uso");
        return;
      }
      clearCart();
      router.push(`/cuenta/pedidos/${res.orderId}?nuevo=1`);
    });
  }

  const phoneField = (
    <div>
      <label className="label" htmlFor="checkout-phone">Teléfono de contacto</label>
      <input
        id="checkout-phone"
        className="input"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="351 400 0000"
        autoComplete="tel"
      />
    </div>
  );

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
      {needsContact ? (
        <p className="mt-1 text-sm text-gray-500">
          Completá tus datos para coordinar la entrega. <b className="font-semibold text-gray-700">No hace falta registrarte</b> para comprar.
        </p>
      ) : (
        <p className="mt-1 text-sm text-gray-500">Comprás como <span className="font-semibold text-gray-700">{userName}</span> ({userEmail})</p>
      )}

      <form onSubmit={submit} className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]" aria-busy={pending}>
        <div className="space-y-6">
          {needsContact && (
            <section className="card p-5">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-gray-500">1 · Tus datos de contacto</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="checkout-name">Nombre y apellido *</label>
                  <input
                    id="checkout-name"
                    className="input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej: Lucía Fernández"
                    autoComplete="name"
                    required
                  />
                </div>
                <div>
                  <label className="label" htmlFor="checkout-email">Correo electrónico *</label>
                  <input
                    id="checkout-email"
                    type="email"
                    className="input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    autoComplete="email"
                    required
                  />
                </div>
                {phoneField}
              </div>

              {/* Registro opcional: justo debajo de los datos de contacto, reutiliza los datos ya cargados */}
              {allowRegistration && (
                <details
                  className="group mt-4 rounded-xl border border-brand/25 bg-brand-soft/60"
                  onToggle={(e) => {
                    if (!e.currentTarget.open) {
                      setPassword("");
                      setPassword2("");
                    }
                  }}
                >
                  <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-3 text-sm font-bold text-gray-900 [&::-webkit-details-marker]:hidden">
                    <UserPlus className="h-4 w-4 shrink-0 text-brand" />
                    <span>Guardar mi cuenta con estos datos (opcional)</span>
                    <span aria-hidden="true" className="ml-auto flex items-center gap-2">
                      <span className="flex h-5 w-9 items-center rounded-full bg-gray-300 p-0.5 transition-colors group-open:bg-brand">
                        <span className="h-4 w-4 rounded-full bg-white shadow-sm transition-transform group-open:translate-x-4" />
                      </span>
                      <ChevronDown className="h-4 w-4 text-gray-500 transition-transform group-open:rotate-180" />
                    </span>
                  </summary>
                  <div className="border-t border-brand/20 px-4 pb-4 pt-3">
                    <p className="text-xs text-gray-500">
                      Usamos tu nombre, correo y teléfono de arriba. Solo agregá una contraseña para seguir tus pedidos y comprar más rápido la próxima vez.
                    </p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="label" htmlFor="checkout-password">Contraseña (mín. 6 caracteres)</label>
                        <input
                          id="checkout-password"
                          type="password"
                          className="input"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          autoComplete="new-password"
                          minLength={6}
                        />
                      </div>
                      <div>
                        <label className="label" htmlFor="checkout-password2">Repetir contraseña</label>
                        <input
                          id="checkout-password2"
                          type="password"
                          className="input"
                          value={password2}
                          onChange={(e) => setPassword2(e.target.value)}
                          placeholder="••••••••"
                          autoComplete="new-password"
                          minLength={6}
                        />
                      </div>
                    </div>
                  </div>
                </details>
              )}

              <p className="mt-3 text-xs text-gray-400">
                ¿Ya tenés cuenta?{" "}
                <Link href="/cuenta/ingresar?next=/checkout" className="font-semibold text-brand hover:underline">
                  Ingresá para usar tus datos guardados
                </Link>
                . Tu carrito se conserva.
              </p>
            </section>
          )}

          {/* Delivery */}
          <section className="card p-5">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-gray-500">
              {needsContact ? "2" : "1"} · Modalidad de entrega
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {allowEnvio && (
                <button
                  type="button"
                  aria-pressed={delivery === "envio"}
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
                  aria-pressed={delivery === "retiro"}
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
                  <label className="label" htmlFor="checkout-address">Dirección de entrega *</label>
                  <input
                    id="checkout-address"
                    className="input"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Calle, número, piso/depto, obra"
                    autoComplete="street-address"
                    required
                  />
                </div>
                <div>
                  <label className="label" htmlFor="checkout-city">Ciudad *</label>
                  <input
                    id="checkout-city"
                    className="input"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Ej: Córdoba"
                    autoComplete="address-level2"
                    required
                  />
                </div>
                <div>
                  <label className="label" htmlFor="checkout-province">Provincia</label>
                  <select id="checkout-province" className="input" value={province} onChange={(e) => setProvince(e.target.value)} autoComplete="address-level1">
                    {PROVINCES.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="checkout-zip">Código postal</label>
                  <input
                    id="checkout-zip"
                    className="input"
                    value={zip}
                    onChange={(e) => setZip(e.target.value)}
                    placeholder="5000"
                    autoComplete="postal-code"
                  />
                </div>
                {!needsContact && phoneField}
              </div>
            )}
            <div className="mt-4">
              <label className="label" htmlFor="checkout-notes">Notas para el vendedor (opcional)</label>
              <textarea id="checkout-notes" className="input min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Horario de entrega, referencias, aclaraciones…" />
            </div>
          </section>

          {/* Payment */}
          <section className="card p-5">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-gray-500">
              {needsContact ? "3" : "2"} · Medio de pago
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {payOptions.map((o) => (
                <button
                  key={o.v}
                  type="button"
                  aria-pressed={payment === o.v}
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
              <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700" role="alert">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {error}
                  {emailInUse && (
                    <>
                      {" "}
                      <Link href="/cuenta/ingresar?next=/checkout" className="underline">Ingresar</Link>
                    </>
                  )}
                </span>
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
