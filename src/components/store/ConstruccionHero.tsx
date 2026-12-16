"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, MapPin, ShieldCheck, Truck, Package } from "lucide-react";

/**
 * Hero "construcción" (v35): a todo el ancho.
 * Al hacer scroll, la casa se va construyendo etapa por etapa:
 * Terreno → Cimientos → Paredes → Techo → Hogar.
 * La secuencia es dirigida por scroll (scrub), estilo "scrollytelling".
 */

type Etapa = {
  img: string;
  sm: string;
  label: string;
  frase: string;
  alt: string;
};

const ETAPAS: Etapa[] = [
  {
    img: "/img/hero/construccion-1-terreno.jpg",
    sm: "/img/hero/construccion-1-terreno-sm.jpg",
    label: "Terreno",
    frase: "Elegís el lugar y te ayudamos a planificar: listas, medidas y presupuesto.",
    alt: "Terreno con el trazado de la futura casa marcado con estacas",
  },
  {
    img: "/img/hero/construccion-2-cimientos.jpg",
    sm: "/img/hero/construccion-2-cimientos-sm.jpg",
    label: "Cimientos",
    frase: "Hormigón, hierro y áridos para que tu obra arranque firme.",
    alt: "Platea de cimientos de hormigón con armadura de hierro",
  },
  {
    img: "/img/hero/construccion-3-paredes.jpg",
    sm: "/img/hero/construccion-3-paredes-sm.jpg",
    label: "Paredes",
    frase: "Ladrillos, morteros y perfiles para levantar lo que imaginaste.",
    alt: "Paredes de ladrillo a medio levantar con aberturas para puertas y ventanas",
  },
  {
    img: "/img/hero/construccion-4-techo.jpg",
    sm: "/img/hero/construccion-4-techo-sm.jpg",
    label: "Techo",
    frase: "Chapas, aislantes y fijaciones para dejarla cubierta.",
    alt: "Casa de ladrillo con el techo de chapa ya colocado",
  },
  {
    img: "/img/hero/construccion-5-hogar.jpg",
    sm: "/img/hero/construccion-5-hogar-sm.jpg",
    label: "Hogar",
    frase: "Terminaciones, pinturas y el orgullo de verlo terminado.",
    alt: "Casa terminada con paredes revocadas, jardín y luz cálida en las ventanas",
  },
];

