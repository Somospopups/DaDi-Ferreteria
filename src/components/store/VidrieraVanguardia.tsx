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
  { k: "construccion", t: "Pared portante en steel framing", d: "Perfiles, placas, aislante y tornillería por m².", href: "/productos?cat=construccion-en-seco" },
  { k: "aberturas", t: "Tabique interior con placa de yeso", d: "Montantes, soleras, placas y masilla por m².", href: "/productos?cat=construccion-en-seco" },
  { k: "pintura", t: "Pintado de superficies con látex", d: "Litros de pintura, rodillos y cinta por m².", href: "/productos?cat=pinturas-latex" },
  { k: "chapa", t: "Impermeabilización de cubiertas", d: "Membrana, imprimación y refuerzos por m².", href: "/productos?cat=membranas-e-impermeabilizantes" },
];

const CONFIANZA = [
  { k: "tag", b: "Precio final", s: "Con impuestos incluidos" },
  { k: "estante", b: "Stock del local", s: "No del depósito" },
  { k: "tilde", b: "Retiro en el día", s: "Lun a vie · 8 a 19" },
  { k: "camion", b: "Envíos a la zona", s: "Coordinados por WhatsApp" },
];

const ICONO_CONF: Record<string, string[]> = {
  tag: ["M3.5 12.5L12 4h7.5v7.5L11 20z"],
  estante: ["M3 20h18", "M5 20v-7h5v7", "M12 20v-7h5v7", "M8 16h2M15 16h2"],
  tilde: ["M4 12l6 6L20 6"],
  camion: ["M2 7h11v10H2zM13 10h4.5L22 14v3h-9z"],
};

/* --------------------------------- CSS --------------------------------- */

