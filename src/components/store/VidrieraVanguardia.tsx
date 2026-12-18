"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { fmtARS, fmtNumber } from "@/lib/format";
import AddToCartButton from "./AddToCartButton";
import { fotoProducto } from "./vidriera-data";

/**
 * VIDRIERA — v2 (sistema de señalética, grilla Aicher).
 *
 * Solo pantalla: no toca base de datos, API, admin, carrito ni checkout.
 * El "sumar" usa el AddToCartButton existente, que ya habla con @/lib/cart.
 *
 * Dirección de arte:
 *  - papel, tinta y un único amarillo de señal; verde solo para stock.
 *  - tipografía real embebida (Archivo variable + IBM Plex Mono).
 *  - pictogramas dibujados en grilla de 48 con trazos a 0°/45°/90°.
 *  - profundidad por sombra dura de serigrafía, no por degradados.
 *  - movimiento atado al scroll: barra de progreso, índice corrido, póster
 *    con parallax, revelados por IntersectionObserver.
 *
 * Todos los datos son los reales de la tienda: productos, rubros, máquinas
 * y los textos que ya estaban aprobados. No se inventan precios, cuotas ni
 * stock: si un dato no existe, el bloque simplemente no se muestra.
 */

const WA = "https://wa.me/5493583404907?text=";
const wa = (t: string) => WA + encodeURIComponent(t);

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
};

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

/* --------------------------- pictogramas (48) --------------------------- */

const PIC: Record<string, string[]> = {
  construccion: ["M8 14h32M8 26h32M8 38h32M8 14v24M40 14v24M22 14v12M14 26v12M34 26v12"],
  pintura: ["M11 14h24l-2 26H13z", "M8 14h30", "M27 14l8-8 4 4-8 8"],
  herramienta: ["M13 12h16v7H13z", "M19 19h5v17h-5z", "M29 15h8v4"],
  electricidad: ["M27 8L16 27h8l-3 13 11-19h-8z"],
  plomeria: ["M14 10v16h16M9 10h10M25 26v10M21 36h8"],
  sanitarios: ["M8 22h32v6H8zM11 28v7M37 28v7M11 22v-8h9"],
  aberturas: ["M10 11h28v26H10z", "M24 11v26M10 24h28"],
  madera: ["M9 15h30v8H9zM9 25h30v8H9z", "M33 15h6M33 25h6M15 19h8M15 29h8"],
  chapa: ["M7 28l6-10 6 10 6-10 6 10 6-10"],
  tornillos: ["M24 12v26M17 12h14M19 18h10M19 24h10M19 30h10M21 38h6"],
  campo: ["M24 14v24", "M16 6v8M24 6v8M32 6v8", "M16 14h16"],
  seguridad: ["M17 22v-5l3-4h8l3 4v5", "M13 22h22v16H13z", "M24 28v4"],
  caja: ["M10 14h28v24H10z", "M10 22h28", "M24 14v8"],
  gota: ["M24 8l10 16a10 10 0 1 1-20 0z"],
  fuego: ["M24 8c6 8 10 11 10 17a10 10 0 0 1-20 0c0-4 2-7 4-10 1 3 3 4 4 4 0-4 0-7 2-11z"],
};

