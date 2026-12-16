"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, MessageCircle } from "lucide-react";
import AddToCartButton from "./AddToCartButton";
import { fmtARS } from "@/lib/format";

/**
 * Vidriera v36 — hero blanco estilo FORM:
 * fondo blanco, tipografía negra gigante, el producto fotorrealista al centro
 * y ficha técnica abajo. Carrusel con las herramientas (tabs, flechas,
 * swipe y teclado). Si la herramienta está en el catálogo real, muestra su
 * precio y el botón "Agregar al carrito"; si no, invita a consultar.
 */

export type VidrieraCatalogoItem = {
  id: number;
  slug: string;
  name: string;
  price: number;
  unit: string;
  image: string | null;
  storeName: string;
};

export type VidrieraProducto = {
  id: "taladro" | "amoladora" | "mezcladora" | "compresor" | "hidrolavadora" | "desmalezadora" | "sierra";
  corto: string;
  eyebrow: string;
  titulo: string;
  titulo2: string;
  desc: string;
  img: string;
  alt: string;
  specs: { v: string; l: string }[];
  wa: string;
};

export const VIDRIERA_PRODUCTOS: VidrieraProducto[] = [
  {
    id: "taladro",
    corto: "Taladro",
    eyebrow: "Taladro percutor 650 W",
    titulo: "Poder.",
    titulo2: "En cada perforación.",
    desc: "Mandril de 13 mm, velocidad variable y función percusión para mampostería.",
    img: "/img/vidriera/taladro.webp",
    alt: "Taladro percutor inalámbrico amarillo y negro sobre fondo blanco",
    specs: [
      { v: "650 W", l: "Potencia" },
      { v: "13 mm", l: "Mandril" },
      { v: "Percutor", l: "Función" },
    ],
    wa: "Hola DA-DI! Me interesa el Taladro percutor 650 W. ¿Me pasan precio y disponibilidad?",
  },
  {
    id: "amoladora",
    corto: "Amoladora",
    eyebrow: "Amoladora angular 4½\" 850 W",
    titulo: "Corte.",
    titulo2: "En cada ángulo.",
    desc: "850 W para corte y desbaste de metal y mampostería. Incluye disco.",
    img: "/img/vidriera/amoladora.webp",
    alt: "Amoladora angular amarilla y negra sobre fondo blanco",
    specs: [
      { v: "850 W", l: "Potencia" },
      { v: "4½\"", l: "Diámetro" },
      { v: "220 V", l: "Alimentación" },
    ],
    wa: "Hola DA-DI! Me interesa la Amoladora angular 4½\" 850 W. ¿Me pasan precio y disponibilidad?",
  },
  {
    id: "mezcladora",
    corto: "Mezcladora",
    eyebrow: "Mezcladora de pintura y mortero",
    titulo: "Mezcla.",
    titulo2: "Sin esfuerzo.",
    desc: "Dos empuñaduras y varilla de acero para pinturas, pastinas y morteros.",
    img: "/img/vidriera/mezcladora.webp",
    alt: "Mezcladora eléctrica de pintura y mortero amarilla y negra sobre fondo blanco",
    specs: [
      { v: "1600 W", l: "Potencia" },
      { v: "140 mm", l: "Varilla" },
      { v: "M14", l: "Rosca" },
    ],
    wa: "Hola DA-DI! Me interesa la Mezcladora de pintura y mortero. ¿Me pasan precio y disponibilidad?",
  },
  {
    id: "compresor",
    corto: "Compresor",
    eyebrow: "Compresor de aire 50 L",
    titulo: "Aire.",
    titulo2: "Bajo presión.",
    desc: "Tanque de 50 litros, ruedas y manómetro. Para inflado, pintura y herramientas neumáticas.",
    img: "/img/vidriera/compresor.webp",
    alt: "Compresor de aire de 50 litros con ruedas, amarillo y negro sobre fondo blanco",
    specs: [
      { v: "50 L", l: "Tanque" },
      { v: "8 bar", l: "Presión" },
      { v: "2 HP", l: "Motor" },
    ],
    wa: "Hola DA-DI! Me interesa el Compresor de aire 50 L. ¿Me pasan precio y disponibilidad?",
  },
  {
    id: "hidrolavadora",
    corto: "Hidrolavadora",
    eyebrow: "Hidrolavadora de alta presión",
    titulo: "Limpieza.",
    titulo2: "A toda presión.",
    desc: "Carro con ruedas, enrollador y lanza regulable. Para patios, autos y maquinaria.",
    img: "/img/vidriera/hidrolavadora.webp",
    alt: "Hidrolavadora de alta presión con ruedas y enrollador, amarilla y negra sobre fondo blanco",
    specs: [
      { v: "140 bar", l: "Presión" },
      { v: "1800 W", l: "Potencia" },
      { v: "6 m", l: "Manguera" },
    ],
    wa: "Hola DA-DI! Me interesa la Hidrolavadora de alta presión. ¿Me pasan precio y disponibilidad?",
  },
  {
    id: "desmalezadora",
    corto: "Desmalezadora",
    eyebrow: "Desmalezadora a nafta",
    titulo: "Campo.",
    titulo2: "Bajo control.",
    desc: "Motor 2 tiempos, manubrio en U y cabezal de nylon. Para pasto alto y malezas.",
    img: "/img/vidriera/desmalezadora.webp",
    alt: "Desmalezadora a nafta amarilla y negra sobre fondo blanco",
    specs: [
      { v: "43 cc", l: "Cilindrada" },
      { v: "28 mm", l: "Caño" },
      { v: "Nylon", l: "Cabezal" },
    ],
    wa: "Hola DA-DI! Me interesa la Desmalezadora a nafta. ¿Me pasan precio y disponibilidad?",
  },
  {
    id: "sierra",
    corto: "Sierra",
    eyebrow: "Sierra circular",
    titulo: "Precisión.",
    titulo2: "En cada corte.",
    desc: "Base regulable y guarda de seguridad. Para cortes rectos en madera.",
    img: "/img/vidriera/sierra.webp",
    alt: "Sierra circular amarilla y negra con batería, sobre fondo blanco",
    specs: [
      { v: "185 mm", l: "Disco" },
      { v: "20 V", l: "Batería" },
      { v: "6.000 rpm", l: "Velocidad" },
    ],
    wa: "Hola DA-DI! Me interesa la Sierra circular. ¿Me pasan precio y disponibilidad?",
  },
];