const CSS = `
.v2{
  --papel:#F1EEE7; --papel2:#FAF8F3; --tinta:#111110; --amarillo:#FFD100;
  --verde:#2E7D46; --rojo:#C8321E; --linea:#CFC9BC; --gris:#6B665C;
  --sans:var(--font-inter),ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;
  --mono:var(--font-inter),ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;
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
/* Alto "de viewport" como mínimo, nunca como límite: en pantallas bajas el
   contenido crece y en pantallas verticales muy altas se capa para no dejar
   un vacío enorme. svh evita el salto por la barra del browser en mobile. */
.v2 .hero{height:auto;min-height:90vh;min-height:min(90svh, 960px);display:flex;flex-direction:column;
  background:var(--papel);position:relative;overflow:hidden}
@media(max-width:919px){ .v2 .hero{min-height:0} }
.v2 .hero-marco{width:100%;max-width:1440px;margin:0 auto;padding:22px 28px 26px;display:flex;flex-direction:column;flex:1;gap:16px;min-height:0}
.v2 .hero-cab{display:flex;align-items:center;justify-content:space-between;gap:12px;
  border-bottom:1px solid var(--linea);padding-bottom:10px;font-family:var(--mono);
  font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--gris)}
.v2 .hero-body{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:28px;align-items:stretch;flex:1;min-height:0}
@media(min-width:920px){ .v2 .hero-body{gap:48px} }
@media(max-width:919px){ .v2 .hero-body{grid-template-columns:1fr} }

.v2 h1{font-size:clamp(2.6rem,6.2vw,6rem);line-height:1;letter-spacing:-.055em;font-weight:800;
  font-stretch:96%;text-transform:none;isolation:isolate;margin:0}
.v2 h1 em{font-style:normal;padding:0;position:relative;z-index:-1;background:var(--amarillo);
  clip-path:inset(0 100% 0 0);animation:v2marca 1.1s .55s cubic-bezier(.22,.9,.28,1) forwards}
@keyframes v2marca{to{clip-path:inset(0 0 0 0)}}
.v2 .baja{margin-top:18px;max-width:48ch;font-size:15px;line-height:1.55;color:#4A463F;font-weight:400}
.v2 .baja b{font-weight:700;color:var(--tinta)}
.v2 .hero-copy{display:flex;flex-direction:column;justify-content:center;align-self:center;width:100%}
@media(min-width:920px){ .v2 .hero-copy{max-width:640px} }

/* carrusel */
.v2 .carrusel{min-width:0;display:flex;flex-direction:column;justify-content:center;gap:10px;height:100%}
.v2 .carrusel-escena{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(200px,.9fr);gap:0;
  border:2px solid var(--tinta);background:var(--papel2);min-height:340px;max-height:58vh;overflow:hidden}
@media(max-width:620px){ .v2 .carrusel-escena{grid-template-columns:1fr;min-height:0;max-height:none} }
.v2 .carrusel-foto{position:relative;min-height:260px;display:flex;align-items:center;justify-content:center;
  padding:22px 18px 30px;border-right:2px solid var(--tinta)}
@media(max-width:620px){ .v2 .carrusel-foto{min-height:240px;border-right:0;border-bottom:2px solid var(--tinta)} }
.v2 .carrusel-foto img{width:100%;max-height:40vh;object-fit:contain;filter:drop-shadow(0 16px 18px rgba(17,17,16,.18));
  animation:v2flota 7s 1.2s ease-in-out infinite}
@keyframes v2flota{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
.v2 .senal-cinta{position:absolute;left:-2px;right:-2px;bottom:-2px;background:var(--tinta);color:var(--amarillo);
  font-family:var(--mono);font-size:9.5px;letter-spacing:.14em;text-transform:uppercase;padding:6px 12px;
  display:flex;justify-content:space-between;gap:10px}
.v2 .carrusel-info{display:flex;flex-direction:column;justify-content:center;padding:18px 16px 24px;min-width:0}
.v2 .carrusel-cab{display:flex;align-items:center;justify-content:space-between;gap:10px;
  border-bottom:1px solid var(--linea);padding-bottom:9px;margin-bottom:14px;font-family:var(--mono);
  font-size:9.5px;letter-spacing:.1em;text-transform:uppercase}
.v2 .carrusel-cab b{background:var(--tinta);color:var(--papel);padding:3px 7px;font-weight:500;white-space:nowrap}
.v2 .carrusel-cab span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--gris)}
.v2 .carrusel-nombre{font-size:17px;font-weight:800;line-height:1.15;letter-spacing:-.025em;text-transform:none}
.v2 .carrusel-desc{margin-top:8px;font-size:12.5px;line-height:1.5;color:var(--gris)}
.v2 .carrusel-precio{margin-top:16px;font-family:var(--mono);font-size:22px;font-weight:500;letter-spacing:-.02em}
.v2 .carrusel-precio small{display:block;font-size:9px;color:var(--gris);letter-spacing:.06em;text-transform:uppercase;margin-top:2px}

.v2 .dots{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
.v2 .dot{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--linea);padding:6px 9px;
  font-family:var(--mono);font-size:9.5px;letter-spacing:.05em;text-transform:uppercase;
  transition:background .2s,border-color .2s,color .2s}
.v2 .dot:hover{border-color:var(--tinta)}
.v2 .dot.on{background:var(--tinta);color:var(--papel);border-color:var(--tinta)}
.v2 .dot-punto{width:7px;height:7px;border:1px solid currentColor;background:transparent}
.v2 .dot.on .dot-punto{background:var(--amarillo);border-color:var(--amarillo)}

.v2 .hero-cta{display:flex;justify-content:flex-start;flex-wrap:wrap;gap:10px;margin-top:20px}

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
.v2 .conf b{display:block;font-size:12.5px;font-weight:700;text-transform:none;letter-spacing:-.01em}
.v2 .conf span{display:block;font-family:var(--mono);font-size:9.5px;color:var(--gris);letter-spacing:.04em;
  text-transform:none}

/* índice corrido */
.v2 .indice{background:var(--amarillo);border-bottom:2px solid var(--tinta);overflow:hidden}
.v2 .indice .tira{display:flex;width:max-content;will-change:transform}
.v2 .indice a{display:flex;align-items:baseline;gap:7px;padding:9px 15px;
  border-right:1px solid rgba(17,17,16,.25);font-size:11.5px;font-weight:600;text-transform:none;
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
  letter-spacing:-.035em;text-transform:none}
.v2 .sec-cab span{font-family:var(--mono);font-size:10px;letter-spacing:.08em;color:var(--gris);
  text-align:right;text-transform:none}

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
.v2 .signo .nom{font-size:12.5px;font-weight:700;line-height:1.2;text-transform:none;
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
  font-stretch:90%;text-transform:none}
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
  text-transform:none;transition:border-color .2s}
.v2 .filtros input:focus{border-color:var(--tinta)}
.v2 .filtros input::placeholder{color:#8A8478}
.v2 .cuenta{margin-left:auto;font-family:var(--mono);font-size:10px;letter-spacing:.06em;color:var(--gris);
  text-transform:none;white-space:nowrap}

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
  text-transform:none;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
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
  text-transform:none}
.v2 .prod .n:hover{text-decoration:underline}
.v2 .prod .m{font-family:var(--mono);font-size:9.5px;letter-spacing:.05em;color:var(--gris);
  text-transform:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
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
.v2 .tile-todo .k{font-family:var(--mono);font-size:9.5px;letter-spacing:.1em;text-transform:none}
.v2 .tile-todo .t{font-size:clamp(1rem,1.5vw,1.35rem);font-weight:800;letter-spacing:-.03em;
  text-transform:none;line-height:1}
.v2 .tile-todo .f{display:flex;align-items:center;justify-content:space-between;font-family:var(--mono);
  font-size:10px;letter-spacing:.09em;text-transform:uppercase}
.v2 .vacio{padding:26px 4px;font-family:var(--mono);font-size:12px;color:var(--gris);text-transform:none}

/* cálculos */
.v2 .calculo{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;gap:14px;
  border-bottom:1px solid var(--linea);padding:15px 4px;transition:padding-left .3s}
.v2 .calculo::before{content:"";position:absolute;inset:0;background:var(--amarillo);transform:scaleX(0);
  transform-origin:left;transition:transform .32s cubic-bezier(.22,.9,.28,1);z-index:-1}
.v2 .calculo:hover::before{transform:scaleX(1)}
.v2 .calculo:hover{padding-left:10px}
.v2 .calculo svg.pic{width:25px;height:25px;flex:0 0 auto;stroke-width:3.2}
.v2 .calculo .t{flex:1;min-width:0;font-size:14.5px;font-weight:600;letter-spacing:-.012em;
  text-transform:none}
.v2 .calculo .t span{display:block;font-weight:400;font-size:12px;color:var(--gris);margin-top:3px}
.v2 .calculo .flecha{font-family:var(--mono);font-size:13px;
  transition:transform .3s cubic-bezier(.22,.9,.28,1)}
.v2 .calculo:hover .flecha{transform:translateX(8px)}
.v2 .nota-calculo{margin-top:13px;font-family:var(--mono);font-size:10px;color:var(--gris);line-height:1.7;
  text-transform:none}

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
.v2 .paso h3{font-size:13.5px;font-weight:700;text-transform:none;letter-spacing:-.015em}
.v2 .paso p{margin-top:5px;font-size:12px;line-height:1.5;color:var(--gris)}

/* local */
.v2 .local{margin-top:46px;border-top:2px solid var(--tinta)}
.v2 .local .grid{display:grid;gap:24px;padding-block:28px}
@media(min-width:900px){ .v2 .local .grid{grid-template-columns:1.1fr .9fr} }
.v2 .local h2{font-size:clamp(2.1rem,7.4vw,5.4rem);line-height:.84;letter-spacing:-.055em;font-weight:800;
  font-stretch:88%;text-transform:none;color:transparent;-webkit-text-stroke:1.2px var(--tinta);
  transition:color .5s ease}
.v2 .local:hover h2{color:var(--tinta)}
.v2 .local .dir{margin-top:16px;font-size:13.5px;line-height:1.6;color:#4A463F;max-width:40ch}
.v2 .horarios{width:100%;border-collapse:collapse;font-family:var(--mono);font-size:11px}
.v2 .horarios td{border-bottom:1px solid var(--linea);padding:9px 0;text-transform:none;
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
  text-transform:none;line-height:1;font-stretch:94%}
.v2 .salida p{margin-top:5px;font-family:var(--mono);font-size:10.5px;letter-spacing:.05em;
  text-transform:none}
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
.v2 .hero .hero-copy{animation:v2sube .85s cubic-bezier(.22,.9,.28,1) both}
.v2 .hero .baja{animation:v2sube .85s .16s cubic-bezier(.22,.9,.28,1) both}
.v2 .hero .hero-cta{animation:v2sube .85s .24s cubic-bezier(.22,.9,.28,1) both}
.v2 .hero .carrusel{animation:v2entraDer .95s .3s cubic-bezier(.22,.9,.28,1) both}
@keyframes v2sube{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:none}}
@keyframes v2entraDer{from{opacity:0;transform:translateX(36px)}to{opacity:1;transform:none}}

@media(max-width:640px){
  .v2 .marco{padding:0 18px}
  /* Separación entre secciones debajo del índice (el padding de .marco no se come el de .sec) */
  .v2 .sec{padding-top:32px}
  .v2 .local .grid{padding-block:34px}
  .v2 .conf{padding:11px 12px}
  .v2 .conf b{font-size:11.5px}
  .v2 .conf span{font-size:8.5px}
  .v2 .sec-cab{flex-wrap:wrap;row-gap:3px}
  .v2 .sec-cab span{font-size:9px;margin-left:auto}

  .v2 .hero-marco{padding:16px;gap:14px}
  .v2 .hero-cab{font-size:9px;letter-spacing:.08em}
  .v2 .hero-body{gap:22px}
  .v2 .baja{margin-top:14px;font-size:14px;line-height:1.5}

  .v2 .carrusel{gap:10px}
  .v2 .carrusel-escena{min-height:0;max-height:none}
  .v2 .carrusel-foto{padding:12px 16px 28px;min-height:200px}
  .v2 .carrusel-foto img{max-height:210px;width:auto;max-width:100%}
  .v2 .senal-cinta{font-size:8.5px;letter-spacing:.08em;padding:5px 10px}
  .v2 .carrusel-info{padding:12px 14px 18px}
  .v2 .carrusel-cab{margin-bottom:10px;padding-bottom:8px}
  .v2 .carrusel-nombre{font-size:16px}
  .v2 .carrusel-desc{font-size:12px;margin-top:6px}
  .v2 .carrusel-precio{font-size:20px;margin-top:12px}

  .v2 .dots{gap:8px}
  .v2 .dot{padding:6px 8px}
  .v2 .dot-texto{display:none}

  .v2 .hero-cta{margin-top:16px}
  .v2 .hero-cta .pill{width:100%;height:46px}
  .v2 .poster .in{padding:34px 18px}
  .v2 .salida .in{padding:28px 18px}
  .v2 .salida .btns{width:100%;flex-wrap:nowrap;gap:8px}
  .v2 .salida .btns a{flex:0 0 calc(50% - 4px);width:calc(50% - 4px);min-width:0;height:auto;min-height:46px;
    padding:0 8px;font-size:9px;letter-spacing:.04em;line-height:1.15;text-align:center;white-space:normal}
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
      if (t) {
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
        <div className="hero-marco">
          <div className="hero-cab">
            <span>San Juan 441 · Mattaldi, Córdoba</span>
            <span>{fmtNumber(totalProductos)} productos a la vista</span>
          </div>

          <div className="hero-body">
            <div className="hero-copy">
              <h1>
                Todo
                <br />
                empieza
                <br />
                en un <em>tornillo</em>
              </h1>

              <p className="baja">
                Un corralón no se explica: <b>se señala</b>. Elegí el rubro o el trabajo y vas derecho, sin
                buscar entre {fmtNumber(totalProductos)} productos ni adivinar nombres.
              </p>
              <div className="hero-cta">
                <a href={wa(m?.wa ?? "Hola DA-DI! Quiero hacer una consulta.")} target="_blank" rel="noreferrer" className="pill solido">
                  Consultar por WhatsApp
                </a>
              </div>
            </div>

            {m && (
              <div className="carrusel" aria-roledescription="carrusel" aria-label="Máquinas destacadas">
                <div className="carrusel-escena">
                  <div className="carrusel-foto">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.img} alt={m.alt} />
                    <div className="senal-cinta">
                      <span>{specs}</span>
                      <span>Consultá stock</span>
                    </div>
                  </div>
                  <div className="carrusel-info">
                    <div className="carrusel-cab">
                      <b>Señal {String(sel + 1).padStart(2, "0")}</b>
                      <span>{m.eyebrow}</span>
                    </div>
                    <p className="carrusel-nombre">{m.eyebrow}</p>
                    <p className="carrusel-desc">
                      {m.desc.length > 82 ? m.desc.slice(0, 80).trimEnd() + "…" : m.desc}
                    </p>
                    <p className="carrusel-precio">
                      {m.hit ? fmtARS(m.hit.price) : "—"}
                      {!m.hit && <small>Consultá precio</small>}
                    </p>
                  </div>
                </div>

                {maquinas.length > 1 && (
                  <div className="dots" role="group" aria-label="Elegir máquina destacada">
                    {maquinas.map((mm, i) => (
                      <button
                        key={mm.id}
                        type="button"
                        aria-label={mm.corto}
                        aria-pressed={i === sel}
                        onClick={() => setSel(i)}
                        className={`dot${i === sel ? " on" : ""}`}
                      >
                        <span className="dot-punto" aria-hidden="true" />
                        <span className="dot-texto">{mm.corto}</span>
                      </button>
                    ))}
                  </div>
                )}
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
          <h2>Comprá por rubro</h2>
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
              El corralón se ve
              <br />
              desde <em>la ruta</em>.
            </h2>
            <p>
              Cemento, hierro, chapa y áridos a granel. Si no está en la góndola, está en el patio: y si no
              está, te lo conseguimos.
            </p>
          </div>
          <div className="datos">
            <div className="dato">
              <b>{fmtNumber(totalProductos)}</b>
              <span>Productos activos</span>
            </div>
            <div className="dato">
              <b>{fmtNumber(rubros.length)}</b>
              <span>Rubros</span>
            </div>
            <div className="dato">
              <b>4,6★</b>
              <span>Google Maps</span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------ TABLERO ----------------------------- */}
      <section className="sec marco" id="tablero">
        <div className="sec-cab">
          <h2>Lo que más sale</h2>
          <span>Precio final · catálogo del local</span>
        </div>
        <div className="filtros">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filtrá por nombre, marca o unidad…"
            aria-label="filtrar productos de la vidriera"
          />
          <span className="cuenta">
            {lista.length} de {destacados.length}
          </span>
        </div>

        <div className="tablero rev">
          {lista.map((p) => {
            const foto = fotoProducto(p.image);
            return (
              <article key={p.id} className="group card flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:border-yellow/60 hover:shadow-md">
                <div className="banda-dadi h-1 w-full opacity-0 transition group-hover:opacity-100" />
                <Link href={`/productos/${p.slug}`} className="relative block aspect-square overflow-hidden bg-gray-50" aria-label={p.name}>
                  {foto.src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={foto.src}
                      alt={p.name}
                      loading="lazy"
                      className={`h-full w-full transition duration-300 group-hover:scale-105 ${foto.recorte ? "object-contain p-3" : "object-cover"}`}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gray-100">
                      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-10 w-10 text-gray-300" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path d="M4 7h16v12H4zM4 12h16" />
                      </svg>
                    </div>
                  )}
                  {p.brand && (
                    <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-navy shadow-sm">
                      {p.brand}
                    </span>
                  )}
                </Link>
                <div className="flex flex-1 flex-col p-3">
                  {p.brand ? (
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                      {p.brand}
                    </p>
                  ) : null}
                  <Link href={`/productos/${p.slug}`} className="mt-1 line-clamp-2 min-h-[2.5rem] text-[13.5px] font-medium leading-snug text-gray-800 hover:text-amber">
                    {p.name}
                  </Link>
                  <div className="mt-2 flex items-end justify-between gap-2">
                    <div>
                      <p className="text-[17px] font-extrabold leading-none text-gray-900">{fmtARS(p.price)}</p>
                      <p className="mt-0.5 text-[11px] text-gray-400">por {p.unit}</p>
                    </div>
                    {comprasOnline ? (
                      <AddToCartButton
                        compact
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
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-400"
                        aria-label="Ver producto"
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <path d="M5 12h14M13 6l6 6-6 6" />
                        </svg>
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          <Link href="/productos" className="tile-todo">
            <span className="k">{fmtNumber(totalProductos)} referencias</span>
            <span className="t">Ver todo el catálogo</span>
            <span className="f">
              Entrar al mostrador <span aria-hidden="true">→</span>
            </span>
          </Link>
        </div>

        {lista.length === 0 && (
          <p className="vacio">No hay nada con eso. Probá con “cemento”, “pintura” o “tornillo”.</p>
        )}
      </section>

      {/* ------------------------------ CÁLCULOS ---------------------------- */}
      <section className="sec marco">
        <div className="sec-cab">
          <h2>Calculá antes de comprar</h2>
          <span>Por m² · te lo ajustamos en el local</span>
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
          Los rendimientos son de referencia. Si no sabés cuánto llevar, escribinos con las medidas y te lo
          calculamos nosotros.
        </p>
      </section>

      {/* ------------------------------- PASOS ------------------------------ */}
      <section className="sec marco">
        <div className="sec-cab">
          <h2>Cómo se compra</h2>
          <span>Sin registro · sin vueltas</span>
        </div>
        <div className="pasos rev">
          <div className="paso">
            <b>01</b>
            <div>
              <h3>Elegí</h3>
              <p>Por rubro, por trabajo o buscando el nombre. Siempre con precio final a la vista.</p>
            </div>
          </div>
          <div className="paso">
            <b>02</b>
            <div>
              <h3>Sumá</h3>
              <p>Armá el pedido y mandalo por WhatsApp. Te confirmamos stock antes de cobrar.</p>
            </div>
          </div>
          <div className="paso">
            <b>03</b>
            <div>
              <h3>Retirá o te lo llevamos</h3>
              <p>Retiro en el día en San Juan 441, o envío a la zona coordinado por WhatsApp.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------- LOCAL ------------------------------ */}
      <section className="local">
        <div className="marco grid rev">
          <div>
            <h2>San Juan 441</h2>
            <p className="dir">
              Mattaldi, Córdoba. Pinturas, herramientas, electricidad, plomería, construcción y todo para el
              campo. El mismo mostrador de siempre, ahora con el stock a la vista.
            </p>
            <div className="cta">
              <a
                className="pill solido"
                href={wa("Hola DA-DI! Quiero hacer una consulta.")}
                target="_blank"
                rel="noreferrer"
              >
                Escribinos por WhatsApp
              </a>
              <Link className="pill" href="/productos">
                Ver todos los productos
              </Link>
            </div>
          </div>
          <div>
            <table className="horarios">
              <tbody>
                <tr>
                  <td>Lunes a viernes</td>
                  <td>8 a 12 · 15 a 19</td>
                </tr>
                <tr>
                  <td>Sábado y domingo</td>
                  <td>Consultá por WhatsApp</td>
                </tr>
                <tr>
                  <td>Teléfono</td>
                  <td>(03583) 481-603</td>
                </tr>
                <tr>
                  <td>WhatsApp</td>
                  <td>3583 404-907</td>
                </tr>
                <tr className="tot">
                  <td>Retiro en el día</td>
                  <td>Lun a vie · 8 a 19</td>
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
              <h3>Vení al local</h3>
              <p>San Juan 441 · Mattaldi, Córdoba</p>
            </div>
          </div>
          <div className="btns">
            <a className="solido" href={wa("Hola DA-DI! Quiero hacer una consulta.")} target="_blank" rel="noreferrer">
              Escribinos por WhatsApp
            </a>
            <Link href="/productos">Ver los {fmtNumber(totalProductos)} productos</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
