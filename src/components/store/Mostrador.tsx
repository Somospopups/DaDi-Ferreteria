"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  LayoutGrid,
  List,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Home as HomeIcon,
  Store,
} from "lucide-react";
import { fmtARS, fmtNumber } from "@/lib/format";
import AddToCartButton from "./AddToCartButton";
import { ProductThumb } from "./ProductThumb";

/**
 * EL MOSTRADOR (v39) — rediseño de la vidriera pública de productos.
 *
 * Todo lo que hace es VISUAL + interacción de pantalla: no toca base de
 * datos, ni queries, ni carrito/checkout. Para sumar al carrito usa el
 * componente existente <AddToCartButton/> (que por dentro llama a
 * addToCart de @/lib/cart), y para navegar usa las rutas que ya existen.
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
  bg: "#FAF9F6",
  card: "#FFFFFF",
  line: "#E8E5DF",
  ink: "#1F201E",
  soft: "#6E6C65",
  olive: "#4A5240",
};

const WA = "https://wa.me/5493583404907?text=" + encodeURIComponent("Hola DA-DI! Quiero consultar por un producto.");

/* ---------- helpers de presentación (solo texto, no tocan datos) ---------- */

const MEDIDA_RE = /\b\d+(?:[.,]\d+)?\s?(?:kg|g|cm|mm|ml|l|lt|litros?|m²|m³|m|w|kw|hp|v)\b/gi;

function medidas(name: string): string[] {
  const out = (name.match(MEDIDA_RE) ?? []).map((m) => m.replace(/\s+/g, " ").trim());
  return [...new Set(out)].slice(0, 2);
}

function unidadVenta(p: MostradorItem): string {
  const u = (p.unit || "unidad").toLowerCase();
  if (u === "unidad") return "Venta por unidad";
  if (u === "m²" || u === "m³") return `Venta por ${u}`;
  return `Venta por ${u}`;
}

function usoHonesto(p: MostradorItem): string | null {
  if (p.stock <= 0) return "Sin stock ahora: consultanos antes de venir.";
  const d = (p.description ?? "").trim();
  if (!d) return null;
  const first = d.split(/(?<=\.)\s/)[0] ?? d;
  return first.length > 92 ? first.slice(0, 90).trimEnd() + "…" : first;
}

/* ---------- barra de cantidad + botón (usa el botón de carrito existente) ---------- */

