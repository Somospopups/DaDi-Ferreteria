"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Minus, Plus, Trash2, ShoppingCart, ArrowRight, Truck } from "lucide-react";
import { readCart, updateQty, removeFromCart, CART_EVENT, cartSubtotal, type CartItem } from "@/lib/cart";
import { fmtARS, FREE_SHIPPING_FROM, SHIPPING_COST } from "@/lib/format";
import { ProductThumb } from "./ProductThumb";

export default function CartView({ loggedIn, comprasOnline = true }: { loggedIn: boolean; comprasOnline?: boolean }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);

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
  const shipping = subtotal >= FREE_SHIPPING_FROM || subtotal === 0 ? 0 : SHIPPING_COST;
  const missingForFree = Math.max(0, FREE_SHIPPING_FROM - subtotal);

  if (!loaded) {
    // v34: sin cartel "Cargando carrito…": silueta suave
    return (
      <div className="container-x animate-pulse py-10" aria-busy="true">
        <div className="h-7 w-44 rounded bg-gray-200/70" />
        <div className="mt-6 space-y-3">
          <div className="h-20 rounded-xl border border-gray-100 bg-white" />
          <div className="h-20 rounded-xl border border-gray-100 bg-white" />
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="container-x flex flex-col items-center justify-center py-20 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-light text-brand">
          <ShoppingCart className="h-8 w-8" />
        </span>
        <h1 className="mt-4 text-2xl font-extrabold text-gray-900">Tu carrito está vacío</h1>
        <p className="mt-1 max-w-sm text-sm text-gray-500">Explorá el catálogo y agregá los materiales que necesitás para tu obra.</p>
        <Link href="/productos" className="btn-primary mt-5 px-6 py-3">Explorar productos</Link>
      </div>
    );
  }

  return (
    <div className="container-x py-8">
      <h1 className="mb-6 text-3xl font-extrabold tracking-tight text-gray-900">Tu carrito</h1>
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="card divide-y divide-gray-100">
          {items.map((it) => (
            <div key={it.productId} className="flex gap-4 p-4">
              <Link href={`/productos/${it.slug}`} className="block h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-gray-50">
                <ProductThumb image={it.image} name={it.name} className="h-full w-full" />
              </Link>
              <div className="flex flex-1 flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{it.storeName}</p>
                    <Link href={`/productos/${it.slug}`} className="text-sm font-semibold leading-snug text-gray-800 hover:text-brand">
                      {it.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-gray-500">{fmtARS(it.price)} por {it.unit}</p>
                  </div>
                  <button
                    onClick={() => removeFromCart(it.productId)}
                    className="rounded-md p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label="Quitar del carrito"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-auto flex items-center justify-between pt-2">
                  <div className="flex items-center rounded-lg border border-gray-200">
                    <button onClick={() => updateQty(it.productId, it.qty - 1)} className="flex h-8 w-8 items-center justify-center text-gray-500 hover:bg-gray-100" aria-label="Restar">
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={it.qty}
                      onChange={(e) => updateQty(it.productId, Math.max(1, Number(e.target.value) || 1))}
                      className="h-8 w-12 border-x border-gray-200 text-center text-sm font-semibold outline-none"
                    />
                    <button onClick={() => updateQty(it.productId, it.qty + 1)} className="flex h-8 w-8 items-center justify-center text-gray-500 hover:bg-gray-100" aria-label="Sumar">
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-base font-extrabold text-gray-900">{fmtARS(it.price * it.qty)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        <aside className="h-fit space-y-4">
          <div className="card p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500">Resumen</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-500">Subtotal</dt>
                <dd className="font-semibold">{fmtARS(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Envío estimado</dt>
                <dd className="font-semibold">{shipping === 0 ? "Gratis" : fmtARS(shipping)}</dd>
              </div>
              <div className="flex justify-between border-t border-gray-100 pt-2 text-base">
                <dt className="font-bold">Total</dt>
                <dd className="font-extrabold text-brand">{fmtARS(subtotal + shipping)}</dd>
              </div>
            </dl>

            {missingForFree > 0 ? (
              <p className="mt-4 flex items-start gap-2 rounded-lg bg-brand-soft p-3 text-xs text-gray-600">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <span>
                  Sumá <b>{fmtARS(missingForFree)}</b> más y tu envío es <b>gratis</b>.
                </span>
              </p>
            ) : (
              <p className="mt-4 flex items-start gap-2 rounded-lg bg-brand-light p-3 text-xs text-brand-dark">
                <Truck className="mt-0.5 h-4 w-4 shrink-0" /> ¡Tenés envío gratis en tu pedido!
              </p>
            )}

            {comprasOnline ? (
              <Link href={loggedIn ? "/checkout" : "/cuenta/ingresar?next=/checkout"} className="btn-primary mt-4 w-full py-3 text-base">
                {loggedIn ? "Iniciar compra" : "Ingresá para comprar"} <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <p className="mt-4 rounded-lg bg-yellow/25 p-3 text-center text-sm font-bold text-ink">
                Compras online pausadas · Escribinos al WhatsApp 3583 404-907
              </p>
            )}
            <Link href="/productos" className="btn-ghost mt-2 w-full">Seguir comprando</Link>
          </div>
          <p className="px-1 text-xs text-gray-400">
            El costo de envío definitivo se confirma al elegir la modalidad de entrega en el checkout. Retiro en tienda sin cargo.
          </p>
        </aside>
      </div>
    </div>
  );
}