function rubroKey(name: string, slug: string): string {
  const s = `${name} ${slug}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (/segur|protec|guante|casco/.test(s)) return "seguridad";
  if (/jardin|campo|moto|desmalez|riego/.test(s)) return "campo";
  if (/tornill|fijacion|clavo|tarugo/.test(s)) return "tornillos";
  if (/hierro|chapa|metal|acero|alambr/.test(s)) return "chapa";
  if (/mader|tabla|machimbre/.test(s)) return "madera";
  if (/abertur|puerta|ventana|cerradur/.test(s)) return "aberturas";
  if (/sanitar|bano|griferi|inodoro|termo/.test(s)) return "sanitarios";
  if (/plomer|agua|cano|caño|tanque|desague/.test(s)) return "plomeria";
  if (/electric|ilumin|cable/.test(s)) return "electricidad";
  if (/herramient|maquina|maquinaria/.test(s)) return "herramienta";
  if (/pintur|latex|esmalte|barniz|rodillo/.test(s)) return "pintura";
  if (/construc|cemento|cal|yeso|ladrill|arena|hierro/.test(s)) return "construccion";
  return "caja";
}

function Pic({ k, className = "" }: { k: string; className?: string }) {
  const paths = PIC[k] ?? PIC.caja;
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={`pic ${className}`}>
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/* ------------------------------- cálculos ------------------------------- */

const CALCULOS = [
  { k: "construccion", t: "pared portante steel framing", d: "perfiles, placas, aislante y tornillería por m².", href: "/productos?cat=construccion-en-seco" },
  { k: "aberturas", t: "tabique interior con placa de yeso", d: "montantes, soleras, placas y masilla por m².", href: "/productos?cat=construccion-en-seco" },
  { k: "pintura", t: "pintado de superficies con látex", d: "litros de pintura, rodillos y cinta por m².", href: "/productos?cat=pinturas-latex" },
  { k: "chapa", t: "impermeabilización de cubiertas", d: "membrana, imprimación y refuerzos por m².", href: "/productos?cat=membranas-e-impermeabilizantes" },
];

const ATAJOS = [
  { l: "pintar un cuarto", q: "pintura", e: "pintura" },
  { l: "hacer una vereda", q: "cemento", e: "construcción" },
  { l: "levantar un tabique", q: "ladrillo", e: "construcción" },
  { l: "colgar una repisa", q: "tornillo", e: "tornillos" },
];

const CONFIANZA = [
  { k: "tag", b: "precio final", s: "con impuestos incluidos" },
  { k: "estante", b: "stock del local", s: "no del depósito" },
  { k: "tilde", b: "retiro en el día", s: "lun a vie · 8 a 19" },
  { k: "camion", b: "envíos a la zona", s: "coordinados por whatsapp" },
];

const ICONO_CONF: Record<string, string[]> = {
  tag: ["M3.5 12.5L12 4h7.5v7.5L11 20z"],
  estante: ["M3 20h18", "M5 20v-7h5v7", "M12 20v-7h5v7", "M8 16h2M15 16h2"],
  tilde: ["M4 12l6 6L20 6"],
  camion: ["M2 7h11v10H2zM13 10h4.5L22 14v3h-9z"],
};

/* --------------------------------- CSS --------------------------------- */

const CSS = `
@font-face{
  font-family:'Archivo DD'; font-style:normal; font-weight:300 900; font-stretch:62% 125%;
  font-display:swap; src:url('/fonts/archivo-var.woff2') format('woff2');
}
@font-face{
  font-family:'Plex Mono DD'; font-style:normal; font-weight:400; font-display:swap;
  src:url('/fonts/plex-mono-400.woff2') format('woff2');
}
@font-face{
  font-family:'Plex Mono DD'; font-style:normal; font-weight:500; font-display:swap;
  src:url('/fonts/plex-mono-500.woff2') format('woff2');
}

.v2{
  --papel:#F1EEE7; --papel2:#FAF8F3; --tinta:#111110; --amarillo:#FFD100;
  --verde:#2E7D46; --rojo:#C8321E; --linea:#CFC9BC; --gris:#6B665C;
  --sans:'Archivo DD',system-ui,sans-serif; --mono:'Plex Mono DD',ui-monospace,Menlo,monospace;
  --sombra:10px 10px 0 var(--tinta);
  background:var(--papel); color:var(--tinta); font-family:var(--sans);
  font-variant-numeric:tabular-nums; -webkit-font-smoothing:antialiased;
  overflow-x:clip; position:relative;
}
.v2 *{box-sizing:border-box}
.v2 a{text-decoration:none;color:inherit}
.v2 img{display:block;max-width:100%}
.v2 button{font:inherit;cursor:pointer;border:0;background:none;color:inherit}
.v2 h1,.v2 h2,.v2 h3,.v2 p,.v2 ul,.v2 li{margin:0;padding:0}
.v2 ul{list-style:none}
.v2 .marco{max-width:1180px;margin:0 auto;padding:0 24px}
.v2 svg.pic{stroke:currentColor;fill:none;stroke-width:3;stroke-linecap:square;stroke-linejoin:miter}

/* textura de papel */
.v2::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:5;opacity:.05;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E");
  mix-blend-mode:multiply}

/* progreso */
.v2 .progreso{position:fixed;left:0;top:0;height:2px;background:var(--amarillo);width:0;z-index:80;
  pointer-events:none;transition:width .1s linear}

/* hero */
.v2 .hero{padding:40px 0 0}
.v2 .hero .fila{display:grid;gap:30px}
@media(min-width:920px){ .v2 .hero .fila{grid-template-columns:1.16fr .84fr;align-items:start} }
.v2 h1{font-size:clamp(2.6rem,8vw,6.8rem);line-height:.86;letter-spacing:-.055em;font-weight:800;
  font-stretch:96%;text-transform:lowercase;isolation:isolate}
.v2 h1 em{font-style:normal;padding:0 .08em;position:relative;z-index:-1;background:var(--amarillo);
  clip-path:inset(0 100% 0 0);animation:v2marca 1.1s .55s cubic-bezier(.22,.9,.28,1) forwards}
@keyframes v2marca{to{clip-path:inset(0 0 0 0)}}
.v2 .baja{margin-top:20px;max-width:44ch;font-size:15px;line-height:1.55;color:#4A463F;font-weight:400}
.v2 .baja b{font-weight:700;color:var(--tinta)}

.v2 .atajos{margin-top:26px;border-top:2px solid var(--tinta)}
.v2 .atajo{display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--linea);padding:12px 4px;
  font-size:14px;font-weight:600;letter-spacing:-.012em;text-transform:lowercase;transition:background .2s;cursor:pointer}
.v2 .atajo svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:2.5;
  transition:transform .3s cubic-bezier(.22,.9,.28,1);flex:0 0 auto}
.v2 .atajo span{flex:1}
.v2 .atajo em{font-family:var(--mono);font-style:normal;font-size:10px;letter-spacing:.08em;color:var(--gris)}
.v2 .atajo:hover{background:var(--amarillo)}
.v2 .atajo:hover svg{transform:translateX(9px)}

/* señal */
.v2 .senal-col{min-width:0}
.v2 .senal{position:relative;border:2px solid var(--tinta);background:var(--papel2);box-shadow:var(--sombra);
  transition:box-shadow .35s cubic-bezier(.22,.9,.28,1),transform .35s cubic-bezier(.22,.9,.28,1)}
.v2 .senal:hover{box-shadow:16px 16px 0 var(--tinta);transform:translate(-2px,-2px)}
.v2 .senal-cab{display:flex;align-items:center;justify-content:space-between;gap:10px;
  border-bottom:2px solid var(--tinta);padding:9px 12px;font-family:var(--mono);font-size:10px;
  letter-spacing:.12em;text-transform:lowercase}
.v2 .senal-cab b{background:var(--tinta);color:var(--papel);padding:3px 7px;font-weight:500;white-space:nowrap}
.v2 .senal-cab span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.v2 .senal-foto{position:relative;padding:18px 16px 0;aspect-ratio:1/.94;display:flex;align-items:flex-end;
  justify-content:center}
.v2 .senal-foto img{width:92%;max-width:100%;margin:0 auto;filter:drop-shadow(0 20px 24px rgba(17,17,16,.22));
  animation:v2flota 7s 1.2s ease-in-out infinite}
