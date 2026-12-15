"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, Send, Loader2, CheckCircle2, ShoppingCart, Printer } from "lucide-react";
import { fmtARS, fmtDate } from "@/lib/format";
import { updateQuoteItemAction, requestQuoteAction } from "@/lib/actions/orders";
import { ProductThumb } from "./ProductCard";
import { addToCart } from "@/lib/cart";

type Quote = { id: number; user_id: number; name: string; status: string; created_at: string };
type QuoteItem = { id: number; quote_id: number; product_id: number; quantity: number; p_name: string; p_slug: string; p_price: number; p_unit: string; p_image: string | null; store_name: string | null; store_slug: string | null; store_color: string | null };

export default function QuoteDetailView({ quote, items: initialItems }: { quote: Quote; items: QuoteItem[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [requested, setRequested] = useState(quote.status === "solicitado");
  const [pending, startTransition] = useTransition();

  const total = items.reduce((acc, it) => acc + it.p_price * it.quantity, 0);

  // Group by store
  const groups = new Map<string, QuoteItem[]>();
  for (const it of items) {
    const key = it.store_name ?? "Otra tienda";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(it);
  }

  function changeQty(itemId: number, qty: number) {
    startTransition(async () => {
      await updateQuoteItemAction(itemId, qty);
      setItems((prev) => (qty <= 0 ? prev.filter((i) => i.id !== itemId) : prev.map((i) => (i.id === itemId ? { ...i, quantity: qty } : i))));
      router.refresh();
    });
  }

  function requestQuote() {
    startTransition(async () => {
      await requestQuoteAction(quote.id);
      setRequested(true);
      router.refresh();
    });
  }

  function addAllToCart() {
    for (const it of items) {
      addToCart(
        {
          productId: it.product_id,
          slug: it.p_slug,
          name: it.p_name,
          price: it.p_price,
          unit: it.p_unit,
          image: it.p_image,
          storeName: it.store_name ?? "DA-DI",
        },
        it.quantity
      );
    }
    router.push("/carrito");
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-brand">Presupuesto</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-gray-900">{quote.name}</h1>
          <p className="mt-1 text-sm text-gray-500">
            Creado el {fmtDate(quote.created_at)} · {items.length} productos ·{" "}
            {requested ? <span className="font-bold text-orange-dark">Solicitado a los vendedores</span> : "Borrador en edición"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => window.print()} className="btn-outline"><Printer className="h-4 w-4" /> Imprimir</button>
          <button onClick={addAllToCart} disabled={items.length === 0} className="btn-outline"><ShoppingCart className="h-4 w-4" /> Pasar todo al carrito</button>
          <button onClick={requestQuote} disabled={pending || items.length === 0 || requested} className="btn-primary">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : requested ? <CheckCircle2 className="h-4 w-4" /> : <Send className="h-4 w-4" />}
            {requested ? "Cotización solicitada" : "Solicitar cotización"}
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="card mt-6 p-12 text-center">
          <p className="text-lg font-bold text-gray-800">Este presupuesto está vacío</p>
          <p className="mt-1 text-sm text-gray-500">Buscá productos en el catálogo y agregalos con el botón “Agregar a presupuesto”.</p>
          <Link href="/productos" className="btn-primary mt-4">Ir al catálogo</Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-5">
            {Array.from(groups.entries()).map(([storeName, its]) => {
              const storeTotal = its.reduce((a, i) => a + i.p_price * i.quantity, 0);
              return (
                <section key={storeName} className="card overflow-hidden">
                  <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-5 py-3">
                    <p className="flex items-center gap-2 text-sm font-bold text-gray-800">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: its[0].store_color ?? "#15814b" }} />
                      {storeName}
                    </p>
                    <p className="text-sm font-extrabold text-gray-900">{fmtARS(storeTotal)}</p>
                  </div>
                  <div className="divide-y divide-gray-100">
                    {its.map((it) => (
                      <div key={it.id} className="flex items-center gap-4 px-5 py-3">
                        <Link href={`/productos/${it.p_slug}`} className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-gray-50">
                          <ProductThumb image={it.p_image} name={it.p_name} className="h-full w-full" />
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link href={`/productos/${it.p_slug}`} className="line-clamp-2 text-sm font-semibold text-gray-800 hover:text-brand">{it.p_name}</Link>
                          <p className="text-xs text-gray-500">{fmtARS(it.p_price)} por {it.p_unit}</p>
                        </div>
                        <div className="flex items-center rounded-lg border border-gray-200">
                          <button onClick={() => changeQty(it.id, it.quantity - 1)} className="flex h-7 w-7 items-center justify-center text-gray-500 hover:bg-gray-100"><Minus className="h-3 w-3" /></button>
                          <span className="flex h-7 w-14 items-center justify-center border-x border-gray-200 text-sm font-semibold">{it.quantity}</span>
                          <button onClick={() => changeQty(it.id, it.quantity + 1)} className="flex h-7 w-7 items-center justify-center text-gray-500 hover:bg-gray-100"><Plus className="h-3 w-3" /></button>
                        </div>
                        <p className="hidden w-28 text-right text-sm font-extrabold text-gray-900 sm:block">{fmtARS(it.p_price * it.quantity)}</p>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>

          <aside className="h-fit">
            <div className="card sticky top-32 p-5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500">Total del presupuesto</h2>
              <p className="mt-2 text-3xl font-black text-gray-900">{fmtARS(total)}</p>
              <p className="text-xs text-gray-500">Los precios son estimativos y pueden variar hasta la confirmación del pedido. No incluye envío.</p>
              <div className="mt-4 space-y-2 border-t border-gray-100 pt-4 text-xs text-gray-500">
                <p>💡 <b>Solicitar cotización</b>: los vendedores reciben tu presupuesto y te confirman stock y plazos.</p>
                <p>🛒 <b>Pasar al carrito</b>: comprás los productos al precio publicado ahora mismo.</p>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