export default function ConstruccionHero({
  sub,
  totalProductos,
  presupuestos,
  entrega,
}: {
  sub: string;
  totalProductos: number;
  presupuestos: boolean;
  entrega: string | null;
}) {
  const N = ETAPAS.length;
  const wrapRef = useRef<HTMLDivElement>(null);
  const capasRef = useRef<Array<HTMLDivElement | null>>([]);
  const etapaRef = useRef(0);
  const [etapa, setEtapa] = useState(0);
  const [estatico, setEstatico] = useState(false);

  // El header de la tienda es sticky y cambia de alto según el ancho:
  // medimos su alto real y se lo pasamos al hero por variable CSS (--hero-top).
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const medir = () => {
      const hh = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
      wrap.style.setProperty("--hero-top", `${Math.round(hh)}px`);
    };
    medir();
    const hdr = document.querySelector("header");
    const ro = hdr ? new ResizeObserver(medir) : null;
    if (ro && hdr) ro.observe(hdr);
    window.addEventListener("resize", medir);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, []);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      // sin animación: se muestra directamente la casa terminada
      setEstatico(true);
      setEtapa(N - 1);
      for (let i = 0; i < N; i++) {
        const el = capasRef.current[i];
        if (el) el.style.opacity = i === N - 1 ? "1" : "0";
      }
      return;
    }

    let raf = 0;

    const aplicar = () => {
      raf = 0;
      const wrap = wrapRef.current;
      if (!wrap) return;
      const sticky = wrap.querySelector<HTMLElement>(".hero-sticky");
      const recorrido = wrap.offsetHeight - (sticky?.offsetHeight ?? 0);
      const y = -wrap.getBoundingClientRect().top;
      const p = Math.max(0, Math.min(1, recorrido > 0 ? y / recorrido : 0));
      const stage = p * (N - 1);

      for (let i = 0; i < N; i++) {
        const el = capasRef.current[i];
        if (!el) continue;
        const d = Math.abs(stage - i);
        el.style.opacity = Math.max(0, 1 - d).toFixed(3);
        // leve zoom de "cámara": la capa activa queda a 1.02 y las que se van se agrandan
        el.style.transform = `scale(${(1.02 + 0.05 * Math.min(d, 1)).toFixed(4)})`;
      }

      const idx = Math.round(stage);
      if (idx !== etapaRef.current) {
        etapaRef.current = idx;
        setEtapa(idx);
      }
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(aplicar);
    };

    aplicar();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [N]);

  /** Lleva el scroll justo a la etapa pedida (botones Terreno/Cimientos/…). */
  function irA(i: number) {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const sticky = wrap.querySelector<HTMLElement>(".hero-sticky");
    const recorrido = wrap.offsetHeight - (sticky?.offsetHeight ?? 0);
    const top = wrap.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (i / (N - 1)) * recorrido, behavior: "smooth" });
  }

  return (
    <div
      ref={wrapRef}
      data-testid="construccion-hero"
      data-etapa={ETAPAS[estatico ? N - 1 : etapa].label.toLowerCase()}
      data-static={estatico ? "1" : undefined}
      className="construccion-hero relative w-full"
      // pista de scroll: la sección queda pegada mientras se recorre esta altura
      style={estatico ? undefined : { height: `${N * 78}vh` }}
    >
      <section className="hero-sticky sticky w-full overflow-hidden bg-navy">
        {ETAPAS.map((e, i) => (
          <div
            key={e.img}
            ref={(el) => {
              capasRef.current[i] = el;
            }}
            data-capa={i}
            className="hero-capa absolute inset-0 will-change-[opacity,transform]"
            style={{ opacity: i === 0 ? 1 : 0, transform: "scale(1.02)" }}
          >
            <picture>
              <source media="(max-width: 767px)" srcSet={e.sm} />
              <img
                src={e.img}
                alt={e.alt}
                className="h-full w-full object-cover"
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : "auto"}
                decoding="async"
              />
            </picture>
          </div>
        ))}

        {/* Degradados para que el texto se lea siempre */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy via-navy/55 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-navy/50 to-transparent" />

        <div className="relative z-10 h-full">
          <div className="container-x flex h-full w-full flex-col justify-end pb-6 md:pb-10">
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-yellow backdrop-blur-sm md:text-xs">
              <MapPin className="h-3.5 w-3.5" /> DA-DI Ferretería · Mattaldi, Córdoba
            </span>

            <h1 className="mt-3 max-w-3xl text-[34px] font-black leading-[1.02] tracking-tight text-white sm:text-5xl lg:text-6xl">
              Te acompañamos a{" "}
              <span className="bg-gradient-to-r from-yellow via-yellow to-brand bg-clip-text text-transparent">
                construir tus sueños.
              </span>
            </h1>

            <p className="mt-3 max-w-xl text-sm text-gray-200 sm:text-base md:text-lg">{sub}</p>

            {/* Etapa actual de la construcción */}
            <p className="mt-4 flex items-center gap-2.5 text-sm font-semibold text-white/90">
              <span className="rounded-md bg-yellow px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-ink">
                {ETAPAS[estatico ? N - 1 : etapa].label}
              </span>
              <span className="hidden sm:inline">{ETAPAS[estatico ? N - 1 : etapa].frase}</span>
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link
                href="/productos"
                className="btn bg-yellow px-6 py-3 text-base font-extrabold text-ink hover:bg-yellow-dark"
              >
                Ver productos <ArrowRight className="h-4 w-4" />
              </Link>
              {presupuestos && (
                <Link
                  href="/presupuestos"
                  className="btn border border-white/25 bg-white/10 px-6 py-3 text-base font-semibold text-white hover:bg-white/20"
                >
                  <Calculator className="h-4 w-4" /> Pedí tu presupuesto
                </Link>
              )}
              <span className="ml-auto hidden flex-wrap items-center gap-x-5 gap-y-1 text-xs text-gray-300 lg:flex">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-brand" /> Compra protegida
                </span>
                {entrega && (
                  <span className="flex items-center gap-1.5">
                    <Truck className="h-4 w-4 text-brand" /> {entrega}
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <Package className="h-4 w-4 text-brand" /> +{totalProductos} productos
                </span>
              </span>
            </div>

            {/* Pasos (escritorio): clic = ir a esa etapa */}
            <ol className="mt-5 hidden items-center gap-1.5 md:flex">
              {ETAPAS.map((e, i) => (
                <li key={e.label} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => irA(i)}
                    aria-current={i === etapa ? "step" : undefined}
                    className={
                      i === etapa
                        ? "rounded-full bg-yellow px-3 py-1 text-xs font-black text-ink transition"
                        : "rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/80 transition hover:bg-white/20"
                    }
                  >
                    {e.label}
                  </button>
                  {i < N - 1 && <span aria-hidden className="h-px w-4 bg-white/30 xl:w-6" />}
                </li>
              ))}
              <span className="ml-3 hidden text-xs text-white/60 xl:inline">
                Deslizá para verla crecer ↓
              </span>
            </ol>

            {/* Barra de etapas (celular) */}
            <div className="mt-4 flex gap-1.5 md:hidden">
              {ETAPAS.map((e, i) => (
                <span
                  key={e.label}
                  className={
                    i <= (estatico ? N - 1 : etapa)
                      ? "h-1.5 flex-1 rounded-full bg-yellow transition"
                      : "h-1.5 flex-1 rounded-full bg-white/25 transition"
                  }
                />
              ))}
            </div>
          </div>
        </div>

        <div className="banda-dadi absolute inset-x-0 bottom-0 z-10 h-1.5 w-full" />
      </section>
    </div>
  );
}
