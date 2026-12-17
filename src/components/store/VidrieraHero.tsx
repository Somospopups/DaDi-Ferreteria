"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, MessageCircle } from "lucide-react";
import AddToCartButton from "./AddToCartButton";
import { fmtARS } from "@/lib/format";

/**
 * Vidriera v37 — hero estilo FORM:
 * tarjeta amarilla muy traslúcida sobre blanco, tipografía negra gigante,
 * el producto recortado (PNG/WebP con alfa) flotando a la derecha y la
 * ficha técnica + las pestañas dentro de la misma tarjeta. Carrusel con las herramientas (tabs, flechas,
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

  // ——— Slide automático (siempre encendido) ———
  // Se pausa cuando el mouse está sobre la tarjeta, cuando la pestaña del
  // navegador no está visible, cuando la vidriera sale de pantalla y si el
  // usuario pidió "reducir movimiento".
  const AUTO_MS = 6000;
  const [pausa, setPausa] = useState(false);
  const [auto, setAuto] = useState(true);
  const [prog, setProg] = useState(0); // 0..1 para la barrita de la pestaña activa
  const boxRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  // ¿la tarjeta está en pantalla?
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => setVisible(es[0]?.isIntersecting ?? true), {
      threshold: 0.25,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // respeta prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setAuto(!mq.matches);
    const on = () => setAuto(!mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // el reloj: avanza solo cuando corresponde
  useEffect(() => {
    if (!auto || pausa || !visible) return;
    if (typeof document !== "undefined" && document.hidden) return;
    const t0 = Date.now();
    const tick = window.setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / AUTO_MS);
      setProg(k);
      if (k >= 1) next();
    }, 100);
    return () => window.clearInterval(tick);
  }, [auto, pausa, visible, i, next]);

  // al cambiar de slide, la barrita vuelve a cero
  useEffect(() => setProg(0), [i]);

  // pausa al pasar el mouse por la tarjeta
  const pausar = () => setPausa(true);
  const reanudar = () => setPausa(false);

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
      className="relative w-full overflow-hidden bg-white py-2 text-black sm:py-3"
    >
      {/* Aviso para lectores de pantalla */}
      <p className="sr-only" aria-live="polite">
        {eyebrow}: {p.titulo} {p.titulo2}
      </p>

      <div className="container-x">
        {/* ——— Tarjeta translúcida estilo FORM ——— */}
        <div
          ref={boxRef}
          data-testid="vidriera-card"
          data-pausa={pausa ? "1" : "0"}
          onMouseEnter={pausar}
          onMouseLeave={reanudar}
          onFocus={pausar}
          onBlur={reanudar}
          className="vid-card relative overflow-hidden rounded-[20px] px-4 pb-0 pt-4 sm:rounded-[28px] sm:px-6 sm:pt-5 lg:px-9"
          style={{ backgroundColor: "rgba(253, 214, 19, 0.14)" }}
        >
          <div className="relative">
            <div className="grid items-center gap-x-6 gap-y-5 lg:grid-cols-[1fr_1.02fr]">
              {/* ——— Bloque A: eyebrow + titular gigante ——— */}
              <div key={`a-${i}`} className="vid-txt order-1 self-end lg:self-center" style={dirStyle}>
                <p className="flex items-center gap-2 text-[11px] font-semibold tracking-wide text-[rgba(19,19,19,0.55)] sm:text-[13px]">
                  <span aria-hidden className="inline-block h-2 w-2 rounded-full bg-yellow ring-2 ring-[rgba(253,214,19,0.35)]" />
                  {eyebrow}
                </p>
                <h1 className="vid-h1 mt-2 text-[clamp(2.05rem,7.2vw,3.3rem)] font-black leading-[0.92] tracking-[-0.05em] text-black lg:mt-3 ">
                  <span className="block">{p.titulo}</span>
                  <span className="block">{p.titulo2}</span>
                </h1>
              </div>

              {/* ——— Bloque B: producto fotorrealista, recortado sin fondo ——— */}
              <div
                key={`b-${i}`}
                className="vid-img order-2 select-none lg:col-start-2 lg:row-span-2 lg:row-start-1"
                style={dirStyle}
                onPointerDown={onDown}
                onPointerUp={onUp}
                role="group"
                aria-label="Producto (deslizá para cambiar)"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.img}
                  alt={p.alt}
                  draggable={false}
                  className="vid-prod mx-auto block h-auto w-auto max-w-full touch-pan-y object-contain"
                  decoding="async"
                />
              </div>

              {/* ——— Bloque C: descripción + precio + botones ——— */}
              <div key={`c-${i}`} className="vid-txt order-3 self-start lg:col-start-1" style={dirStyle}>
                <p className="vid-desc max-w-md text-[13.5px] leading-snug text-[rgba(19,19,19,0.6)] sm:text-[15px]">{p.desc}</p>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 sm:mt-4 sm:gap-x-5">
                  {cat ? (
                    <div className="leading-none">
                      <p className="text-[24px] font-extrabold tracking-tight text-black sm:text-[32px]">{fmtARS(cat.price)}</p>
                      <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-[rgba(19,19,19,0.45)]">por {cat.unit}</p>
                    </div>
                  ) : (
                    <p className="text-[15px] font-bold text-[rgba(19,19,19,0.5)]">Precio a consultar</p>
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
                      className="px-5 py-3 text-[14px] font-extrabold sm:text-[15px]"
                    />
                  ) : (
                    <a
                      href={waLink(p.wa)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-yellow px-5 py-3 text-[14px] font-extrabold text-ink transition hover:bg-yellow-dark sm:text-[15px]"
                    >
                      <MessageCircle className="h-4 w-4" /> Consultar por WhatsApp
                    </a>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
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

            {/* ——— Ficha técnica (3 números grandes) + contador y flechas ——— */}
            <div className="vid-ficha mt-3 flex flex-col gap-y-3 border-t border-[rgba(19,19,19,0.1)] pt-3 sm:mt-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-x-6 sm:pt-4">
              <dl key={`s-${i}`} className="vid-txt grid flex-1 grid-cols-[repeat(3,minmax(0,1fr))] gap-x-3 sm:max-w-2xl sm:gap-x-10" style={dirStyle}>
                {p.specs.map((s) => (
                  <div key={s.l}>
                    <dd className="text-[17px] font-extrabold leading-none tracking-tight text-black sm:text-[clamp(20px,3vh,30px)]">{s.v}</dd>
                    <dt className="mt-1.5 text-[10px] font-medium uppercase tracking-wide text-[rgba(19,19,19,0.45)] sm:text-[11px]">{s.l}</dt>
                  </div>
                ))}
              </dl>

              <div className="flex items-center gap-2 self-end">
                <span className="mr-1 text-xs font-semibold tabular-nums text-[rgba(19,19,19,0.45)]">
                  {String(i + 1).padStart(2, "0")} / {String(N).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  onClick={prev}
                  aria-label="Herramienta anterior"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[rgba(19,19,19,0.18)] bg-white/40 text-black transition hover:border-black hover:bg-black hover:text-white"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={next}
                  aria-label="Herramienta siguiente"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[rgba(19,19,19,0.18)] bg-white/40 text-black transition hover:border-black hover:bg-black hover:text-white"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* ——— Selector de herramientas (tabs centradas, con subrayado) ——— */}
            <div className="mt-3 border-t border-[rgba(19,19,19,0.08)] sm:mt-4">
              <div className="flex overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <div role="tablist" aria-label="Elegí una herramienta" className="mx-auto flex flex-wrap justify-center gap-x-0.5 sm:min-w-max sm:flex-nowrap sm:gap-x-2">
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
                          ? "vid-tab-on relative border-b-2 border-black px-2.5 py-2.5 text-[12px] font-bold text-black transition sm:shrink-0 sm:px-4 sm:py-3 sm:text-sm"
                          : "border-b-2 border-transparent px-2.5 py-2.5 text-[12px] font-semibold text-[rgba(19,19,19,0.5)] transition hover:text-black sm:shrink-0 sm:px-4 sm:py-3 sm:text-sm"
                      }
                    >
                      {x.corto}
                      {k === i && (
                        <span
                          aria-hidden
                          className="vid-progress absolute inset-x-0 bottom-0 h-[3px] origin-left rounded-full bg-yellow"
                          style={{ transform: `scaleX(${prog})` }}
                        />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Nota al pie */}
        <p className="pb-1 pt-3 text-[11px] leading-snug text-[rgba(19,19,19,0.4)]">
          Imágenes y fichas ilustrativas. Consultá modelos y precios reales en el catálogo o por WhatsApp.
          {totalProductos > 0 && <> · +{new Intl.NumberFormat("es-AR").format(totalProductos)} productos en catálogo.</>}
        </p>
      </div>
    </section>
  );
}
