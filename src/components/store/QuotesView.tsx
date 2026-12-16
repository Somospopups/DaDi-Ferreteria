"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, Trash2, Send, Minus, Plus, ArrowLeft, Loader2, CheckCircle2 } from "lucide-react";
import { readCart, updateQty, removeFromCart, CART_EVENT, cartSubtotal, cartCount, type CartItem } from "@/lib/cart";
import { fmtARS, fmtDate } from "@/lib/format";
import { updateQuoteItemAction, requestQuoteAction } from "@/lib/actions/orders";
import { ProductThumb } from "./ProductThumb";

type Quote = { id: number; user_id: number; name: string; status: string; created_at: string };
type QuoteItem = { id: number; quote_id: number; product_id: number; quantity: number; p_name: string; p_slug: string; p_price: number; p_unit: string; p_image: string | null; store_name: string | null; store_slug: string | null; store_color: string | null };

export default function QuotesView({
  quotes,
  countStmtResult,
}: {
  quotes: Quote[];
  countStmtResult: { c: number; total: number }[];
}) {
  const router = useRouter();
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [activeQuoteId, setActiveQuoteId] = useState<number | null>(quotes[0]?.id ?? null);
  const [quoteItems, setQuoteItems] = useState<QuoteItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [requested, setRequested] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const update = () => setCartItems(readCart());
    update();
    window.addEventListener(CART_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(CART_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  useEffect(() => {
    if (activeQuoteId === null) {
      setQuoteItems([]);
      return;
    }
    setLoadingItems(true);
    fetch(`/api/quotes/${activeQuoteId}`)
      .then((r) => r.json())
      .then((data) => setQuoteItems(data.items ?? []))
      .catch(() => setQuoteItems([]))
      .finally(() => setLoadingItems(false));
  }, [activeQuoteId]);

  const cartTotal = cartSubtotal(cartItems);
  const cartQty = cartCount(cartItems);

  function changeQty(itemId: number, qty: number) {
    startTransition(async () => {
      await updateQuoteItemAction(itemId, qty);
      if (activeQuoteId !== null) {
        const r = await fetch(`/api/quotes/${activeQuoteId}`);
        const data = await r.json();
        setQuoteItems(data.items ?? []);
      }
      router.refresh();
    });
  }

  function requestQuote() {
    if (activeQuoteId === null) return;
    startTransition(async () => {
      await requestQuoteAction(activeQuoteId);
      setRequested(true);
      router.refresh();
      window.setTimeout(() => setRequested(false), 2500);
    });
  }

  const activeQuote = quotes.find((q) => q.id === activeQuoteId);
  const quoteTotal = quoteItems.reduce((acc, it) => acc + it.p_price * it.quantity, 0);

  return (
    <div className="container-x py-8">
      <div className="mb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-brand">Mi cuenta</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-gray-900">Mis presupuestos</h1>
        <p className="mt-1 text-sm text-gray-500">Acá guardás los materiales de tu obra para cotizarlos antes de comprar.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* Quotes list */}
        <aside className="space-y-3">
          <div className="card overflow-hidden">
            <p className="border-b border-gray-100 bg-gray-50 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-gray-500">Tus presupuestos</p>
            <ul className="divide-y divide-gray-100">
              {quotes.map((q, i) => (
                <li key={q.id}>
                  <button
                    onClick={() => setActiveQuoteId(q.id)}
                    className={`flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition ${activeQuoteId === q.id ? "bg-brand-soft" : "hover:bg-gray-50"}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-gray-900">{q.name}</span>
                      <span className="block text-xs text-gray-500">{countStmtResult[i]?.c ?? 0} productos · {fmtARS(countStmtResult[i]?.total ?? 0)}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${q.status === "solicitado" ? "bg-brand-light text-brand-dark" : "bg-gray-100 text-gray-600"}`}>
                      {q.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Active quote */}
        <div className="space-y-6">
          {activeQuote && (
            <section className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">{activeQuote.name}</h2>
                  <p className="text-xs text-gray-500">Creado el {fmtDate(activeQuote.created_at)} · {quoteItems.length} productos · Total estimado <b>{fmtARS(quoteTotal)}</b></p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/presupuestos/${activeQuote.id}`} className="btn-outline">Abrir presupuesto</Link>
                  <button onClick={requestQuote} disabled={pending || quoteItems.length === 0 || activeQuote.status === "solicitado"} className="btn-primary">
                    {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : requested ? <CheckCircle2 className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                    {activeQuote.status === "solicitado" ? "Solicitado" : requested ? "¡Solicitado!" : "Solicitar cotización"}
                  </button>
                </div>
              </div>

              {loadingItems ? (
                <div className="mt-4 animate-pulse space-y-3" aria-busy="true">
                  <div className="h-16 rounded-xl border border-gray-100 bg-white" />
                  <div className="h-16 rounded-xl border border-gray-100 bg-white" />
                </div>
              ) : quoteItems.length === 0 ? (
                <div className="mt-4 rounded-lg border border-dashed border-gray-200 p-10 text-center text-sm text-gray-500">
                  Todavía no agregaste productos a este presupuesto. Sumalos desde la ficha de cada producto con el botón <b>“Agregar a presupuesto”</b>.
                </div>
              ) : (
                <div className="mt-4 divide-y divide-gray-100">
                  {quoteItems.map((it) => (
                    <div key={it.id} className="flex items-center gap-4 py-3">
                      <Link href={`/productos/${it.p_slug}`} className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-gray-50">
                        <ProductThumb image={it.p_image} name={it.p_name} className="h-full w-full" />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link href={`/productos/${it.p_slug}`} className="line-clamp-1 text-sm font-semibold text-gray-800 hover:text-brand">{it.p_name}</Link>
                        <p className="text-xs text-gray-500">{it.store_name} · {fmtARS(it.p_price)} por {it.p_unit}</p>
                      </div>
                      <div className="flex items-center rounded-lg border border-gray-200">
                        <button onClick={() => changeQty(it.id, it.quantity - 1)} className="flex h-7 w-7 items-center justify-center text-gray-500 hover:bg-gray-100"><Minus className="h-3 w-3" /></button>
                        <span className="flex h-7 w-12 items-center justify-center border-x border-gray-200 text-sm font-semibold">{it.quantity}</span>
                        <button onClick={() => changeQty(it.id, it.quantity + 1)} className="flex h-7 w-7 items-center justify-center text-gray-500 hover:bg-gray-100"><Plus className="h-3 w-3" /></button>
                      </div>
                      <p className="w-28 text-right text-sm font-extrabold text-gray-900">{fmtARS(it.p_price * it.quantity)}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Cart section: the "elegí en qué presupuesto trabajar" idea */}
          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Tu carrito</h2>
                <p className="text-xs text-gray-500">
                  {cartQty > 0 ? `${cartQty} productos · ${fmtARS(cartTotal)} listos para comprar` : "Agregá productos al carrito para comprarlos directamente."}
                </p>
              </div>
              <div className="flex gap-2">
                <Link href="/carrito" className="btn-outline"><ArrowLeft className="h-4 w-4" /> Ver carrito</Link>
                {cartItems.length > 0 && (
                  <Link href="/checkout" className="btn-primary">
                    <ClipboardList className="h-4 w-4" /> Ir a pagar
                  </Link>
                )}
              </div>
            </div>
            {cartItems.length > 0 && (
              <div className="mt-4 divide-y divide-gray-100">
                {cartItems.map((it) => (
                  <div key={it.productId} className="flex items-center gap-4 py-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-gray-50">
                      <ProductThumb image={it.image} name={it.name} className="h-full w-full" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-sm font-semibold text-gray-800">{it.name}</p>
                      <p className="text-xs text-gray-500">{it.storeName} · {fmtARS(it.price)} por {it.unit}</p>
                    </div>
                    <div className="flex items-center rounded-lg border border-gray-200">
                      <button onClick={() => updateQty(it.productId, it.qty - 1)} className="flex h-7 w-7 items-center justify-center text-gray-500 hover:bg-gray-100"><Minus className="h-3 w-3" /></button>
                      <span className="flex h-7 w-10 items-center justify-center border-x border-gray-200 text-sm font-semibold">{it.qty}</span>
                      <button onClick={() => updateQty(it.productId, it.qty + 1)} className="flex h-7 w-7 items-center justify-center text-gray-500 hover:bg-gray-100"><Plus className="h-3 w-3" /></button>
                    </div>
                    <p className="w-24 text-right text-sm font-extrabold text-gray-900">{fmtARS(it.price * it.qty)}</p>
                    <button onClick={() => removeFromCart(it.productId)} className="rounded-md p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