@keyframes v2flota{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
.v2 .senal-cinta{position:absolute;left:-2px;right:-2px;bottom:0;background:var(--tinta);color:var(--amarillo);
  font-family:var(--mono);font-size:9.5px;letter-spacing:.14em;text-transform:uppercase;padding:6px 12px;
  display:flex;justify-content:space-between;gap:10px}
.v2 .senal-pie{border-top:2px solid var(--tinta);padding:13px 12px;display:flex;align-items:flex-end;
  justify-content:space-between;gap:10px}
.v2 .senal-pie .n{font-size:15px;font-weight:700;letter-spacing:-.025em;line-height:1.15;text-transform:lowercase}
.v2 .senal-pie .n span{display:block;font-family:var(--mono);font-size:10px;letter-spacing:.06em;
  color:var(--gris);margin-top:5px}
.v2 .senal-pie .p{font-family:var(--mono);font-size:19px;font-weight:500;white-space:nowrap;letter-spacing:-.02em}
.v2 .senal-pie .p small{display:block;font-size:9px;color:var(--gris);letter-spacing:.06em;text-align:right;margin-top:3px}
.v2 .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px;justify-content:center}
.v2 .chip{border:1px solid var(--linea);font-family:var(--mono);font-size:9.5px;letter-spacing:.06em;
  text-transform:lowercase;padding:6px 9px;transition:background .2s,border-color .2s,color .2s}
.v2 .chip:hover{border-color:var(--tinta)}
.v2 .chip.on{background:var(--tinta);color:var(--papel);border-color:var(--tinta)}
.v2 .senal-cta{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;justify-content:center}

/* botones */
.v2 .pill{position:relative;isolation:isolate;overflow:hidden;display:inline-flex;align-items:center;
  justify-content:center;gap:8px;height:42px;padding:0 15px;border:2px solid var(--tinta);
  font-family:var(--mono);font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;
  background:transparent;transition:color .25s,border-color .25s}
.v2 .pill::before{content:"";position:absolute;inset:0;background:var(--tinta);transform:translateY(101%);
  transition:transform .3s cubic-bezier(.22,.9,.28,1);z-index:-1}
.v2 .pill:hover::before{transform:none}
.v2 .pill:hover{color:var(--amarillo)}
.v2 .pill.solido{background:var(--tinta);color:var(--papel)}
.v2 .pill.solido::before{background:var(--amarillo)}
.v2 .pill.solido:hover{color:var(--tinta);border-color:var(--amarillo)}

/* confianza */
.v2 .confianza{border-top:2px solid var(--tinta);border-bottom:2px solid var(--tinta);margin-top:40px;
  background:var(--papel2)}
.v2 .confianza .in{max-width:1180px;margin:0 auto;display:grid;grid-template-columns:repeat(2,1fr)}
@media(min-width:820px){ .v2 .confianza .in{grid-template-columns:repeat(4,1fr)} }
.v2 .conf{border-right:1px solid var(--linea);padding:14px 18px;display:flex;align-items:center;gap:11px}
.v2 .conf:last-child{border-right:0}
.v2 .conf svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:2.6;flex:0 0 auto}
.v2 .conf b{display:block;font-size:12.5px;font-weight:700;text-transform:lowercase;letter-spacing:-.01em}
.v2 .conf span{display:block;font-family:var(--mono);font-size:9.5px;color:var(--gris);letter-spacing:.04em;
  text-transform:lowercase}

/* índice corrido */
.v2 .indice{background:var(--amarillo);border-bottom:2px solid var(--tinta);overflow:hidden}
.v2 .indice .tira{display:flex;width:max-content;will-change:transform}
.v2 .indice a{display:flex;align-items:baseline;gap:7px;padding:9px 15px;
  border-right:1px solid rgba(17,17,16,.25);font-size:11.5px;font-weight:600;text-transform:lowercase;
  white-space:nowrap}
.v2 .indice a i{font-family:var(--mono);font-style:normal;font-size:9.5px;opacity:.5}
.v2 .indice a:hover{background:var(--tinta);color:var(--amarillo)}

/* secciones */
.v2 .sec{padding-top:46px}
.v2 .sec-cab{position:relative;display:flex;align-items:baseline;justify-content:space-between;gap:16px;
  padding-bottom:8px}
.v2 .sec-cab::after{content:"";position:absolute;left:0;bottom:0;height:2px;width:100%;background:var(--tinta);
  transform:scaleX(0);transform-origin:left;transition:transform .8s cubic-bezier(.22,.9,.28,1)}
.v2 .sec-cab.on::after{transform:scaleX(1)}
.v2 .sec-cab h2{font-size:clamp(1.2rem,2.8vw,1.85rem);font-weight:800;font-stretch:94%;line-height:1;
  letter-spacing:-.035em;text-transform:lowercase}
.v2 .sec-cab span{font-family:var(--mono);font-size:10px;letter-spacing:.08em;color:var(--gris);
  text-align:right;text-transform:lowercase}

/* rubros */
.v2 .signos{display:grid;grid-template-columns:repeat(2,1fr);border-left:1px solid var(--linea)}
@media(min-width:640px){ .v2 .signos{grid-template-columns:repeat(4,1fr)} }
@media(min-width:1000px){ .v2 .signos{grid-template-columns:repeat(6,1fr)} }
.v2 .signo{border-right:1px solid var(--linea);border-bottom:1px solid var(--linea);padding:16px 12px 14px;
  display:flex;flex-direction:column;gap:9px;position:relative;isolation:isolate;overflow:hidden}
.v2 .signo::before{content:"";position:absolute;inset:0;background:var(--amarillo);transform:scaleX(0);
  transform-origin:left;transition:transform .34s cubic-bezier(.22,.9,.28,1);z-index:-1}
