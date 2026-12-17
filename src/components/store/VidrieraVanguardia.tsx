"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Minus, Plus, ShoppingBag, Star, Truck, MapPin, Clock } from "lucide-react";
import { fmtARS, fmtNumber } from "@/lib/format";
import AddToCartButton from "./AddToCartButton";
import { fotoProducto } from "./vidriera-data";

/**
 * VIDRIERA VANGUARDIA (v42) — rediseño total de la home.
 *
 * Solo pantalla: no toca base de datos, API, admin, carrito ni checkout.
 * El "sumar" usa el AddToCartButton existente, que ya habla con @/lib/cart.
 *
 * Dirección de arte:
 *  - lienzo negro tinta, tipografía enorme, hairlines al 12%,
 *    microcopys en versalita espaciada y acento amarillo DA-DI.
 *  - marquesina en movimiento, aro girando alrededor de la máquina,
 *    bento asimétrico de rubros y rail horizontal de destacados.
 */

const INK = "#0B0B0A";
const BONE = "#F3EFE6";
const YELLOW = "#FDD613";
const ACID = "#C6F24E";

export type MaquinaV = {
  id: string;
  corto: string;
  eyebrow: string;
  titulo: string;
  titulo2: string;
  desc: string;
  img: string;
  alt: string;
  specs: { v: string; l: string }[];
  wa: string;
  hit: { id: number; slug: string; name: string; price: number; unit: string; image: string | null; store_name: string } | null;
}

export type RubroV = { name: string; slug: string; subs: number };
export type DestacadoV = {
  id: number;
  slug: string;
  name: string;
  price: number;
  unit: string;
  image: string | null;
  storeName: string;
  brand: string | null;
};

const PALABRAS = [
  "CEMENTO", "PINTURA", "HIERRO", "MADERA", "TALADROS", "CHAPAS", "LADRILLOS",
  "PLOMERÍA", "ELECTRICIDAD", "TORNILLOS", "MEMBRANAS", "CAMPO",
];

const CALCULOS = [
  { t: "Pared portante Steel Framing", d: "Perfiles, placas, aislante y tornillería por m².", href: "/productos?cat=construccion-en-seco" },
  { t: "Tabique interior con placa de yeso", d: "Montantes, soleras, placas y masilla por m².", href: "/productos?cat=construccion-en-seco" },
  { t: "Pintado de superficies con látex", d: "Litros de pintura, rodillos y cinta por m².", href: "/productos?cat=pinturas-latex" },
  { t: "Impermeabilización de cubiertas", d: "Membrana, imprimación y refuerzos por m².", href: "/productos?cat=membranas-e-impermeabilizantes" },
];

const CSS = `
@keyframes vv-marquee { from { transform: translate3d(0,0,0) } to { transform: translate3d(-50%,0,0) } }
@keyframes vv-marquee-rev { from { transform: translate3d(-50%,0,0) } to { transform: translate3d(0,0,0) } }
@keyframes vv-spin { to { transform: rotate(360deg) } }
@keyframes vv-float { 0%,100% { transform: translateY(0) rotate(-1deg) } 50% { transform: translateY(-14px) rotate(1deg) } }
@keyframes vv-blink { 0%,100% { opacity: 1 } 50% { opacity: .25 } }
.vv-marquee { display:flex; width:max-content; animation: vv-marquee 32s linear infinite; }
.vv-marquee--slow { animation-duration: 55s; }
.vv-marquee--rev { animation: vv-marquee-rev 44s linear infinite; }
.vv-spin { animation: vv-spin 26s linear infinite; }
.vv-float { animation: vv-float 7s ease-in-out infinite; }
.vv-blink { animation: vv-blink 1.8s ease-in-out infinite; }
[data-reveal] { opacity: 0; transform: translateY(30px) scale(.985); transition: opacity .7s cubic-bezier(.2,.7,.2,1), transform .7s cubic-bezier(.2,.7,.2,1); }
[data-reveal].is-in { opacity: 1; transform: none; }
.vv-noise { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='.32'/%3E%3C/svg%3E"); }
.vv-line::after { content:""; position:absolute; left:0; right:0; bottom:-1px; height:1px; background: currentColor; transform: scaleX(0); transform-origin: left; transition: transform .35s ease; }
.vv-line:hover::after { transform: scaleX(1); }
@media (prefers-reduced-motion: reduce) {
  .vv-marquee, .vv-marquee--rev, .vv-spin, .vv-float, .vv-blink { animation: none !important; }
  [data-reveal] { opacity: 1; transform: none; }
}
`;

function useReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll("[data-reveal]"));
    if (!("IntersectionObserver" in window)) {
      els.forEach((e) => e.classList.add("is-in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            (e.target as HTMLElement).classList.add("is-in");
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.08 },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}

/* ------------------------------ marquesina ------------------------------ */

function Marquesa({ items, reverse = false, slow = false, className = "" }: { items: string[]; reverse?: boolean; slow?: boolean; className?: string }) {
  const row = (
    <div className="flex shrink-0 items-center">
      {items.map((w, i) => (
        <span key={`${w}-${i}`} className="flex items-center gap-6 px-6 text-[13px] font-bold uppercase tracking-[0.28em]">
          {w}
          <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} />
        </span>
      ))}
    </div>
  );
  return (
    <div className={`overflow-hidden ${className}`}>
      <div className={`vv-marquee ${reverse ? "vv-marquee--rev" : ""} ${slow ? "vv-marquee--slow" : ""}`}>
        {row}
        {row}
      </div>
    </div>
  );
}

/* ------------------------------- máquina ------------------------------- */

function Spotlight({ m, comprasOnline }: { m: MaquinaV; comprasOnline: boolean }) {
  const [qty, setQty] = useState(1);
  return (
    <div className="relative">
      {/* aro girando + disco */}
      <div className="relative mx-auto aspect-square w-full max-w-[320px]">
        <div className="absolute inset-0 rounded-full" style={{ background: `radial-gradient(circle at 50% 45%, ${YELLOW}22 0%, ${YELLOW}0 62%)` }} />
        <div className="vv-spin absolute inset-[3%] rounded-full border border-dashed" style={{ borderColor: `${YELLOW}55` }} />
        <div className="absolute inset-[9%] rounded-full" style={{ background: `linear-gradient(160deg, ${YELLOW} 0%, #E9C300 100%)` }} />
        <div className="absolute inset-[9%] rounded-full opacity-25 vv-noise" />
        <img
          src={m.img}
          alt={m.alt}
          className="vv-float absolute left-1/2 top-1/2 w-[78%] -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_30px_50px_rgba(0,0,0,.35)]"
        />
      </div>

      {/* precio, debajo del disco */}
      <div className="mt-3 flex items-baseline justify-center gap-2 whitespace-nowrap">
        {m.hit ? (
          <>
            <span className="text-[clamp(1.7rem,2.6vw,2.3rem)] font-black leading-none tracking-[-0.04em]" style={{ color: YELLOW }}>
              {fmtARS(m.hit.price)}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: `${BONE}80` }}>
              / {m.hit.unit}
            </span>
          </>
        ) : (
          <span className="rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em]" style={{ borderColor: `${BONE}33`, color: BONE }}>
            Consultar precio
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        {m.hit ? (
          comprasOnline ? (
            <>
              <div className="flex items-center rounded-full border" style={{ borderColor: `${BONE}33` }}>
                <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Restar uno" className="flex h-11 w-10 items-center justify-center rounded-l-full transition hover:bg-white/10" style={{ color: BONE }}>
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-7 text-center text-[14px] font-black" style={{ color: BONE }}>{qty}</span>
                <button type="button" onClick={() => setQty((q) => q + 1)} aria-label="Sumar uno" className="flex h-11 w-10 items-center justify-center rounded-r-full transition hover:bg-white/10" style={{ color: BONE }}>
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <AddToCartButton
                qty={qty}
                label={qty > 1 ? `Sumar ${qty}` : "Sumar al carrito"}
                className="!h-11 !rounded-full !bg-[#FDD613] !px-5 !text-[13px] !font-black !uppercase !tracking-[0.08em] !text-[#0B0B0A] hover:!bg-[#e6b800]"
                item={{
                  productId: m.hit.id,
                  slug: m.hit.slug,
                  name: m.hit.name,
                  price: m.hit.price,
                  unit: m.hit.unit,
                  image: m.hit.image,
                  storeName: m.hit.store_name,
                }}
              />
            </>
          ) : (
            <Link href={`/productos/${m.hit.slug}`} className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-[13px] font-black uppercase tracking-[0.08em]" style={{ background: YELLOW, color: INK }}>
              Ver ficha <ArrowUpRight className="h-4 w-4" />
            </Link>
          )
        ) : (
          <a href={`https://wa.me/5493583404907?text=${encodeURIComponent(m.wa)}`} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-[13px] font-black uppercase tracking-[0.08em]" style={{ background: YELLOW, color: INK }}>
            Consultar <ArrowUpRight className="h-4 w-4" />
          </a>
        )}
        <Link href={m.hit ? `/productos/${m.hit.slug}` : "/productos"} className="inline-flex h-11 items-center gap-2 rounded-full border px-5 text-[12px] font-bold uppercase tracking-[0.14em] transition hover:bg-white/10" style={{ borderColor: `${BONE}33`, color: BONE }}>
          Ver ficha completa <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

/* ------------------------------ componente ------------------------------ */

export default function VidrieraVanguardia({
  maquinas,
  rubros,
  destacados,
  totalProductos,
  comprasOnline,
}: {
  maquinas: MaquinaV[];
  rubros: RubroV[];
  destacados: DestacadoV[];
  totalProductos: number;
  comprasOnline: boolean;
}) {
  const [sel, setSel] = useState(0);
  useReveal();
  const m = maquinas[sel] ?? maquinas[0];

  const stats = useMemo(
    () => [
      { k: fmtNumber(totalProductos), v: "productos activos" },
      { k: fmtNumber(rubros.length), v: "rubros" },
      { k: "4,6★", v: "en Google Maps" },
      { k: "24 h", v: "respuesta WhatsApp" },
    ],
    [totalProductos, rubros.length],
  );

  return (
    <div style={{ background: INK, color: BONE }} className="relative overflow-hidden">
      <style>{CSS}</style>

      {/* ------------------------------- HERO ------------------------------- */}
      <section className="relative">
        {/* hairline grid de fondo */}
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.16]">
          <div className="mx-auto flex h-full max-w-[1440px] justify-between px-4 sm:px-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className="h-full w-px" style={{ background: BONE }} />
            ))}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[1440px] px-4 pb-10 pt-8 sm:px-6 sm:pt-10">
          {/* barra fina */}
          <div className="flex items-center justify-between border-b pb-4 text-[10.5px] font-bold uppercase tracking-[0.22em]" style={{ borderColor: `${BONE}26`, color: `${BONE}aa` }}>
            <span className="flex items-center gap-2 whitespace-nowrap">
              <span className="vv-blink inline-block h-1.5 w-1.5 rounded-full" style={{ background: ACID }} />
              Mattaldi · Cba
            </span>
            <span className="hidden sm:inline">Lun a vie 8–12 / 15–19 h</span>
            <span className="hidden items-center gap-1.5 whitespace-nowrap sm:flex">
              <Star className="h-3 w-3" style={{ color: YELLOW }} fill={YELLOW} /> 4,6 · ferretería de barrio, stock real
            </span>
            <span className="flex items-center gap-1.5 whitespace-nowrap sm:hidden">
              <Star className="h-3 w-3" style={{ color: YELLOW }} fill={YELLOW} /> 4,6
            </span>
          </div>

          <div className="grid gap-8 pt-7 lg:grid-cols-12 lg:gap-6 lg:pt-9">
            {/* ---------- titular ---------- */}
            <div className="lg:col-span-7">
              <p className="text-[11px] font-bold uppercase tracking-[0.3em]" style={{ color: `${BONE}80` }}>
                Ferretería &amp; materiales — desde el mostrador de siempre
              </p>

              <h1 className="mt-4 text-[clamp(2.7rem,7.4vw,6.4rem)] font-black uppercase leading-[0.84] tracking-[-0.055em]">
                <span className="block">Todo</span>
                <span className="block">empieza</span>
                <span className="block">
                  en un{" "}
                  <span className="inline-block -rotate-[1.2deg] px-2" style={{ background: YELLOW, color: INK }}>
                    tornillo
                  </span>
                </span>
              </h1>

              <p className="mt-6 max-w-[46ch] text-[15px] leading-relaxed" style={{ color: `${BONE}cc` }}>
                {fmtNumber(totalProductos)} productos con precio final y stock de verdad: corralón, pintura, herramientas, electricidad y todo para el campo.
                Sin vueltas, sin cuentas raras.
              </p>

              {/* buscador protagonista */}
              <form action="/productos" role="search" className="mt-7">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <input
                      name="q"
                      type="search"
                      placeholder="¿Qué vas a hacer hoy?  “pintar un cuarto”, “hacer una vereda”…"
                      aria-label="Buscar por lo que querés hacer"
                      className="h-14 w-full rounded-full border bg-transparent pl-6 pr-4 text-[14px] outline-none transition placeholder:text-[13px] focus:border-[#FDD613]"
                      style={{ borderColor: `${BONE}33`, color: BONE }}
                    />
                  </div>
                  <button type="submit" className="inline-flex h-14 items-center justify-center gap-2 rounded-full px-7 text-[12.5px] font-black uppercase tracking-[0.14em] transition hover:brightness-110" style={{ background: YELLOW, color: INK }}>
                    Buscar <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[
                    { l: "Pintar un cuarto", q: "pintura" },
                    { l: "Hacer una vereda", q: "cemento" },
                    { l: "Colgar una repisa", q: "tornillo" },
                    { l: "Levantar un tabique", q: "ladrillo" },
                    { l: "Arreglar una pérdida", q: "plomería" },
                  ].map((c) => (
                    <Link
                      key={c.l}
                      href={`/productos?q=${encodeURIComponent(c.q)}`}
                      className="rounded-full border px-3 py-1.5 text-[11px] font-semibold transition hover:border-[#FDD613] hover:text-[#FDD613]"
                      style={{ borderColor: `${BONE}26`, color: `${BONE}bb` }}
                    >
                      {c.l}
                    </Link>
                  ))}
                </div>
              </form>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-[10.5px] font-bold uppercase tracking-[0.2em]" style={{ color: `${BONE}70` }}>
                <span className="flex items-center gap-1.5"><Truck className="h-3.5 w-3.5" /> Envíos a la zona</span>
                <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> San Juan 441</span>
                <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> Retiro en el día</span>
              </div>
            </div>

            {/* ---------- spotlight de máquina ---------- */}
            <div className="relative overflow-hidden lg:col-span-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.28em]" style={{ color: `${BONE}70` }}>
                    {m.eyebrow}
                  </p>
                  <p className="mt-1 text-[clamp(1.15rem,1.7vw,1.6rem)] font-black uppercase leading-[1.02] tracking-[-0.02em]" style={{ color: YELLOW }}>
                    {m.titulo} {m.titulo2}
                  </p>
                </div>
                <span className="hidden shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] sm:block" style={{ borderColor: `${BONE}33`, color: `${BONE}88` }}>
                  {String(sel + 1).padStart(2, "0")} / {String(maquinas.length).padStart(2, "0")}
                </span>
              </div>

              <div className="mx-auto mt-2 max-w-[380px]">
                <Spotlight m={m} comprasOnline={comprasOnline} />
              </div>

              <p className="mx-auto mt-3 max-w-[38ch] text-center text-[12.5px] leading-snug" style={{ color: `${BONE}99` }}>
                {m.desc}
              </p>

              {/* specs */}
              <div className="mt-4 grid grid-cols-3 gap-2 border-t pt-3" style={{ borderColor: `${BONE}1f` }}>
                {m.specs.map((s) => (
                  <div key={s.l} className="text-center">
                    <p className="text-[15px] font-black leading-none" style={{ color: BONE }}>{s.v}</p>
                    <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.2em]" style={{ color: `${BONE}66` }}>{s.l}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ---------- selector de máquinas ---------- */}
          <div className="mt-9 -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="flex min-w-max gap-1.5">
              {maquinas.map((mm, i) => (
                <button
                  key={mm.id}
                  type="button"
                  onClick={() => setSel(i)}
                  aria-pressed={i === sel}
                  className="rounded-full border px-4 py-2 text-[11.5px] font-bold uppercase tracking-[0.12em] transition"
                  style={
                    i === sel
                      ? { background: YELLOW, borderColor: YELLOW, color: INK }
                      : { borderColor: `${BONE}26`, color: `${BONE}aa` }
                  }
                >
                  {mm.corto}
                </button>
              ))}
              <Link
                href="/productos?cat=herramientas-electricas"
                className="ml-2 inline-flex items-center gap-1.5 px-2 py-2 text-[11.5px] font-bold uppercase tracking-[0.12em] underline decoration-1 underline-offset-4"
                style={{ color: YELLOW }}
              >
                Todas las herramientas <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------- MARQUESINA ----------------------------- */}
      <div style={{ background: YELLOW, color: INK }}>
        <div className="border-y py-2.5" style={{ borderColor: `${INK}22` }}>
          <Marquesa items={PALABRAS} />
        </div>
      </div>

      {/* ------------------------------ STATS ------------------------------ */}
      <section className="border-b" style={{ borderColor: `${BONE}1f` }}>
        <div className="mx-auto grid w-full max-w-[1440px] grid-cols-2 gap-px px-4 py-8 sm:grid-cols-4 sm:px-6" data-reveal>
          {stats.map((s) => (
            <div key={s.v} className="px-1">
              <p className="text-[clamp(1.5rem,3vw,2.4rem)] font-black leading-none tracking-[-0.04em]" style={{ color: YELLOW }}>{s.k}</p>
              <p className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.22em]" style={{ color: `${BONE}70` }}>{s.v}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------- CUADRADITOS DE PRODUCTOS ------------------- */}
      <section className="relative border-t" style={{ borderColor: `${BONE}1f`, background: "#0F0F0D" }}>
        <div className="mx-auto w-full max-w-[1440px] px-4 py-14 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div data-reveal>
              <p className="text-[10.5px] font-bold uppercase tracking-[0.3em]" style={{ color: `${BONE}70` }}>
                Para arrancar hoy
              </p>
              <h2 className="mt-2 text-[clamp(1.9rem,4.4vw,3.4rem)] font-black uppercase leading-[0.9] tracking-[-0.04em]">
                Destacados de la semana
              </h2>
              <p className="mt-2 max-w-[42ch] text-[12.5px]" style={{ color: `${BONE}80` }}>
                Los cuadraditos del mostrador: tocá uno y lo sumás al carrito sin salir de acá.
              </p>
            </div>
            <Link href="/productos" className="group inline-flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.18em]" style={{ color: YELLOW }}>
              <span className="vv-line relative">Ver catálogo completo</span>
              <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
            {destacados.map((p, i) => (
              <article
                key={p.id}
                data-reveal
                style={{ transitionDelay: `${Math.min(i * 70, 460)}ms` }}
                className="group relative flex h-full flex-col"
              >
                <Link
                  href={`/productos/${p.slug}`}
                  className="relative block aspect-square overflow-hidden"
                  style={{ background: BONE }}
                >
                  {p.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={fotoProducto(p.image).src ?? p.image}
                      alt={p.name}
                      className={
                        fotoProducto(p.image).recorte
                          ? "h-full w-full scale-[1.18] object-contain transition duration-[700ms] ease-out group-hover:scale-[1.26]"
                          : "h-full w-full scale-[1.06] object-cover mix-blend-multiply transition duration-[700ms] ease-out group-hover:scale-[1.12]"
                      }
                      style={
                        fotoProducto(p.image).recorte
                          ? undefined
                          : {
                              WebkitMaskImage: "radial-gradient(ellipse 54% 54% at 50% 50%, #000 42%, transparent 88%)",
                              maskImage: "radial-gradient(ellipse 54% 54% at 50% 50%, #000 42%, transparent 88%)",
                            }
                      }
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <ShoppingBag className="h-10 w-10" style={{ color: `${INK}33` }} />
                    </div>
                  )}
                  <span
                    className="absolute left-0 top-0 px-2 py-1 text-[9.5px] font-black uppercase tracking-[0.16em] transition-colors"
                    style={{ background: INK, color: BONE }}
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                    style={{ boxShadow: `inset 0 0 0 3px ${YELLOW}` }}
                  />
                </Link>

                <div className="flex flex-1 flex-col pt-2.5">
                  <Link href={`/productos/${p.slug}`} className="line-clamp-2 min-h-[2.7em] text-[12.5px] font-bold leading-snug hover:underline">
                    {p.name}
                  </Link>
                  <p className="mt-1 truncate text-[9.5px] font-bold uppercase tracking-[0.18em]" style={{ color: `${BONE}60` }}>
                    {p.unit}
                    {p.brand ? ` · ${p.brand}` : ""}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-2.5">
                    <span className="whitespace-nowrap text-[16px] font-black tracking-[-0.03em]" style={{ color: YELLOW }}>
                      {fmtARS(p.price)}
                    </span>
                    {comprasOnline && (
                      <AddToCartButton
                        label="+"
                        className="!h-9 !w-9 !rounded-full !bg-[#FDD613] !p-0 !text-[18px] !font-black !leading-none !text-[#0B0B0A] hover:!bg-[#e6b800]"
                        item={{ productId: p.id, slug: p.slug, name: p.name, price: p.price, unit: p.unit, image: p.image, storeName: p.storeName }}
                      />
                    )}
                  </div>
                </div>
              </article>
            ))}

            {/* último cuadradito: todo el catálogo */}
            <Link
              href="/productos"
              data-reveal
              style={{ background: YELLOW, color: INK, transitionDelay: `${Math.min(destacados.length * 70, 520)}ms` }}
              className="group flex aspect-square flex-col justify-between p-4 transition hover:brightness-105"
            >
              <span className="text-[9.5px] font-black uppercase tracking-[0.2em]">3.125 referencias</span>
              <span className="text-[clamp(1.05rem,1.6vw,1.5rem)] font-black uppercase leading-[0.95] tracking-[-0.02em]">
                Ver todo el catálogo
              </span>
              <span className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em]">Entrar al mostrador</span>
                <ArrowUpRight className="h-5 w-5 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* ------------------------------ RUBROS ------------------------------ */}
      <section id="rubros" className="mx-auto w-full max-w-[1440px] px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-4" style={{ borderColor: `${BONE}26` }}>
          <div data-reveal>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.3em]" style={{ color: `${BONE}70` }}>El mapa del corralón</p>
            <h2 className="mt-2 text-[clamp(1.9rem,4.4vw,3.4rem)] font-black uppercase leading-[0.9] tracking-[-0.04em]">
              Comprá por rubro
            </h2>
          </div>
          <Link href="/productos" className="group inline-flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.18em]" style={{ color: YELLOW }}>
            <span className="vv-line relative">Ver productos</span>
            <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </div>

        <ul className="mt-2">
          {rubros.map((r, i) => (
            <li key={r.slug} data-reveal style={{ transitionDelay: `${Math.min(i * 40, 240)}ms` }}>
              <Link
                href={`/productos?cat=${r.slug}`}
                className="group relative flex items-center gap-4 border-b py-4 transition-colors sm:gap-8"
                style={{ borderColor: `${BONE}14` }}
              >
                <span aria-hidden className="pointer-events-none absolute inset-0 origin-left scale-x-0 opacity-0 transition-all duration-300 group-hover:scale-x-100 group-hover:opacity-100" style={{ background: YELLOW }} />
                <span className="relative w-8 shrink-0 text-[11px] font-black tabular-nums transition-colors group-hover:text-[#0B0B0A]" style={{ color: `${BONE}55` }}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="relative min-w-0 flex-1 truncate text-[clamp(1.05rem,2.4vw,1.9rem)] font-black uppercase tracking-[-0.02em] transition-colors group-hover:text-[#0B0B0A]">
                  {r.name}
                </span>
                <span className="relative hidden shrink-0 text-[10px] font-bold uppercase tracking-[0.2em] transition-colors group-hover:text-[#0B0B0A] sm:block" style={{ color: `${BONE}66` }}>
                  {r.subs} subrubros
                </span>
                <ArrowUpRight className="relative h-4 w-4 shrink-0 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#0B0B0A]" style={{ color: `${BONE}66` }} />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ----------------------------- CÁLCULOS ----------------------------- */}
      <section className="mx-auto w-full max-w-[1440px] px-4 py-14 sm:px-6">
        <div className="border-b pb-4" style={{ borderColor: `${BONE}26` }} data-reveal>
          <p className="text-[10.5px] font-bold uppercase tracking-[0.3em]" style={{ color: `${BONE}70` }}>Cálculo de materiales</p>
          <h2 className="mt-2 text-[clamp(1.9rem,4.4vw,3.4rem)] font-black uppercase leading-[0.9] tracking-[-0.04em]">
            Calculá antes de comprar
          </h2>
        </div>
        <ul className="mt-2">
          {CALCULOS.map((c, i) => (
            <li key={c.t} data-reveal style={{ transitionDelay: `${i * 60}ms` }}>
              <Link href={c.href} className="group relative flex flex-col gap-1 border-b py-4 sm:flex-row sm:items-center sm:gap-6" style={{ borderColor: `${BONE}14` }}>
                <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100" style={{ background: YELLOW }} />
                <span className="text-[clamp(1.05rem,2.2vw,1.6rem)] font-black uppercase leading-tight tracking-[-0.02em] transition-colors group-hover:text-[#FDD613] sm:w-[58%]">
                  {c.t}
                </span>
                <span className="flex-1 text-[12px] leading-snug" style={{ color: `${BONE}88` }}>{c.d}</span>
                <ArrowRight className="hidden h-4 w-4 shrink-0 transition group-hover:translate-x-1 sm:block" style={{ color: YELLOW }} />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ------------------------------- LOCAL ------------------------------- */}
      <section className="relative overflow-hidden border-t" style={{ borderColor: `${BONE}1f` }}>
        <div className="mx-auto w-full max-w-[1440px] px-4 py-14 sm:px-6" data-reveal>
          <p className="text-[10.5px] font-bold uppercase tracking-[0.3em]" style={{ color: `${BONE}70` }}>Vení al local</p>
          <p className="mt-3 text-[clamp(2rem,7vw,5.6rem)] font-black uppercase leading-[0.85] tracking-[-0.05em]" style={{ WebkitTextStroke: `1px ${BONE}55`, color: "transparent" }}>
            San Juan 441
          </p>
          <div className="mt-6 grid gap-6 border-t pt-6 sm:grid-cols-3" style={{ borderColor: `${BONE}1f` }}>
            <p className="text-[13px] leading-relaxed" style={{ color: `${BONE}bb` }}>
              Mattaldi, Córdoba. Pinturas, herramientas, electricidad, plomería, construcción y todo para el campo.
            </p>
            <p className="text-[13px] leading-relaxed" style={{ color: `${BONE}bb` }}>
              Lun a vie 8 a 12 y 15 a 19 h.<br />
              (03583) 481-603 · WhatsApp 3583 404-907
            </p>
            <div className="flex flex-wrap items-start gap-2 sm:justify-end">
              <a
                href="https://wa.me/5493583404907?text=Hola%20DA-DI!%20Quiero%20hacer%20una%20consulta."
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 items-center gap-2 rounded-full px-6 text-[12px] font-black uppercase tracking-[0.14em] transition hover:brightness-110"
                style={{ background: YELLOW, color: INK }}
              >
                Escribinos <ArrowUpRight className="h-4 w-4" />
              </a>
              <Link href="/productos" className="inline-flex h-12 items-center gap-2 rounded-full border px-6 text-[12px] font-bold uppercase tracking-[0.14em] transition hover:bg-white/10" style={{ borderColor: `${BONE}33`, color: BONE }}>
                Ver productos <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
        <div className="border-t py-2.5" style={{ borderColor: `${BONE}1f`, color: `${BONE}55` }}>
          <Marquesa items={["PRECIO FINAL", "STOCK REAL", "ATENCIÓN PERSONA", "ENVÍOS A LA ZONA", "COMPRA PROTEGIDA"]} reverse slow />
        </div>
      </section>
    </div>
  );
}
