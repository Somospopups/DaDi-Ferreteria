"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  LayoutGrid,
  List,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  User,
  Home as HomeIcon,
} from "lucide-react";
import { fmtARS, fmtNumber } from "@/lib/format";
import AddToCartButton from "./AddToCartButton";
import { ProductThumb } from "./ProductThumb";
import {
  CART_EVENT,
  cartCount,
  cartSubtotal,
  readCart,
  removeFromCart,
  updateQty,
  type CartItem,
} from "@/lib/cart";

/**
 * EL MOSTRADOR (v41) — vidriera pública de productos, rediseño radical.
 *
 * Es SOLO capa visual + interacción de pantalla. No toca base de datos,
 * queries, carrito ni checkout: para sumar/quitar usa las funciones que ya
 * existen en @/lib/cart, y para navegar usa las rutas que ya existen.
 */

export type MostradorItem = {
  id: number;
  slug: string;
  name: string;
  price: number;
  unit: string;
  image: string | null;
  brand: string | null;
  stock: number;
  description: string | null;
  catName: string | null;
  storeName: string;
};

export type MostradorPill = { label: string; slug: string };
export type MostradorCategoria = { name: string; slug: string; children: { name: string; slug: string }[] };

const C = {
  bg: "#FAF8F3",
  card: "#FFFFFF",
  line: "#E8E5DF",
  tile: "#F3EFE6",
  ink: "#1F201E",
  soft: "#6E6C65",
  olive: "#4A5240",
  oliveDark: "#3C4335",
};

const WA = "https://wa.me/5493583404907?text=" + encodeURIComponent("Hola DA-DI! Quiero consultar por un producto.");

/* ---------- helpers de presentación (solo texto) ---------- */

const MEDIDA_RE = /\b\d+(?:[.,]\d+)?\s?(?:kg|g|cm|mm|ml|l|lt|litros?|m²|m³|m|w|kw|hp|v)\b/gi;

function medidas(name: string): string[] {
  const out = (name.match(MEDIDA_RE) ?? []).map((m) => m.replace(/\s+/g, " ").trim());
  return [...new Set(out)].slice(0, 2);
}

function unidadVenta(p: MostradorItem): string {
  const u = (p.unit || "unidad").toLowerCase();
  if (u === "unidad") return "Venta por unidad";
  return `Venta por ${u}`;
}

function usoHonesto(p: MostradorItem): string | null {
  if (p.stock <= 0) return "Sin stock ahora: consultanos antes de venir.";
  const d = (p.description ?? "").trim();
  if (!d) return null;
  const first = d.split(/(?<=\.)\s/)[0] ?? d;
  return first.length > 78 ? first.slice(0, 76).trimEnd() + "…" : first;
}

/* ---------- barra de cantidad + botón (usa el botón de carrito existente) ---------- */

