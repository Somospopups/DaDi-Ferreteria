/**
 * Datos de la vidriera de máquinas (solo presentación: nombres, copys,
 * imágenes y specs). Módulo plano, sin "use client", para poder leerlo
 * tanto desde el servidor como desde el cliente.
 */

export type MaquinaDef = {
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
};

export const MAQUINAS: MaquinaDef[] = [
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

/**
 * Recortes (fondo transparente) de las fotos de producto más usadas en la
 * vidriera. Son las mismas fotos del catálogo, sin el fondo del estudio, para
 * que el producto quede flotando sobre la ficha y no se vea el recuadro.
 * Si un producto no tiene recorte, se muestra la foto original.
 */
const CON_RECORTE = new Set([
  "herramienta",
  "hierro",
  "ladrillos",
  "chapa",
  "ceramica",
  "aislante",
  "membrana",
  "tornillos",
  "tanque",
  "electricidad",
  "perfil",
  "madera",
]);

export function tieneRecorte(src: string | null): boolean {
  if (!src) return false;
  const m = src.match(/^\/img\/products\/([a-z_]+)\.jpg$/);
  return !!m && CON_RECORTE.has(m[1]);
}

export function fotoProducto(src: string | null): { src: string | null; recorte: boolean } {
  if (!src) return { src: null, recorte: false };
  const m = src.match(/^\/img\/products\/([a-z_]+)\.jpg$/);
  if (m && CON_RECORTE.has(m[1])) {
    return { src: `/img/products/cut/${m[1]}.webp`, recorte: true };
  }
  return { src, recorte: false };
}