function CompraRapida({ p, comprasOnline }: { p: MostradorItem; comprasOnline: boolean }) {
  const [qty, setQty] = useState(1);
  const unidad = (p.unit || "unidad").toLowerCase();

  if (!comprasOnline) {
    return (
      <Link
        href={`/productos/${p.slug}`}
        className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[13px] font-semibold transition hover:bg-[#FAF9F6]"
        style={{ borderColor: C.line, color: C.olive }}
      >
        Ver producto <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center rounded-lg border" style={{ borderColor: C.line }}>
        <button
          type="button"
          onClick={() => setQty((q) => Math.max(1, q - 1))}
          aria-label={`Restar una ${unidad} de ${p.name}`}
          className="flex h-9 w-8 items-center justify-center rounded-l-lg transition hover:bg-[#FAF9F6] disabled:opacity-40"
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
          className="flex h-9 w-8 items-center justify-center rounded-r-lg transition hover:bg-[#FAF9F6]"
          style={{ color: C.soft }}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
      <AddToCartButton
        qty={qty}
        label={qty > 1 ? `Sumar ${qty}` : "Sumar"}
        className="!rounded-lg !bg-[#4A5240] !px-3 !py-2 !text-[13px] !font-bold !text-white hover:!bg-[#3C4335]"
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
      className="group flex flex-col overflow-hidden rounded-xl border bg-white transition hover:shadow-[0_6px_20px_-14px_rgba(31,32,30,0.45)]"
      style={{ borderColor: C.line }}
      data-testid="mostrador-card"
    >
      <Link href={`/productos/${p.slug}`} className="relative block aspect-[4/3] overflow-hidden bg-white">
        <ProductThumb image={p.image} name={p.name} className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.03]" />
        {meds[0] && (
          <span
            className="absolute left-2 top-2 rounded-full border bg-white/95 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide"
            style={{ borderColor: C.line, color: C.olive }}
          >
            {meds[0]}
          </span>
        )}
        {p.brand && (
          <span className="absolute right-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide" style={{ color: C.soft }}>
            {p.brand}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <p className="text-[10.5px] font-bold uppercase tracking-[0.07em]" style={{ color: C.olive }}>
          {unidadVenta(p)}
        </p>
        <Link href={`/productos/${p.slug}`} className="line-clamp-2 text-[14px] font-semibold leading-snug hover:underline" style={{ color: C.ink }}>
          {p.name}
        </Link>
        {uso && (
          <p className="line-clamp-2 text-[12px] leading-snug" style={{ color: C.soft }}>
            {uso}
          </p>
        )}
        {meds.length > 1 && (
          <div className="flex flex-wrap gap-1">
            {meds.slice(1).map((m) => (
              <span key={m} className="rounded border px-1.5 py-0.5 text-[10.5px] font-semibold" style={{ borderColor: C.line, color: C.soft }}>
                {m}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 pt-2.5">
          <div>
            <p className="text-[18px] font-extrabold leading-none" style={{ color: C.ink }}>
              {fmtARS(p.price)}
            </p>
            <p className="mt-1 text-[11px]" style={{ color: C.soft }}>
              {p.stock > 0 ? `${fmtNumber(p.stock)} disponibles` : "Consultar stock"}
            </p>
          </div>
          {comprasOnline ? (
            <AddToCartButton
              label="Sumar"
              className="!gap-1.5 !rounded-lg !bg-[#4A5240] !px-3 !py-2 !text-[12.5px] !font-bold !text-white hover:!bg-[#3C4335]"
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
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border"
              style={{ borderColor: C.line, color: C.soft }}
              aria-label="Ver producto"
            >
              <Package className="h-4 w-4" />
            </Link>
          )}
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
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-white px-3 py-3 first:rounded-t-xl last:rounded-b-xl last:border-b-0 sm:flex-nowrap sm:px-4"
      style={{ borderColor: C.line }}
      data-testid="mostrador-fila"
    >
      <Link href={`/productos/${p.slug}`} className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border" style={{ borderColor: C.line, background: C.bg }}>
        <ProductThumb image={p.image} name={p.name} className="h-full w-full object-contain" />
      </Link>

      <div className="min-w-0 flex-1">
        <Link href={`/productos/${p.slug}`} className="line-clamp-2 text-[13.5px] font-semibold hover:underline sm:line-clamp-1" style={{ color: C.ink }}>
          {p.name}
        </Link>
        <p className="mt-0.5 line-clamp-1 text-[11.5px]" style={{ color: C.soft }}>
          {unidadVenta(p)}
          {p.brand ? ` · ${p.brand}` : ""}
          {uso ? <span className="hidden sm:inline"> · {uso}</span> : null}
        </p>
        {/* celular: precio acá, para que el nombre tenga todo el ancho */}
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

      {/* celular: segundo renglón con stock + cantidad + sumar */}
      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
        <span className="text-[11px] sm:hidden" style={{ color: C.soft }}>
          {p.stock > 0 ? `${fmtNumber(p.stock)} disponibles` : "sin stock"}
        </span>
        <CompraRapida p={p} comprasOnline={comprasOnline} />
      </div>
    </li>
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

  // recuerda el modo elegido (solo preferencia visual del navegador)
  useEffect(() => {
    try {
      const v = localStorage.getItem("dadi-mostrador-vista");
      if (v === "directo" || v === "explorar") setVista(v);
    } catch {
      /* nada */
    }
  }, []);

  // oculta el botón hamburguesa del header SOLO en la página del mostrador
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
      : "Todos los productos";

  return (
    <div style={{ background: C.bg }} className="min-h-[70vh] pb-24 lg:pb-12">
      <div className="container-x max-w-[1180px] pt-5 lg:pt-8">
        {/* ---------- Encabezado ---------- */}
        <header className="rounded-2xl border bg-white p-4 sm:p-6 lg:p-7" style={{ borderColor: C.line }} data-testid="mostrador-head">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: C.olive }}>
            El mostrador
          </p>
          {tituloTag === "h1" ? (
            <h1 className="mt-1.5 text-[clamp(1.45rem,3.6vw,2.35rem)] font-extrabold leading-[1.1] tracking-[-0.02em]" style={{ color: C.ink }}>
              Hola, ¿qué tenés que arreglar o construir hoy?
            </h1>
          ) : (
            <h2 className="mt-1.5 text-[clamp(1.45rem,3.6vw,2.35rem)] font-extrabold leading-[1.1] tracking-[-0.02em]" style={{ color: C.ink }}>
              Hola, ¿qué tenés que arreglar o construir hoy?
            </h2>
          )}

          <form action="/productos" method="get" className="mt-4 flex items-stretch gap-2" role="search">
            {cat && <input type="hidden" name="cat" value={cat} />}
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2" style={{ color: C.soft }} />
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Escribí lo que querés hacer: “pintar un cuarto”, “hacer una vereda”, “colgar una repisa”…"
                aria-label="Buscar por lo que querés hacer"
                className="h-12 w-full rounded-xl border bg-white pl-11 pr-3 text-[14px] outline-none transition focus:border-[#4A5240] sm:h-13 sm:text-[15px]"
                style={{ borderColor: C.line, color: C.ink }}
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-12 shrink-0 items-center gap-2 rounded-xl px-4 text-[14px] font-bold text-white transition hover:bg-[#3C4335] sm:h-13 sm:px-6"
              style={{ background: C.olive }}
            >
              <Search className="h-4 w-4 sm:hidden" />
              <span className="hidden sm:inline">Buscar</span>
            </button>
          </form>

          {/* pills rápidas */}
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <Link
              href="/productos"
              className="shrink-0 rounded-full border px-3.5 py-1.5 text-[12.5px] font-bold transition"
              style={
                !cat
                  ? { background: C.olive, borderColor: C.olive, color: "#fff" }
                  : { borderColor: C.line, color: C.soft, background: "#fff" }
              }
            >
              Todo
            </Link>
            {pills.map((p) => {
              const on = cat === p.slug;
              return (
                <Link
                  key={p.slug}
                  href={qs({ cat: p.slug, page: undefined })}
                  data-testid={`mostrador-pill-${p.slug}`}
                  className="shrink-0 rounded-full border px-3.5 py-1.5 text-[12.5px] font-bold transition"
                  style={on ? { background: C.olive, borderColor: C.olive, color: "#fff" } : { borderColor: C.line, color: C.soft, background: "#fff" }}
                >
                  {p.label}
                </Link>
              );
            })}
          </div>

          {/* fila: contador + modo + orden */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t pt-3" style={{ borderColor: C.line }}>
            <p className="text-[12.5px]" style={{ color: C.soft }}>
              {variante === "inicio" ? (
                <>
                  Mostrando{" "}
                  <span className="font-bold" style={{ color: C.ink }}>
                    {fmtNumber(items.length)}
                  </span>{" "}
                  de{" "}
                  <span className="font-bold" style={{ color: C.ink }}>
                    {fmtNumber(total)}
                  </span>{" "}
                  productos
                  {intentLabel ? ` · entendí: ${intentLabel}` : ""}
                </>
              ) : (
                <>
                  <span className="font-bold" style={{ color: C.ink }}>
                    {fmtNumber(total)}
                  </span>{" "}
                  {total === 1 ? "producto" : "productos"}
                  {intentLabel ? ` · entendí: ${intentLabel}` : ""}
                </>
              )}
            </p>

            <div className="flex items-center gap-2">
              {/* switch Explorar / Directo al grano */}
              <div className="flex rounded-xl border p-0.5" style={{ borderColor: C.line, background: C.bg }} role="group" aria-label="Modo de vista">
                <button
                  type="button"
                  onClick={() => cambiarVista("explorar")}
                  aria-pressed={vista === "explorar"}
                  data-testid="modo-explorar"
                  className="inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-bold transition"
                  style={vista === "explorar" ? { background: "#fff", color: C.ink, boxShadow: "0 1px 2px rgba(31,32,30,0.08)" } : { color: C.soft }}
                >
                  <LayoutGrid className="h-3.5 w-3.5" /> Explorar
                </button>
                <button
                  type="button"
                  onClick={() => cambiarVista("directo")}
                  aria-pressed={vista === "directo"}
                  data-testid="modo-directo"
                  className="inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-bold transition"
                  style={vista === "directo" ? { background: "#fff", color: C.ink, boxShadow: "0 1px 2px rgba(31,32,30,0.08)" } : { color: C.soft }}
                >
                  <List className="h-3.5 w-3.5" /> Directo al grano
                </button>
              </div>
            </div>
          </div>

          {/* orden + categorías (discretos) */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px]">
            <span className="font-semibold" style={{ color: C.soft }}>
              Ordenar:
            </span>
            {/* celular: un select simple, sin ruido */}
            <select
              aria-label="Ordenar productos"
              value={sort}
              onChange={(e) => {
                const v = e.target.value;
                window.location.href = qs({ sort: v || undefined, page: undefined });
              }}
              className="rounded-lg border bg-white px-2 py-1 text-[12px] font-semibold outline-none lg:hidden"
              style={{ borderColor: C.line, color: C.ink }}
            >
              {SORTS.map((s) => (
                <option key={s.v} value={s.v}>
                  {s.label}
                </option>
              ))}
            </select>
            {/* desktop: links discretos */}
            <span className="hidden flex-wrap items-center gap-x-3 lg:flex">
              {SORTS.map((s) => (
                <Link
                  key={s.v}
                  href={qs({ sort: s.v || undefined, page: undefined })}
                  className="rounded px-1.5 py-0.5 transition hover:underline"
                  style={sort === s.v ? { color: C.olive, fontWeight: 800, textDecoration: "underline" } : { color: C.soft }}
                >
                  {s.label}
                </Link>
              ))}
            </span>
            <details className="ml-auto">
              <summary className="flex cursor-pointer list-none items-center gap-1 font-semibold" style={{ color: C.olive }}>
                Ver todas las categorías <ChevronDown className="h-3.5 w-3.5" />
              </summary>
              <div className="mt-2 grid gap-x-6 gap-y-2 rounded-xl border bg-white p-3 sm:grid-cols-2 lg:grid-cols-3" style={{ borderColor: C.line }}>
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
        </header>

        {/* ---------- Resultados ---------- */}
        <div className="mt-4 flex items-baseline justify-between gap-3">
          <h2 className="text-[15px] font-extrabold" style={{ color: C.ink }}>
            {titulo}
          </h2>
          {q && (
            <Link href="/productos" className="text-[12px] font-semibold hover:underline" style={{ color: C.olive }}>
              Limpiar búsqueda
            </Link>
          )}
        </div>

        {items.length === 0 ? (
          <div className="mt-3 rounded-2xl border bg-white p-10 text-center" style={{ borderColor: C.line }}>
            <p className="text-[15px] font-bold" style={{ color: C.ink }}>
              No encontramos nada con eso
            </p>
            <p className="mx-auto mt-1 max-w-md text-[13px]" style={{ color: C.soft }}>
              Probá con otras palabras (por ejemplo “cemento”, “pintura”, “taladro”) o mirá todas las categorías.
            </p>
            <Link
              href="/productos"
              className="mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-bold text-white"
              style={{ background: C.olive }}
            >
              Ver todo el catálogo
            </Link>
          </div>
        ) : vista === "explorar" ? (
          <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3" data-testid="mostrador-grid">
            {items.map((p) => (
              <Tarjeta key={p.id} p={p} comprasOnline={comprasOnline} />
            ))}
          </div>
        ) : (
          <ul className="mt-3 overflow-hidden rounded-xl border bg-white" style={{ borderColor: C.line }} data-testid="mostrador-lista">
            {items.map((p) => (
              <Fila key={p.id} p={p} comprasOnline={comprasOnline} />
            ))}
          </ul>
        )}

        {/* ---------- En el inicio: ir al catálogo completo ---------- */}
        {variante === "inicio" && (
          <div className="mt-5 flex justify-center">
            <Link
              href={cat ? `/productos?cat=${cat}` : "/productos"}
              className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-[13.5px] font-bold text-white transition hover:bg-[#3C4335]"
              style={{ background: C.olive }}
            >
              Ver el catálogo completo ({fmtNumber(total)} productos) <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {/* ---------- Paginación ---------- */}
        {variante === "catalogo" && pages > 1 && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
            {page > 1 && (
              <Link href={qs({ page: page - 1 > 1 ? String(page - 1) : undefined })} className="rounded-lg border px-3 py-2 text-[12.5px] font-bold" style={{ borderColor: C.line, color: C.olive, background: "#fff" }}>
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
                    className="flex h-9 min-w-9 items-center justify-center rounded-lg border px-2 text-[12.5px] font-bold"
                    style={n === page ? { background: C.olive, borderColor: C.olive, color: "#fff" } : { borderColor: C.line, color: C.ink, background: "#fff" }}
                  >
                    {n}
                  </Link>
                </span>
              ))}
            {page < pages && (
              <Link href={qs({ page: String(page + 1) })} className="rounded-lg border px-3 py-2 text-[12.5px] font-bold" style={{ borderColor: C.line, color: C.olive, background: "#fff" }}>
                Siguiente →
              </Link>
            )}
          </div>
        )}

        <p className="mt-6 text-center text-[11.5px]" style={{ color: C.soft }}>
          Precios finales con IVA. Si algo no aparece, escribinos y lo buscamos.
        </p>
      </div>

      {/* ---------- Barra inferior (solo celular) ---------- */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-white/95 backdrop-blur lg:hidden"
        style={{ borderColor: C.line, paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Accesos rápidos"
        data-testid="mostrador-bottomnav"
      >
        <div className="grid grid-cols-4">
          {[
            { href: "/", label: "Inicio", icon: HomeIcon },
            { href: "/productos", label: "Catálogo", icon: Store },
            { href: "/carrito", label: "Carrito", icon: ShoppingCart },
          ].map((it) => (
            <Link key={it.href} href={it.href} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold" style={{ color: C.soft }}>
              <it.icon className="h-5 w-5" />
              {it.label}
            </Link>
          ))}
          <a href={WA} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold" style={{ color: C.olive }}>
            <MessageCircle className="h-5 w-5" />
            WhatsApp
          </a>
        </div>
      </nav>
    </div>
  );
}