function CompraRapida({ p, comprasOnline }: { p: MostradorItem; comprasOnline: boolean }) {
  const [qty, setQty] = useState(1);
  const unidad = (p.unit || "unidad").toLowerCase();

  if (!comprasOnline) {
    return (
      <Link
        href={`/productos/${p.slug}`}
        className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[13px] font-semibold transition hover:bg-[#FAF8F3]"
        style={{ borderColor: C.line, color: C.olive }}
      >
        Ver producto <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center rounded-full border bg-white" style={{ borderColor: C.line }}>
        <button
          type="button"
          onClick={() => setQty((q) => Math.max(1, q - 1))}
          aria-label={`Restar una ${unidad} de ${p.name}`}
          className="flex h-9 w-8 items-center justify-center rounded-l-full transition hover:bg-[#FAF8F3] disabled:opacity-40"
          style={{ color: C.soft }}
          disabled={qty <= 1}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          value={qty}
          onChange={(e) => setQty(Math.max(1, Math.min(999, Number(e.target.value) || 1)))}
          aria-label={`Cantidad de ${p.name}`}
          className="h-9 w-9 border-x bg-transparent text-center text-[13px] font-bold outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          style={{ borderColor: C.line, color: C.ink }}
        />
        <button
          type="button"
          onClick={() => setQty((q) => Math.min(999, q + 1))}
          aria-label={`Sumar una ${unidad} de ${p.name}`}
          className="flex h-9 w-8 items-center justify-center rounded-r-full transition hover:bg-[#FAF8F3]"
          style={{ color: C.soft }}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
      <AddToCartButton
        qty={qty}
        label={qty > 1 ? `Sumar ${qty}` : "Sumar"}
        className="!rounded-full !bg-[#4A5240] !px-4 !py-2 !text-[13px] !font-bold !text-white hover:!bg-[#3C4335]"
        item={{
          productId: p.id,
          slug: p.slug,
          name: p.name,
          price: p.price,
          unit: p.unit,
          image: p.image,
          storeName: p.storeName,
        }}
      />
    </div>
  );
}

/* ---------- tarjeta de producto (modo Explorar) ---------- */

function Tarjeta({ p, comprasOnline }: { p: MostradorItem; comprasOnline: boolean }) {
  const meds = medidas(p.name);
  const uso = usoHonesto(p);
  return (
    <article
      className="group flex flex-col overflow-hidden rounded-2xl border bg-white transition hover:shadow-[0_10px_28px_-20px_rgba(31,32,30,0.55)]"
      style={{ borderColor: C.line }}
      data-testid="mostrador-card"
    >
      <Link href={`/productos/${p.slug}`} className="relative block aspect-square overflow-hidden bg-white">
        <ProductThumb image={p.image} name={p.name} className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.04]" />
        {meds[0] && (
          <span
            className="absolute left-2.5 top-2.5 rounded-full border bg-white/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
            style={{ borderColor: C.line, color: C.olive }}
          >
            {meds[0]}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-3">
        <Link href={`/productos/${p.slug}`} className="line-clamp-2 text-[13.5px] font-bold leading-snug hover:underline" style={{ color: C.ink }}>
          {p.name}
        </Link>
        <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug" style={{ color: C.soft }}>
          {uso ?? unidadVenta(p)}
        </p>

        <div className="mt-auto pt-2.5">
          <p className="whitespace-nowrap text-[17px] font-extrabold leading-none" style={{ color: C.ink }}>
            {fmtARS(p.price)}
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <p className="truncate text-[10px] uppercase tracking-wide" style={{ color: C.soft }}>
              {unidadVenta(p)}
            </p>
          {comprasOnline ? (
            <AddToCartButton
              label="Sumar"
              className="!gap-1 !rounded-full !bg-[#4A5240] !px-3 !py-1.5 !text-[12px] !font-bold !text-white hover:!bg-[#3C4335]"
              item={{
                productId: p.id,
                slug: p.slug,
                name: p.name,
                price: p.price,
                unit: p.unit,
                image: p.image,
                storeName: p.storeName,
              }}
            />
          ) : (
            <Link
              href={`/productos/${p.slug}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border"
              style={{ borderColor: C.line, color: C.soft }}
              aria-label="Ver producto"
            >
              <Package className="h-4 w-4" />
            </Link>
          )}
          </div>
        </div>
      </div>
    </article>
  );
}

/* ---------- fila compacta (modo Directo al grano) ---------- */

function Fila({ p, comprasOnline }: { p: MostradorItem; comprasOnline: boolean }) {
  const uso = usoHonesto(p);
  return (
    <li
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-white px-3 py-3 first:rounded-t-2xl last:rounded-b-2xl last:border-b-0 sm:flex-nowrap sm:px-4"
      style={{ borderColor: C.line }}
      data-testid="mostrador-fila"
    >
      <Link href={`/productos/${p.slug}`} className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border" style={{ borderColor: C.line, background: C.tile }}>
        <ProductThumb image={p.image} name={p.name} className="h-full w-full object-contain" />
      </Link>

      <div className="min-w-0 flex-1">
        <Link href={`/productos/${p.slug}`} className="line-clamp-2 text-[13.5px] font-bold hover:underline sm:line-clamp-1" style={{ color: C.ink }}>
          {p.name}
        </Link>
        <p className="mt-0.5 line-clamp-1 text-[11.5px]" style={{ color: C.soft }}>
          {unidadVenta(p)}
          {p.brand ? ` · ${p.brand}` : ""}
          {uso ? <span className="hidden sm:inline"> · {uso}</span> : null}
        </p>
        <p className="mt-1 text-[14px] font-extrabold leading-none sm:hidden" style={{ color: C.ink }}>
          {fmtARS(p.price)}
        </p>
      </div>

      <div className="hidden shrink-0 text-right sm:block">
        <p className="text-[14px] font-extrabold leading-none" style={{ color: C.ink }}>
          {fmtARS(p.price)}
        </p>
        <p className="mt-1 text-[10.5px]" style={{ color: C.soft }}>
          {p.stock > 0 ? `${fmtNumber(p.stock)} disp.` : "sin stock"}
        </p>
      </div>

      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
        <span className="text-[11px] sm:hidden" style={{ color: C.soft }}>
          {p.stock > 0 ? `${fmtNumber(p.stock)} disponibles` : "sin stock"}
        </span>
        <CompraRapida p={p} comprasOnline={comprasOnline} />
      </div>
    </li>
  );
}

/* ---------- panel de carrito siempre visible (desktop) ---------- */

function PanelCarrito({ comprasOnline }: { comprasOnline: boolean }) {
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    const sync = () => setItems(readCart());
    sync();
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const subtotal = cartSubtotal(items);
  const unidades = cartCount(items);

  return (
    <div
      className="flex h-full flex-col rounded-2xl border bg-white p-4"
      style={{ borderColor: C.line }}
      data-testid="mostrador-panel-carrito"
    >
      <div>
        <p className="text-[15px] font-extrabold" style={{ color: C.ink }}>
          Mi carrito
        </p>
        <p className="mt-0.5 text-[11.5px]" style={{ color: C.soft }}>
          {unidades === 0 ? "Todavía no agregaste nada" : `${unidades} ${unidades === 1 ? "unidad" : "unidades"}`}
        </p>
      </div>

      {items.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed p-4 text-center" style={{ borderColor: C.line }}>
          <ShoppingBag className="mx-auto h-6 w-6" style={{ color: C.soft }} />
          <p className="mt-2 text-[12.5px] leading-snug" style={{ color: C.soft }}>
            Elegí algo del mostrador y aparece acá, con el total siempre a la vista.
          </p>
        </div>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {items.slice(0, 4).map((it) => (
            <li key={it.productId} className="flex gap-2.5 rounded-xl border p-2" style={{ borderColor: C.line }}>
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border" style={{ borderColor: C.line, background: C.tile }}>
                <ProductThumb image={it.image} name={it.name} className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-1 text-[12px] font-bold" style={{ color: C.ink }}>
                  {it.name}
                </p>
                <p className="text-[10.5px] uppercase tracking-wide" style={{ color: C.soft }}>
                  {it.unit}
                </p>
                <div className="mt-1 flex items-center gap-1.5">
                  <div className="flex items-center rounded-full border" style={{ borderColor: C.line }}>
                    <button
                      type="button"
                      aria-label={`Restar uno de ${it.name}`}
                      onClick={() => updateQty(it.productId, it.qty - 1)}
                      className="flex h-6 w-6 items-center justify-center rounded-l-full hover:bg-[#FAF8F3]"
                      style={{ color: C.soft }}
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-5 text-center text-[11.5px] font-bold" style={{ color: C.ink }}>
                      {it.qty}
                    </span>
                    <button
                      type="button"
                      aria-label={`Sumar uno de ${it.name}`}
                      onClick={() => updateQty(it.productId, it.qty + 1)}
                      className="flex h-6 w-6 items-center justify-center rounded-r-full hover:bg-[#FAF8F3]"
                      style={{ color: C.soft }}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-label={`Quitar ${it.name}`}
                    onClick={() => removeFromCart(it.productId)}
                    className="ml-auto flex h-6 w-6 items-center justify-center rounded-full hover:bg-[#FAF8F3]"
                    style={{ color: C.soft }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </li>
          ))}
          {items.length > 4 && (
            <li className="text-[11px]" style={{ color: C.soft }}>
              y {items.length - 4} más…
            </li>
          )}
        </ul>
      )}

      <div className="mt-4 space-y-1.5 border-t pt-3 text-[12.5px]" style={{ borderColor: C.line }}>
        <div className="flex items-center justify-between" style={{ color: C.soft }}>
          <span>Subtotal</span>
          <span style={{ color: C.ink }}>{fmtARS(subtotal)}</span>
        </div>
        <div className="flex items-center justify-between" style={{ color: C.soft }}>
          <span>Envío</span>
          <span style={{ color: C.ink }}>a coordinar</span>
        </div>
        <div className="flex items-center justify-between pt-1 text-[14px] font-extrabold" style={{ color: C.ink }}>
          <span>Total</span>
          <span>{fmtARS(subtotal)}</span>
        </div>
      </div>

      {comprasOnline ? (
        <Link
          href={items.length === 0 ? "/productos" : "/checkout"}
          className="mt-3 inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 text-[13.5px] font-bold text-white transition hover:bg-[#3C4335]"
          style={{ background: C.olive }}
          data-testid="panel-cta"
        >
          <Check className="h-4 w-4" />
          {items.length === 0 ? "Empezar a elegir" : "Confirmar para comprar"}
        </Link>
      ) : (
        <p className="mt-3 rounded-full px-3 py-2 text-center text-[12px] font-bold" style={{ background: C.tile, color: C.olive }}>
          Compras online pausadas · pedidos por WhatsApp
        </p>
      )}

      <div className="mt-2 flex items-center justify-between text-[11.5px]">
        <Link href="/carrito" className="font-semibold hover:underline" style={{ color: C.olive }}>
          Ver el carrito completo
        </Link>
        <a href={WA} target="_blank" rel="noreferrer" className="font-semibold hover:underline" style={{ color: C.soft }}>
          Consultar
        </a>
      </div>
    </div>
  );
}

/* ---------- componente principal ---------- */

export default function Mostrador({
  items,
  total,
  page,
  pages,
  q,
  cat,
  sort,
  intentLabel,
  comprasOnline,
  pills,
  categorias,
  variante = "catalogo",
  tituloTag = "h1",
}: {
  items: MostradorItem[];
  total: number;
  page: number;
  pages: number;
  q: string;
  cat: string;
  sort: string;
  intentLabel: string;
  comprasOnline: boolean;
  pills: MostradorPill[];
  categorias: MostradorCategoria[];
  /** "catalogo" = página /productos completa · "inicio" = bloque del home */
  variante?: "catalogo" | "inicio";
  /** qué etiqueta usar para el titular (h1 en /productos, h2 en el inicio) */
  tituloTag?: "h1" | "h2";
}) {
  const [vista, setVista] = useState<"explorar" | "directo">("explorar");
  const [carrito, setCarrito] = useState<CartItem[]>([]);
  const buscarRef = useMemo(() => ({ current: null as HTMLInputElement | null }), []);

  // recuerda el modo elegido (preferencia visual)
  useEffect(() => {
    try {
      const v = localStorage.getItem("dadi-mostrador-vista");
      if (v === "directo" || v === "explorar") setVista(v);
    } catch {
      /* nada */
    }
  }, []);

  // contador del carrito (misma data que usa el resto de la tienda)
  useEffect(() => {
    const sync = () => setCarrito(readCart());
    sync();
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  // oculta la hamburguesa del header solo en la página del mostrador
  useEffect(() => {
    if (variante !== "catalogo") return;
    document.body.classList.add("mostrador");
    return () => document.body.classList.remove("mostrador");
  }, [variante]);

  function cambiarVista(v: "explorar" | "directo") {
    setVista(v);
    try {
      localStorage.setItem("dadi-mostrador-vista", v);
    } catch {
      /* nada */
    }
  }

  const qs = useMemo(() => {
    return (patch: Record<string, string | undefined>) => {
      const p = new URLSearchParams();
      const merged = { q: q || undefined, cat: cat || undefined, sort: sort || undefined, ...patch };
      for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
      const s = p.toString();
      return s ? `/productos?${s}` : "/productos";
    };
  }, [q, cat, sort]);

  const SORTS: { v: string; label: string }[] = [
    { v: "", label: "Relevancia" },
    { v: "precio_asc", label: "Menor precio" },
    { v: "precio_desc", label: "Mayor precio" },
    { v: "nombre", label: "A-Z" },
    { v: "nuevos", label: "Nuevos" },
  ];

  const titulo = q
    ? `Resultados para “${q}”`
    : cat
      ? pills.find((p) => p.slug === cat)?.label ?? categorias.find((c) => c.slug === cat)?.name ?? "Productos"
      : "Todo el catálogo";

  const unidades = cartCount(carrito);
  const totalCarrito = cartSubtotal(carrito);

  const Titulo = tituloTag;

  return (
    <div style={{ background: C.bg }} className="min-h-[70vh] pb-28 lg:pb-10">
      <div className="mx-auto w-full max-w-[1280px] px-4 pt-4 lg:px-6 lg:pt-6">
        {/* ---------- barra superior del mostrador ---------- */}
        <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: C.line }}>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: C.ink }}>
            El mostrador
          </p>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 text-[11.5px] sm:flex" style={{ color: C.soft }}>
              <Check className="h-3.5 w-3.5" /> Retiro en el local o envío a coordinar
            </span>
            <Link
              href="/carrito"
              aria-label="Mi carrito"
              className="relative flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12px] font-bold transition hover:bg-white lg:hidden"
              style={{ borderColor: C.line, color: C.olive }}
            >
              <ShoppingBag className="h-4 w-4" />
              {unidades > 0 ? fmtARS(totalCarrito) : "Carrito"}
            </Link>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
          {/* ================= COLUMNA PRINCIPAL ================= */}
          <div>
            {/* titular + pills */}
            <div data-testid="mostrador-head">
              <Titulo className="text-[clamp(1.5rem,3.2vw,2.1rem)] font-extrabold leading-[1.12] tracking-[-0.02em]" style={{ color: C.ink }}>
                Hola, ¿qué tenés que arreglar o construir hoy?
              </Titulo>

              <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <Link
                  href="/productos"
                  className="shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition"
                  style={!cat ? { background: C.olive, borderColor: C.olive, color: "#fff" } : { borderColor: C.line, color: C.ink, background: "#fff" }}
                >
                  Todo
                </Link>
                {pills.map((p) => {
                  const on = cat === p.slug;
                  return (
                    <Link
                      key={p.slug}
                      href={qs({ cat: p.slug })}
                      data-testid={`mostrador-pill-${p.slug}`}
                      className="shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition"
                      style={on ? { background: C.olive, borderColor: C.olive, color: "#fff" } : { borderColor: C.line, color: C.ink, background: "#fff" }}
                    >
                      {p.label}
                    </Link>
                  );
                })}
              </div>

              {/* pestañas Explorar / Directo al grano */}
              <div className="mt-4 flex items-center justify-between gap-3 border-b" style={{ borderColor: C.line }}>
                <div role="group" aria-label="Modo de vista" className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => cambiarVista("explorar")}
                    aria-pressed={vista === "explorar"}
                    data-testid="modo-explorar"
                    className="-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2 text-[13px] font-bold transition"
                    style={vista === "explorar" ? { borderColor: C.ink, color: C.ink } : { borderColor: "transparent", color: C.soft }}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" /> Explorar
                  </button>
                  <button
                    type="button"
                    onClick={() => cambiarVista("directo")}
                    aria-pressed={vista === "directo"}
                    data-testid="modo-directo"
                    className="-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2 text-[13px] font-bold transition"
                    style={vista === "directo" ? { borderColor: C.ink, color: C.ink } : { borderColor: "transparent", color: C.soft }}
                  >
                    <List className="h-3.5 w-3.5" /> Directo al grano
                  </button>
                </div>
                <span className="hidden items-center gap-1.5 pb-2 text-[11.5px] sm:flex" style={{ color: C.soft }}>
                  <Check className="h-3.5 w-3.5" /> Precios finales
                </span>
              </div>

              {/* buscador + orden */}
              <form action="/productos" method="get" role="search" className="mt-3 flex flex-col gap-2 sm:flex-row">
                {cat && <input type="hidden" name="cat" value={cat} />}
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: C.soft }} />
                  <input
                    ref={(el) => {
                      buscarRef.current = el;
                    }}
                    type="search"
                    name="q"
                    defaultValue={q}
                    placeholder="Buscar por intención: “pintar un cuarto”, “hacer una vereda”…"
                    aria-label="Buscar por lo que querés hacer"
                    className="h-11 w-full rounded-full border bg-white pl-10 pr-3 text-[13.5px] outline-none transition focus:border-[#4A5240]"
                    style={{ borderColor: C.line, color: C.ink }}
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-bold text-white transition hover:bg-[#3C4335]"
                    style={{ background: C.olive }}
                  >
                    Buscar
                  </button>
                  <select
                    aria-label="Ordenar productos"
                    value={sort}
                    onChange={(e) => {
                      window.location.href = qs({ sort: e.target.value || undefined, page: undefined });
                    }}
                    className="h-11 rounded-full border bg-white px-3 text-[12.5px] font-semibold outline-none"
                    style={{ borderColor: C.line, color: C.ink }}
                  >
                    {SORTS.map((s) => (
                      <option key={s.v} value={s.v}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </form>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]" style={{ color: C.soft }}>
                <span>
                  {variante === "inicio" ? (
                    <>
                      Mostrando <b style={{ color: C.ink }}>{fmtNumber(items.length)}</b> de{" "}
                      <b style={{ color: C.ink }}>{fmtNumber(total)}</b> productos
                    </>
                  ) : (
                    <>
                      <b style={{ color: C.ink }}>{fmtNumber(total)}</b> {total === 1 ? "producto" : "productos"}
                    </>
                  )}
                  {intentLabel ? ` · entendí: ${intentLabel}` : ""}
                </span>
                {q && (
                  <Link href="/productos" className="font-semibold hover:underline" style={{ color: C.olive }}>
                    limpiar búsqueda
                  </Link>
                )}
                <details className="ml-auto">
                  <summary className="flex cursor-pointer list-none items-center gap-1 font-semibold" style={{ color: C.olive }}>
                    Ver categorías <ChevronDown className="h-3.5 w-3.5" />
                  </summary>
                  <div className="mt-2 grid gap-x-6 gap-y-2 rounded-2xl border bg-white p-3 sm:grid-cols-2" style={{ borderColor: C.line }}>
                    {categorias.map((c) => (
                      <div key={c.slug}>
                        <Link href={`/productos?cat=${c.slug}`} className="text-[12.5px] font-bold hover:underline" style={{ color: C.ink }}>
                          {c.name}
                        </Link>
                        <div className="mt-0.5 flex flex-col">
                          {c.children.map((ch) => (
                            <Link key={ch.slug} href={`/productos?cat=${ch.slug}`} className="text-[11.5px] hover:underline" style={{ color: C.soft }}>
                              {ch.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            </div>

            {/* ---------- resultados ---------- */}
            <div className="mt-4 flex items-baseline justify-between gap-3">
              <h2 className="text-[13px] font-extrabold uppercase tracking-[0.08em]" style={{ color: C.soft }}>
                {titulo}
              </h2>
            </div>

            {items.length === 0 ? (
              <div className="mt-2 rounded-2xl border bg-white p-10 text-center" style={{ borderColor: C.line }}>
                <p className="text-[15px] font-bold" style={{ color: C.ink }}>
                  No encontramos nada con eso
                </p>
                <p className="mx-auto mt-1 max-w-md text-[13px]" style={{ color: C.soft }}>
                  Probá con otras palabras (“cemento”, “pintura”, “taladro”) o mirá todas las categorías.
                </p>
                <Link
                  href="/productos"
                  className="mt-4 inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-bold text-white"
                  style={{ background: C.olive }}
                >
                  Ver todo el catálogo
                </Link>
              </div>
            ) : vista === "explorar" ? (
              <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="mostrador-grid">
                {items.map((p) => (
                  <Tarjeta key={p.id} p={p} comprasOnline={comprasOnline} />
                ))}
              </div>
            ) : (
              <ul className="mt-2 overflow-hidden rounded-2xl border bg-white" style={{ borderColor: C.line }} data-testid="mostrador-lista">
                {items.map((p) => (
                  <Fila key={p.id} p={p} comprasOnline={comprasOnline} />
                ))}
              </ul>
            )}

            {/* ---------- en el inicio: ir al catálogo completo ---------- */}
            {variante === "inicio" && (
              <div className="mt-5 flex justify-center">
                <Link
                  href={cat ? `/productos?cat=${cat}` : "/productos"}
                  className="inline-flex items-center gap-2 rounded-full border px-5 py-3 text-[13px] font-bold transition hover:bg-white"
                  style={{ borderColor: C.olive, color: C.olive }}
                >
                  Ver el catálogo completo ({fmtNumber(total)} productos) <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            )}

            {/* ---------- paginación ---------- */}
            {variante === "catalogo" && pages > 1 && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
                {page > 1 && (
                  <Link href={qs({ page: page - 1 > 1 ? String(page - 1) : undefined })} className="rounded-full border bg-white px-3 py-2 text-[12.5px] font-bold" style={{ borderColor: C.line, color: C.olive }}>
                    ← Anterior
                  </Link>
                )}
                {Array.from({ length: pages }, (_, i) => i + 1)
                  .filter((n) => Math.abs(n - page) < 3 || n === 1 || n === pages)
                  .map((n, idx, arr) => (
                    <span key={n} className="flex items-center gap-1.5">
                      {idx > 0 && n - arr[idx - 1] > 1 && <span style={{ color: C.soft }}>…</span>}
                      <Link
                        href={qs({ page: n > 1 ? String(n) : undefined })}
                        aria-current={n === page ? "page" : undefined}
                        className="flex h-9 min-w-9 items-center justify-center rounded-full border px-2 text-[12.5px] font-bold"
                        style={n === page ? { background: C.olive, borderColor: C.olive, color: "#fff" } : { borderColor: C.line, color: C.ink, background: "#fff" }}
                      >
                        {n}
                      </Link>
                    </span>
                  ))}
                {page < pages && (
                  <Link href={qs({ page: String(page + 1) })} className="rounded-full border bg-white px-3 py-2 text-[12.5px] font-bold" style={{ borderColor: C.line, color: C.olive }}>
                    Siguiente →
                  </Link>
                )}
              </div>
            )}

            <p className="mt-6 text-center text-[11px]" style={{ color: C.soft }}>
              Precios finales con IVA · retiro en Mattaldi o envío a coordinar.
            </p>
          </div>

          {/* ================= PANEL DE CARRITO (desktop) ================= */}
          <aside className="hidden lg:block">
            <div className="sticky top-4">
              <PanelCarrito comprasOnline={comprasOnline} />
            </div>
          </aside>
        </div>
      </div>

      {/* ---------- barra de total (celular, si hay algo en el carrito) ---------- */}
      {unidades > 0 && (
        <div className="fixed inset-x-0 bottom-[57px] z-30 border-t bg-white/95 px-3 py-2 backdrop-blur lg:hidden" style={{ borderColor: C.line }}>
          <Link href="/carrito" className="flex items-center justify-between gap-3">
            <span className="text-[12px]" style={{ color: C.soft }}>
              {unidades} {unidades === 1 ? "unidad" : "unidades"} · <b style={{ color: C.ink }}>{fmtARS(totalCarrito)}</b>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12.5px] font-bold text-white" style={{ background: C.olive }}>
              Ver carrito <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        </div>
      )}

      {/* ---------- barra inferior (celular) ---------- */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-white/95 backdrop-blur lg:hidden"
        style={{ borderColor: C.line, paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Accesos rápidos"
        data-testid="mostrador-bottomnav"
      >
        <div className="grid grid-cols-4">
          <Link href="/" className="flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-semibold" style={{ color: C.ink }}>
            <HomeIcon className="h-5 w-5" />
            Explorar
          </Link>
          <button
            type="button"
            onClick={() => {
              const el = document.querySelector<HTMLInputElement>('input[name="q"]');
              el?.scrollIntoView({ block: "center", behavior: "smooth" });
              el?.focus();
            }}
            className="flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-semibold"
            style={{ color: C.soft }}
          >
            <Search className="h-5 w-5" />
            Buscar
          </button>
          <Link href="/carrito" className="relative flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-semibold" style={{ color: C.soft }}>
            <span className="relative">
              <ShoppingBag className="h-5 w-5" />
              {unidades > 0 && (
                <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-black text-white" style={{ background: C.olive }}>
                  {unidades}
                </span>
              )}
            </span>
            Mi carrito
          </Link>
          <Link href="/cuenta" className="flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-semibold" style={{ color: C.soft }}>
            <User className="h-5 w-5" />
            Perfil
          </Link>
        </div>
      </nav>
    </div>
  );
}