const WA_NUM = "5493583404907";
const waLink = (texto: string) => `https://wa.me/${WA_NUM}?text=${encodeURIComponent(texto)}`;

export default function VidrieraHero({
  catalogo = {},
  comprasOnline = true,
  totalProductos = 0,
}: {
  catalogo?: Partial<Record<VidrieraProducto["id"], VidrieraCatalogoItem | null>>;
  comprasOnline?: boolean;
  totalProductos?: number;
}) {
  const N = VIDRIERA_PRODUCTOS.length;
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);

  const go = useCallback(
    (k: number, d: number) => {
      setDir(d);
      setI(((k % N) + N) % N);
    },
    [N],
  );
  const next = useCallback(() => go(i + 1, 1), [go, i]);
  const prev = useCallback(() => go(i - 1, -1), [go, i]);

  // Precarga: las 7 imágenes pesan ~30 KB cada una → se traen todas una vez.
  useEffect(() => {
    VIDRIERA_PRODUCTOS.forEach((p) => {
      const im = new Image();
      im.src = p.img;
    });
  }, []);

  // Teclado: flechas ← → cuando el foco está dentro de la vidriera
  const secRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (!secRef.current) return;
      // solo si la vidriera está a la vista
      const r = secRef.current.getBoundingClientRect();
      if (r.bottom < 80 || r.top > window.innerHeight - 80) return;
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev]);

  // Swipe / arrastre sobre la imagen
  const sw = useRef<{ x: number; y: number } | null>(null);
  function onDown(e: React.PointerEvent) {
    sw.current = { x: e.clientX, y: e.clientY };
  }
  function onUp(e: React.PointerEvent) {
    const s = sw.current;
    sw.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) next();
      else prev();
    }
  }

  const p = VIDRIERA_PRODUCTOS[i];
  const cat = catalogo[p.id] ?? null;
  const eyebrow = cat?.name ?? p.eyebrow;
  const dirStyle = { "--vid-dir": dir } as CSSProperties;

  return (
    <section
      ref={secRef}
      data-testid="vidriera"
      data-activo={p.id}
      aria-roledescription="carrusel"
      aria-label="Herramientas destacadas DA-DI"
      className="relative w-full overflow-hidden border-b border-gray-100 bg-white text-black"
    >
      {/* Aviso para lectores de pantalla */}
      <p className="sr-only" aria-live="polite">
        {eyebrow}: {p.titulo} {p.titulo2}
      </p>

      <div className="container-x">
        <div className="grid items-center gap-x-8 gap-y-4 py-6 lg:grid-cols-[1fr_1.05fr] lg:py-8">
          {/* ——— Bloque A: eyebrow + titular gigante ——— */}
          <div key={`a-${i}`} className="vid-txt order-1 self-end lg:self-center" style={dirStyle}>
            <p className="flex items-center gap-2 text-[12px] font-semibold tracking-wide text-gray-500 sm:text-[13px]">
              <span aria-hidden className="inline-block h-2 w-2 rounded-full bg-yellow ring-2 ring-yellow/30" />
              {eyebrow}
            </p>
            <h1 className="mt-3 text-[clamp(2.7rem,6.4vw,5.1rem)] font-black leading-[0.93] tracking-[-0.045em] text-black">
              <span className="block">{p.titulo}</span>
              <span className="block">{p.titulo2}</span>
            </h1>
          </div>

          {/* ——— Bloque B: producto fotorrealista ——— */}
          <div
            className="vid-img order-2 row-span-2 select-none lg:col-start-2 lg:row-start-1"
            style={dirStyle}
            onPointerDown={onDown}
            onPointerUp={onUp}
            role="group"
            aria-label="Producto (deslizá para cambiar)"
          >
            <div className="relative mx-auto flex aspect-square w-full max-w-[min(560px,82vw)] items-center justify-center touch-pan-y">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.img}
                alt={p.alt}
                draggable={false}
                className="relative z-10 h-full w-full object-contain"
                decoding="async"
              />
            </div>
          </div>

          {/* ——— Bloque C: descripción + precio + botones ——— */}
          <div key={`c-${i}`} className="vid-txt order-3 self-start lg:col-start-1" style={dirStyle}>
            <p className="max-w-md text-[15px] leading-relaxed text-gray-500">{p.desc}</p>

            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
              {cat ? (
                <div className="leading-none">
                  <p className="text-[28px] font-extrabold tracking-tight text-black sm:text-[32px]">{fmtARS(cat.price)}</p>
                  <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">por {cat.unit}</p>
                </div>
              ) : (
                <p className="text-[15px] font-bold text-gray-400">Precio a consultar</p>
              )}

              {cat && comprasOnline ? (
                <AddToCartButton
                  item={{
                    productId: cat.id,
                    slug: cat.slug,
                    name: cat.name,
                    price: cat.price,
                    unit: cat.unit,
                    image: cat.image,
                    storeName: cat.storeName,
                  }}
                  label="Agregar al carrito"
                  className="px-5 py-3 text-[15px] font-extrabold"
                />
              ) : (
                <a
                  href={waLink(p.wa)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-yellow px-5 py-3 text-[15px] font-extrabold text-ink transition hover:bg-yellow-dark"
                >
                  <MessageCircle className="h-4 w-4" /> Consultar por WhatsApp
                </a>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
              {cat?.slug && (
                <Link
                  href={`/productos/${cat.slug}`}
                  className="inline-flex items-center gap-1 font-semibold text-black underline-offset-4 hover:underline"
                >
                  Ver ficha completa <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
              {!cat && (
                <Link
                  href="/productos?cat=herramientas-electricas"
                  className="inline-flex items-center gap-1 font-semibold text-black underline-offset-4 hover:underline"
                >
                  Ver herramientas en el catálogo <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* ——— Ficha técnica (3 números grandes) + flechas ——— */}
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t border-gray-200 py-5">
          <dl key={`s-${i}`} className="vid-txt grid flex-1 grid-cols-3 gap-x-4 sm:max-w-2xl sm:gap-x-10" style={dirStyle}>
            {p.specs.map((s) => (
              <div key={s.l}>
                <dd className="text-[22px] font-extrabold leading-none tracking-tight text-black sm:text-[30px]">{s.v}</dd>
                <dt className="mt-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">{s.l}</dt>
              </div>
            ))}
          </dl>

          <div className="flex items-center gap-2">
            <span className="mr-1 text-xs font-semibold tabular-nums text-gray-400">
              {String(i + 1).padStart(2, "0")} / {String(N).padStart(2, "0")}
            </span>
            <button
              type="button"
              onClick={prev}
              aria-label="Herramienta anterior"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-300 text-black transition hover:border-black hover:bg-black hover:text-white"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Herramienta siguiente"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-300 text-black transition hover:border-black hover:bg-black hover:text-white"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* ——— Selector de herramientas (tabs) ——— */}
        <div className="sticky bottom-0 z-20 -mx-4 border-t border-gray-100 bg-white/95 px-4 backdrop-blur-sm sm:mx-0 sm:px-0">
          <div
            role="tablist"
            aria-label="Elegí una herramienta"
            className="flex gap-1.5 overflow-x-auto py-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {VIDRIERA_PRODUCTOS.map((x, k) => (
              <button
                key={x.id}
                role="tab"
                type="button"
                aria-selected={k === i}
                data-vid-tab={x.id}
                onClick={() => go(k, k > i ? 1 : -1)}
                className={
                  k === i
                    ? "shrink-0 snap-start rounded-full bg-black px-4 py-2 text-[13px] font-bold text-white transition"
                    : "shrink-0 snap-start rounded-full px-4 py-2 text-[13px] font-semibold text-gray-500 transition hover:bg-gray-100 hover:text-black"
                }
              >
                {x.corto}
              </button>
            ))}
          </div>
        </div>

        {/* Nota al pie */}
        <p className="pb-3 text-[11px] leading-snug text-gray-400">
          Imágenes y fichas ilustrativas. Consultá modelos y precios reales en el catálogo o por WhatsApp.
          {totalProductos > 0 && <> · +{new Intl.NumberFormat("es-AR").format(totalProductos)} productos en catálogo.</>}
        </p>
      </div>
    </section>
  );
}