.v2 .signo:hover::before{transform:scaleX(1)}
.v2 .signo svg.pic{width:38px;height:38px}
.v2 .signo svg.pic *{stroke-dasharray:150;stroke-dashoffset:0}
.v2 .signo:hover svg.pic *{animation:v2dibuja .7s cubic-bezier(.5,0,.2,1) forwards}
@keyframes v2dibuja{from{stroke-dashoffset:150}to{stroke-dashoffset:0}}
.v2 .signo .nom{font-size:12.5px;font-weight:700;line-height:1.2;text-transform:lowercase;
  transition:transform .3s}
.v2 .signo:hover .nom{transform:translateX(3px)}
.v2 .signo .num{position:absolute;right:10px;top:9px;font-family:var(--mono);font-size:9.5px;color:#8A8478}
.v2 .signo .cant{font-family:var(--mono);font-size:9.5px;color:var(--gris)}

/* póster */
.v2 .poster{position:relative;margin-top:46px;border-top:2px solid var(--tinta);
  border-bottom:2px solid var(--tinta);overflow:hidden;background:#0d0d0c;color:var(--papel)}
.v2 .poster .foto{position:absolute;inset:-14% 0;will-change:transform}
.v2 .poster .foto img{width:100%;height:100%;object-fit:cover;
  filter:grayscale(1) contrast(1.15) brightness(.62)}
.v2 .poster .velo{position:absolute;inset:0;
  background:linear-gradient(90deg,rgba(17,17,16,.92) 12%,rgba(17,17,16,.35) 62%,rgba(255,209,0,.22))}
.v2 .poster .in{position:relative;max-width:1180px;margin:0 auto;padding:34px 24px 30px;
  display:grid;gap:18px}
@media(min-width:860px){ .v2 .poster .in{grid-template-columns:1.15fr .85fr;align-items:end} }
.v2 .poster h2{font-size:clamp(1.8rem,5.6vw,3.9rem);line-height:.9;letter-spacing:-.05em;font-weight:800;
  font-stretch:90%;text-transform:lowercase}
.v2 .poster h2 em{font-style:normal;color:var(--amarillo)}
.v2 .poster p{margin-top:10px;max-width:36ch;font-size:13px;line-height:1.55;color:rgba(243,239,230,.72)}
.v2 .poster .datos{display:flex;flex-wrap:wrap;gap:20px 28px;justify-content:flex-start}
@media(min-width:860px){ .v2 .poster .datos{justify-content:flex-end} }
.v2 .poster .dato b{display:block;font-family:var(--mono);font-size:22px;color:var(--amarillo);line-height:1;
  font-weight:500}
.v2 .poster .dato span{display:block;margin-top:5px;font-family:var(--mono);font-size:9px;letter-spacing:.14em;
  text-transform:uppercase;color:rgba(243,239,230,.5)}

/* tablero */
.v2 .filtros{display:flex;flex-wrap:wrap;gap:8px;padding:12px 0;border-bottom:1px solid var(--linea);
  align-items:center}
.v2 .filtros input{flex:1;min-width:180px;border:1px solid var(--linea);background:transparent;
  font-family:var(--mono);font-size:11px;letter-spacing:.05em;padding:8px 11px;outline:0;
  text-transform:lowercase;transition:border-color .2s}
.v2 .filtros input:focus{border-color:var(--tinta)}
.v2 .filtros input::placeholder{color:#8A8478}
.v2 .cuenta{margin-left:auto;font-family:var(--mono);font-size:10px;letter-spacing:.06em;color:var(--gris);
  text-transform:lowercase;white-space:nowrap}

.v2 .tablero{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border-left:1px solid var(--linea)}
@media(min-width:720px){ .v2 .tablero{grid-template-columns:repeat(3,minmax(0,1fr))} }
@media(min-width:1040px){ .v2 .tablero{grid-template-columns:repeat(4,minmax(0,1fr))} }
.v2 .prod{border-right:1px solid var(--linea);border-bottom:1px solid var(--linea);padding:12px;
  display:flex;flex-direction:column;gap:9px;position:relative;background:var(--papel);
  transition:background .2s}
.v2 .prod:hover{background:var(--papel2)}
.v2 .prod .top{display:flex;align-items:flex-start;justify-content:space-between;gap:6px}
.v2 .prod .idx{font-family:var(--mono);font-size:9.5px;color:#8A8478}
.v2 .prod .uni{font-family:var(--mono);font-size:9px;letter-spacing:.06em;color:#8A8478;
  text-transform:lowercase;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.v2 .prod .foto{position:relative;aspect-ratio:1;display:flex;align-items:center;justify-content:center;
  overflow:hidden}
.v2 .prod .foto img.cut{width:88%;height:88%;object-fit:contain;
  filter:drop-shadow(0 16px 18px rgba(17,17,16,.16));
  transition:transform .6s cubic-bezier(.22,.9,.28,1)}
.v2 .prod:hover .foto img.cut{transform:translateY(-3px) scale(1.03)}
.v2 .prod .foto img.encuadre{width:100%;height:100%;object-fit:cover;mix-blend-mode:multiply;
  transition:transform .6s cubic-bezier(.22,.9,.28,1);
  -webkit-mask-image:radial-gradient(ellipse 54% 54% at 50% 50%, #000 42%, transparent 88%);
  mask-image:radial-gradient(ellipse 54% 54% at 50% 50%, #000 42%, transparent 88%)}
.v2 .prod:hover .foto img.encuadre{transform:scale(1.03)}
.v2 .prod .sinfoto{width:100%;height:100%;display:flex;align-items:center;justify-content:center;
  color:#B8B2A6}
.v2 .prod .sinfoto svg{width:34px;height:34px;stroke:currentColor;fill:none;stroke-width:2}
.v2 .prod .n{font-size:12.5px;font-weight:600;line-height:1.28;letter-spacing:-.012em;
  text-transform:lowercase}
.v2 .prod .n:hover{text-decoration:underline}
.v2 .prod .m{font-family:var(--mono);font-size:9.5px;letter-spacing:.05em;color:var(--gris);
  text-transform:lowercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.v2 .prod .pie{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-top:auto;
  border-top:1px solid var(--linea);padding-top:9px}
.v2 .prod .p{font-family:var(--mono);font-size:15px;font-weight:500;letter-spacing:-.02em;line-height:1.1}
.v2 .prod .v2add{width:30px;height:30px;border-radius:0;background:transparent;border:2px solid var(--tinta);
  color:var(--tinta);flex:0 0 auto;display:flex;align-items:center;justify-content:center;
  transition:background .2s,transform .2s,color .2s,box-shadow .2s}
.v2 .prod .v2add:hover{background:var(--amarillo);transform:scale(1.08)}
.v2 .prod .v2add:active{transform:scale(.92)}
.v2 .prod .ver{font-family:var(--mono);font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;
  border-bottom:2px solid var(--tinta);padding-bottom:2px}
.v2 .tile-todo{border-right:1px solid var(--linea);border-bottom:1px solid var(--linea);padding:14px;
  background:var(--amarillo);display:flex;flex-direction:column;justify-content:space-between;gap:12px;
  min-height:150px;transition:filter .2s}
.v2 .tile-todo:hover{filter:brightness(1.04)}
.v2 .tile-todo .k{font-family:var(--mono);font-size:9.5px;letter-spacing:.1em;text-transform:lowercase}
.v2 .tile-todo .t{font-size:clamp(1rem,1.5vw,1.35rem);font-weight:800;letter-spacing:-.03em;
  text-transform:lowercase;line-height:1}
.v2 .tile-todo .f{display:flex;align-items:center;justify-content:space-between;font-family:var(--mono);
  font-size:10px;letter-spacing:.09em;text-transform:uppercase}
.v2 .vacio{padding:26px 4px;font-family:var(--mono);font-size:12px;color:var(--gris);text-transform:lowercase}

/* cálculos */
.v2 .calculo{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;gap:14px;
  border-bottom:1px solid var(--linea);padding:15px 4px;transition:padding-left .3s}
.v2 .calculo::before{content:"";position:absolute;inset:0;background:var(--amarillo);transform:scaleX(0);
  transform-origin:left;transition:transform .32s cubic-bezier(.22,.9,.28,1);z-index:-1}
.v2 .calculo:hover::before{transform:scaleX(1)}
.v2 .calculo:hover{padding-left:10px}
.v2 .calculo svg.pic{width:25px;height:25px;flex:0 0 auto;stroke-width:3.2}
.v2 .calculo .t{flex:1;min-width:0;font-size:14.5px;font-weight:600;letter-spacing:-.012em;
  text-transform:lowercase}
.v2 .calculo .t span{display:block;font-weight:400;font-size:12px;color:var(--gris);margin-top:3px}
.v2 .calculo .flecha{font-family:var(--mono);font-size:13px;
  transition:transform .3s cubic-bezier(.22,.9,.28,1)}
.v2 .calculo:hover .flecha{transform:translateX(8px)}
.v2 .nota-calculo{margin-top:13px;font-family:var(--mono);font-size:10px;color:var(--gris);line-height:1.7;
  text-transform:lowercase}

/* pasos */
.v2 .pasos{display:grid;border-left:1px solid var(--linea)}
@media(min-width:760px){ .v2 .pasos{grid-template-columns:repeat(3,1fr)} }
.v2 .paso{border-right:1px solid var(--linea);border-bottom:1px solid var(--linea);padding:17px 16px;
  display:flex;gap:12px;transition:background .25s}
.v2 .paso:hover{background:var(--papel2)}
.v2 .paso b{font-family:var(--mono);font-size:20px;font-weight:500;line-height:1;background:var(--amarillo);
  padding:3px 6px;height:30px;flex:0 0 auto;outline:2px solid var(--tinta);
  transition:transform .3s cubic-bezier(.22,.9,.28,1)}
.v2 .paso:hover b{transform:rotate(-7deg) scale(1.07)}
.v2 .paso h3{font-size:13.5px;font-weight:700;text-transform:lowercase;letter-spacing:-.015em}
.v2 .paso p{margin-top:5px;font-size:12px;line-height:1.5;color:var(--gris)}

/* local */
.v2 .local{margin-top:46px;border-top:2px solid var(--tinta)}
.v2 .local .grid{display:grid;gap:24px;padding:28px 0}
@media(min-width:900px){ .v2 .local .grid{grid-template-columns:1.1fr .9fr} }
.v2 .local h2{font-size:clamp(2.1rem,7.4vw,5.4rem);line-height:.84;letter-spacing:-.055em;font-weight:800;
  font-stretch:88%;text-transform:lowercase;color:transparent;-webkit-text-stroke:1.2px var(--tinta);
  transition:color .5s ease}
.v2 .local:hover h2{color:var(--tinta)}
.v2 .local .dir{margin-top:16px;font-size:13.5px;line-height:1.6;color:#4A463F;max-width:40ch}
.v2 .horarios{width:100%;border-collapse:collapse;font-family:var(--mono);font-size:11px}
.v2 .horarios td{border-bottom:1px solid var(--linea);padding:9px 0;text-transform:lowercase;
  transition:background .2s}
.v2 .horarios td:last-child{text-align:right}
.v2 .horarios tr:hover td{background:var(--amarillo)}
.v2 .horarios tr.tot td{border-bottom:0;padding-top:12px;color:var(--gris)}
.v2 .local .cta{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}

/* cierre */
.v2 .salida{background:var(--amarillo);border-top:2px solid var(--tinta);border-bottom:2px solid var(--tinta)}
.v2 .salida .in{max-width:1180px;margin:0 auto;padding:22px 24px;display:flex;flex-wrap:wrap;
  align-items:center;justify-content:space-between;gap:16px}
.v2 .salida .t{display:flex;align-items:center;gap:14px}
.v2 .salida svg{width:44px;height:44px;stroke:var(--tinta);fill:none;stroke-width:3;
  transition:transform .35s cubic-bezier(.22,.9,.28,1)}
.v2 .salida:hover svg{transform:translateX(10px)}
.v2 .salida h3{font-size:clamp(1.25rem,3vw,1.95rem);font-weight:800;letter-spacing:-.04em;
  text-transform:lowercase;line-height:1;font-stretch:94%}
.v2 .salida p{margin-top:5px;font-family:var(--mono);font-size:10.5px;letter-spacing:.05em;
  text-transform:lowercase}
.v2 .salida .btns{display:flex;gap:8px;flex-wrap:wrap}
.v2 .salida a{position:relative;isolation:isolate;overflow:hidden;display:inline-flex;align-items:center;
  justify-content:center;height:46px;padding:0 17px;border:2px solid var(--tinta);
  font-family:var(--mono);font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;
  transition:color .25s}
.v2 .salida a::before{content:"";position:absolute;inset:0;background:var(--tinta);transform:translateY(101%);
  transition:transform .3s cubic-bezier(.22,.9,.28,1);z-index:-1}
.v2 .salida a:hover::before{transform:none}
.v2 .salida a:hover{color:var(--amarillo)}
.v2 .salida a.solido{background:var(--tinta);color:var(--papel)}
.v2 .salida a.solido::before{background:var(--papel)}
.v2 .salida a.solido:hover{color:var(--tinta)}

/* entrada */
.v2.js .rev{opacity:0;transform:translateY(22px);
  transition:opacity .75s cubic-bezier(.22,.9,.28,1),transform .75s cubic-bezier(.22,.9,.28,1)}
.v2.js .rev.on{opacity:1;transform:none}
.v2 .hero h1{animation:v2sube .85s cubic-bezier(.22,.9,.28,1) both}
.v2 .hero .baja{animation:v2sube .85s .16s cubic-bezier(.22,.9,.28,1) both}
.v2 .hero .atajo{opacity:0;animation:v2sube .65s cubic-bezier(.22,.9,.28,1) forwards}
.v2 .hero .atajo:nth-child(1){animation-delay:.24s}
.v2 .hero .atajo:nth-child(2){animation-delay:.32s}
.v2 .hero .atajo:nth-child(3){animation-delay:.4s}
.v2 .hero .atajo:nth-child(4){animation-delay:.48s}
.v2 .hero .senal{animation:v2entraDer .95s .3s cubic-bezier(.22,.9,.28,1) both}
@keyframes v2sube{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:none}}
@keyframes v2entraDer{from{opacity:0;transform:translateX(36px) rotate(1.5deg)}to{opacity:1;transform:none}}

@media(max-width:640px){
  .v2 .marco{padding:0 18px}
  .v2 .hero{padding-top:24px}
  .v2 .conf{padding:11px 12px}
  .v2 .conf b{font-size:11.5px}
  .v2 .conf span{font-size:8.5px}
  .v2 .sec-cab{flex-wrap:wrap;row-gap:3px}
  .v2 .sec-cab span{font-size:9px;margin-left:auto}
  .v2 .senal-foto{padding:10px 10px 0;aspect-ratio:1/.86}
  .v2 .senal-foto img{width:100%}
  .v2 .poster .in{padding:26px 18px}
  .v2 .salida .in{padding:18px}
}
@media(prefers-reduced-motion:reduce){
  .v2 *,.v2 *::before,.v2 *::after{animation-duration:.001s!important;animation-iteration-count:1!important;
    transition-duration:.001s!important}
  .v2.js .rev{opacity:1;transform:none}
  .v2 h1 em{clip-path:none!important}
}
`;

/* -------------------------------- helpers -------------------------------- */

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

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
  const [q, setQ] = useState("");
  const [js, setJs] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const prog = useRef<HTMLDivElement>(null);
  const tira = useRef<HTMLDivElement>(null);
  const poster = useRef<HTMLDivElement>(null);
  const posterFoto = useRef<HTMLDivElement>(null);

  const m = maquinas[sel] ?? maquinas[0];

  useEffect(() => setJs(true), []);

  /* revelados */
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const targets = Array.from(el.querySelectorAll<HTMLElement>(".rev, .sec-cab"));
    if (!("IntersectionObserver" in window)) {
      targets.forEach((t) => t.classList.add("on"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            (e.target as HTMLElement).classList.add("on");
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.05 },
    );
    targets.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, []);

  /* progreso + índice + parallax */
  useEffect(() => {
    let ticking = false;
    const run = () => {
      ticking = false;
      const y = window.scrollY;
      const alto = document.documentElement.scrollHeight - window.innerHeight;
      if (prog.current) prog.current.style.width = (alto > 0 ? Math.min(100, (y / alto) * 100) : 0) + "%";

      const pf = poster.current;
      const pimg = posterFoto.current;
      if (pf && pimg) {
        const r = pf.getBoundingClientRect();
        if (r.bottom > -240 && r.top < window.innerHeight + 240) {
          const centro = r.top + r.height / 2 - window.innerHeight / 2;
          pimg.style.transform = `translateY(${(-centro * 0.08).toFixed(1)}px)`;
        }
      }

      const t = tira.current;
      if (t && window.innerWidth >= 900) {
        const ancho = t.scrollWidth / 2;
        if (ancho > 0) t.style.transform = `translateX(${(-(y * 0.28) % ancho).toFixed(1)}px)`;
      }
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(run);
      }
    };
    run();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const lista = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return destacados;
    return destacados.filter((p) => norm(`${p.name} ${p.brand ?? ""} ${p.unit ?? ""}`).includes(n));
  }, [destacados, q]);

  const tiraRubros = useMemo(() => [...rubros, ...rubros], [rubros]);
  const specs = m ? m.specs.map((s) => s.v).join(" · ") : "";

  return (
    <div className={`v2${js ? " js" : ""}`} ref={root}>
      <style>{CSS}</style>
      <div className="progreso" ref={prog} aria-hidden="true" />

      {/* ------------------------------- HERO ------------------------------- */}
      <section className="hero">
        <div className="marco">
          <div className="fila">
            <div>
              <h1>
                todo
                <br />
                empieza
                <br />
                en un <em>tornillo</em>
              </h1>
              <p className="baja">
                un corralón no se explica: <b>se señala</b>. elegí el rubro o el trabajo y vas derecho, sin
                buscar entre {fmtNumber(totalProductos)} productos ni adivinar nombres.
              </p>
              <div className="atajos">
                {ATAJOS.map((a) => (
                  <Link key={a.l} href={`/productos?q=${encodeURIComponent(a.q)}`} className="atajo">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 12h16M13 6l6 6-6 6" />
                    </svg>
                    <span>{a.l}</span>
                    <em>{a.e}</em>
                  </Link>
                ))}
              </div>
            </div>

            {m && (
              <div className="senal-col">
                <div className="senal">
                <div className="senal-cab">
                  <b>señal {String(sel + 1).padStart(2, "0")}</b>
                  <span>{m.eyebrow.toLowerCase()}</span>
                </div>
                <div className="senal-foto">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.img} alt={m.alt} />
                  <div className="senal-cinta">
                    <span>{specs.toLowerCase()}</span>
                    <span>consultá stock</span>
                  </div>
                </div>
                <div className="senal-pie">
                  <div className="n">
                    {m.eyebrow.toLowerCase()}
                    <span>{m.desc.length > 74 ? m.desc.slice(0, 72).trimEnd() + "…" : m.desc}</span>
                  </div>
                  <div className="p">
                    {m.hit ? fmtARS(m.hit.price) : "—"}
                    {!m.hit && <small>consultá</small>}
                  </div>
                </div>
                </div>

                {maquinas.length > 1 && (
                  <div className="chips" aria-label="Máquinas destacadas">
                    {maquinas.map((mm, i) => (
                      <button
                        key={mm.id}
                        type="button"
                        aria-pressed={i === sel}
                        onClick={() => setSel(i)}
                        className={`chip${i === sel ? " on" : ""}`}
                      >
                        {mm.corto.toLowerCase()}
                      </button>
                    ))}
                  </div>
                )}

                <div className="senal-cta">
                  {m.hit && (
                    <Link href={`/productos/${m.hit.slug}`} className="pill solido">
                      ver {m.corto.toLowerCase()}
                    </Link>
                  )}
                  <a href={wa(m.wa)} target="_blank" rel="noreferrer" className="pill">
                    consultar por whatsapp
                  </a>
                </div>
              </div>
            )}
          </div>

        </div>
      </section>

      {/* ----------------------------- CONFIANZA ---------------------------- */}
      <div className="confianza">
        <div className="in">
          {CONFIANZA.map((c) => (
            <div className="conf" key={c.b}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {ICONO_CONF[c.k].map((d) => (
                  <path key={d} d={d} />
                ))}
                {c.k === "tag" && <circle cx="16" cy="8" r="1.3" />}
                {c.k === "camion" && (
                  <>
                    <circle cx="6.5" cy="19" r="1.6" />
                    <circle cx="17.5" cy="19" r="1.6" />
                  </>
                )}
              </svg>
              <div>
                <b>{c.b}</b>
                <span>{c.s}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ------------------------------ ÍNDICE ------------------------------ */}
      <div className="indice" aria-hidden="true">
        <div className="tira" ref={tira}>
          {tiraRubros.map((r, i) => (
            <Link key={`${r.slug}-${i}`} href={`/productos?cat=${r.slug}`} tabIndex={-1}>
              <i>{String((i % Math.max(rubros.length, 1)) + 1).padStart(2, "0")}</i>
              {r.name}
            </Link>
          ))}
        </div>
      </div>

      {/* ------------------------------ RUBROS ------------------------------ */}
      <section className="sec marco" id="rubros">
        <div className="sec-cab">
          <h2>comprá por rubro</h2>
          <span>
            {rubros.length} rubros · {fmtNumber(totalProductos)} productos
          </span>
        </div>
        <div className="signos rev">
          {rubros.map((r, i) => (
            <Link key={r.slug} href={`/productos?cat=${r.slug}`} className="signo">
              <span className="num">{String(i + 1).padStart(2, "0")}</span>
              <Pic k={rubroKey(r.name, r.slug)} />
              <span className="nom">{r.name}</span>
              {r.subs > 0 && <span className="cant">{r.subs} subrubros</span>}
            </Link>
          ))}
        </div>
      </section>

      {/* ------------------------------ PÓSTER ------------------------------ */}
      <section className="poster" ref={poster}>
        <div className="foto" ref={posterFoto}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/hero.jpg" alt="el patio del corralón, con los materiales apilados" loading="lazy" />
        </div>
        <div className="velo" aria-hidden="true" />
        <div className="in">
          <div>
            <h2>
              el corralón se ve
              <br />
              desde <em>la ruta</em>.
            </h2>
            <p>
              cemento, hierro, chapa y áridos a granel. si no está en la góndola, está en el patio: y si no
              está, te lo conseguimos.
            </p>
          </div>
          <div className="datos">
            <div className="dato">
              <b>{fmtNumber(totalProductos)}</b>
              <span>productos activos</span>
            </div>
            <div className="dato">
              <b>{fmtNumber(rubros.length)}</b>
              <span>rubros</span>
            </div>
            <div className="dato">
              <b>4,6★</b>
              <span>google maps</span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------ TABLERO ----------------------------- */}
      <section className="sec marco" id="tablero">
        <div className="sec-cab">
          <h2>lo que más sale</h2>
          <span>precio final · catálogo del local</span>
        </div>
        <div className="filtros">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="filtrá por nombre, marca o unidad…"
            aria-label="filtrar productos de la vidriera"
          />
          <span className="cuenta">
            {lista.length} de {destacados.length}
          </span>
        </div>

        <div className="tablero rev">
          {lista.map((p, i) => {
            const foto = fotoProducto(p.image);
            return (
              <article key={p.id} className="prod">
                <div className="top">
                  <span className="idx">{String(i + 1).padStart(2, "0")}</span>
                  {p.unit && <span className="uni">{p.unit}</span>}
                </div>
                <Link href={`/productos/${p.slug}`} className="foto" aria-label={p.name}>
                  {foto.src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={foto.src} alt={p.name} className={foto.recorte ? "cut" : "encuadre"} loading="lazy" />
                  ) : (
                    <span className="sinfoto">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 7h16v12H4zM4 12h16" />
                      </svg>
                    </span>
                  )}
                </Link>
                <Link href={`/productos/${p.slug}`} className="n">
                  {p.name}
                </Link>
                <span className="m">{p.brand ?? p.storeName}</span>
                <div className="pie">
                  <span className="p">{fmtARS(p.price)}</span>
                  {comprasOnline ? (
                    <AddToCartButton
                      compact
                      className="v2add"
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
                    <Link href={`/productos/${p.slug}`} className="ver">
                      ver
                    </Link>
                  )}
                </div>
              </article>
            );
          })}

          <Link href="/productos" className="tile-todo">
            <span className="k">{fmtNumber(totalProductos)} referencias</span>
            <span className="t">ver todo el catálogo</span>
            <span className="f">
              entrar al mostrador <span aria-hidden="true">→</span>
            </span>
          </Link>
        </div>

        {lista.length === 0 && (
          <p className="vacio">no hay nada con eso. probá con “cemento”, “pintura” o “tornillo”.</p>
        )}
      </section>

      {/* ------------------------------ CÁLCULOS ---------------------------- */}
      <section className="sec marco">
        <div className="sec-cab">
          <h2>calculá antes de comprar</h2>
          <span>por m² · te lo ajustamos en el local</span>
        </div>
        <div className="rev">
          {CALCULOS.map((c) => (
            <Link key={c.t} href={c.href} className="calculo">
              <Pic k={c.k} />
              <span className="t">
                {c.t}
                <span>{c.d}</span>
              </span>
              <span className="flecha">→</span>
            </Link>
          ))}
        </div>
        <p className="nota-calculo">
          los rendimientos son de referencia. si no sabés cuánto llevar, escribinos con las medidas y te lo
          calculamos nosotros.
        </p>
      </section>

      {/* ------------------------------- PASOS ------------------------------ */}
      <section className="sec marco">
        <div className="sec-cab">
          <h2>cómo se compra</h2>
          <span>sin registro · sin vueltas</span>
        </div>
        <div className="pasos rev">
          <div className="paso">
            <b>01</b>
            <div>
              <h3>elegí</h3>
              <p>por rubro, por trabajo o buscando el nombre. siempre con precio final a la vista.</p>
            </div>
          </div>
          <div className="paso">
            <b>02</b>
            <div>
              <h3>sumá</h3>
              <p>armá el pedido y mandalo por whatsapp. te confirmamos stock antes de cobrar.</p>
            </div>
          </div>
          <div className="paso">
            <b>03</b>
            <div>
              <h3>retirá o te lo llevamos</h3>
              <p>retiro en el día en san juan 441, o envío a la zona coordinado por whatsapp.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------- LOCAL ------------------------------ */}
      <section className="local">
        <div className="marco grid rev">
          <div>
            <h2>san juan 441</h2>
            <p className="dir">
              mattaldi, córdoba. pinturas, herramientas, electricidad, plomería, construcción y todo para el
              campo. el mismo mostrador de siempre, ahora con el stock a la vista.
            </p>
            <div className="cta">
              <a
                className="pill solido"
                href={wa("Hola DA-DI! Quiero hacer una consulta.")}
                target="_blank"
                rel="noreferrer"
              >
                escribinos por whatsapp
              </a>
              <Link className="pill" href="/productos">
                ver todos los productos
              </Link>
            </div>
          </div>
          <div>
            <table className="horarios">
              <tbody>
                <tr>
                  <td>lunes a viernes</td>
                  <td>8 a 12 · 15 a 19</td>
                </tr>
                <tr>
                  <td>sábado y domingo</td>
                  <td>consultá por whatsapp</td>
                </tr>
                <tr>
                  <td>teléfono</td>
                  <td>(03583) 481-603</td>
                </tr>
                <tr>
                  <td>whatsapp</td>
                  <td>3583 404-907</td>
                </tr>
                <tr className="tot">
                  <td>retiro en el día</td>
                  <td>lun a vie · 8 a 19</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ------------------------------- SALIDA ----------------------------- */}
      <div className="salida">
        <div className="in">
          <div className="t">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 12h17M13 5l7 7-7 7" />
            </svg>
            <div>
              <h3>vení al local</h3>
              <p>san juan 441 · mattaldi, córdoba</p>
            </div>
          </div>
          <div className="btns">
            <a className="solido" href={wa("Hola DA-DI! Quiero hacer una consulta.")} target="_blank" rel="noreferrer">
              escribinos
            </a>
            <Link href="/productos">ver los {fmtNumber(totalProductos)}</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
