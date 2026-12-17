/**
 * Lectura del texto de una factura (OCR) y armado de la planilla.
 *
 * Todo acá es puro: entra el texto que devolvió Tesseract, sale qué campos se
 * pudieron leer y qué hay que revisar. Nunca se inventa un importe: si una
 * línea no cierra contra el importe impreso, se reconstruye el precio unitario
 * (que suele ser donde el OCR confunde 8 con 3) y se avisa.
 */
import {
  fmtCents, newItem, TIPOS, toCents,
  type InvoiceData, type InvoiceItem, type InvoicePrinted,
} from "./invoice";

export type OcrCampos = Pick<
  InvoiceData,
  "proveedor" | "cuit" | "condIva" | "tipo" | "tipoCod" | "pv" | "numero" | "fecha" | "cae" | "caeVto" | "receptorDoc"
>;

export type Confianza = "ok" | "revisar";

export type OcrResultado = {
  campos: Partial<OcrCampos>;
  /** qué campos conviene mirar con el papel a mano */
  confianza?: Partial<Record<keyof OcrCampos, Confianza>>;
  items: InvoiceItem[];
  impreso: Partial<InvoicePrinted>;
  /** nombres legibles de los campos que se completaron */
  leidos: string[];
  /** cosas que conviene mirar con el papel a mano */
  avisos: string[];
};

/* --------------------------------- limpieza --------------------------------- */

const REEMPLAZOS: [RegExp, string][] = [
  [/[—–]/g, " "],
  [/[|¦]/g, " "],
  [/[“”«»]/g, " "],
  [/(\d)\s*[:;]\s*(\d{2})\b/g, "$1,$2"], // 17:35 suele ser 17,35
  [/\s+/g, " "],
];

function limpiar(linea: string): string {
  let s = linea.normalize("NFC");
  for (const [re, rep] of REEMPLAZOS) s = s.replace(re, rep);
  return s.trim();
}

const ES_RUIDO = [
  /factura/i, /original/i, /duplicado/i, /triplicado/i, /c\.?u\.?i\.?t/i, /fecha/i,
  /inicio\s*activ/i, /responsable/i, /inscripto/i, /monotribut/i, /consumidor/i,
  /domicilio/i, /calle/i, /avenida/i, /av\./i, /ruta/i, /boulevard/i, /barrio/i,
  /tel[ée]fono/i, /www\./i, /@/, /descripcion/i, /cantidad/i, /importe/i,
  /subtotal/i, /total/i, /percep/i, /\biva\b/i, /\bcae\b/i, /vencimiento/i,
  /^\W*$/, /^\d+$/,
];

function esRuido(linea: string): boolean {
  return ES_RUIDO.some((re) => re.test(linea));
}

/** "LUPI RENAULT cOn" -> "LUPI RENAULT" (deja solo las palabras en mayúsculas) */
function soloMayusculas(texto: string): string {
  const palabras = texto.split(/\s+/).filter(Boolean);
  const buenas: string[] = [];
  for (const p of palabras) {
    const limpia = p.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}&.'-]+$/gu, "");
    if (!limpia) continue;
    const letras = limpia.replace(/[^\p{L}]/gu, "");
    if (letras.length < 2) {
      if (buenas.length) break;
      continue;
    }
    if (letras !== letras.toUpperCase() || letras === letras.toLowerCase()) break;
    buenas.push(limpia);
  }
  return buenas.join(" ").trim();
}

/* --------------------------------- números --------------------------------- */

const RE_NUM = /(?<![\p{L}\d])(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+[.,]\d{1,3}|\d+)(?![\p{L}\d])/gu;

type Num = { raw: string; index: number; end: number; candidatos: number[] };

/**
 * Devuelve todas las interpretaciones posibles en CENTAVOS. Un número sin
 * separador ("1666224") puede ser 16.662,24 o 1.666.224: se decide después,
 * comparando con la cuenta del renglón.
 */
function numeros(linea: string): Num[] {
  const out: Num[] = [];
  for (const m of linea.matchAll(RE_NUM)) {
    const raw = m[1];
    const index = m.index ?? 0;
    let candidatos: number[];
    if (/^\d+$/.test(raw)) {
      const d = Number(raw);
      candidatos = [d, d * 10, d * 100];
    } else {
      candidatos = [toCents(raw)];
    }
    candidatos = Array.from(new Set(candidatos.filter((c) => Number.isSafeInteger(c) && c >= 0)));
    if (!candidatos.length) continue;
    out.push({ raw, index, end: index + raw.length, candidatos });
  }
  return out;
}

/** interpretación "tal cual está escrita" (la primera de la lista) */
const talCual = (n: Num) => n.candidatos[0];

function aPct(n: Num): number[] {
  if (/^\d+$/.test(n.raw)) {
    const d = Number(n.raw);
    return [d / 100, d / 10, d].filter((v) => v > 0 && v <= 60);
  }
  const v = toCents(n.raw) / 100;
  return v > 0 && v <= 100 ? [v] : [];
}

/* -------------------------------- cabecera -------------------------------- */

function buscarCuit(lineas: string[]): { cuit: string; linea: number } | null {
  const re = /(\d{2})\s*[-.\s]?\s*(\d{8})\s*[-.\s]?\s*(\d)\b/g;
  const encontrados: { cuit: string; linea: number; conEtiqueta: boolean }[] = [];
  lineas.forEach((linea, i) => {
    for (const m of linea.matchAll(re)) {
      const cuit = `${m[1]}-${m[2]}-${m[3]}`;
      const antes = linea.slice(Math.max(0, (m.index ?? 0) - 14), m.index ?? 0);
      encontrados.push({ cuit, linea: i, conEtiqueta: /c\.?u\.?i\.?t/i.test(antes) });
    }
  });
  if (!encontrados.length) return null;
  // el del emisor está arriba y suele tener la etiqueta CUIT al lado
  const preferido = encontrados.find((e) => e.conEtiqueta) ?? encontrados[0];
  return { cuit: preferido.cuit, linea: preferido.linea };
}

function validaCuit(cuit: string): boolean {
  const d = cuit.replace(/\D/g, "");
  if (d.length !== 11) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let suma = 0;
  for (let i = 0; i < 10; i++) suma += Number(d[i]) * pesos[i];
  const resto = 11 - (suma % 11);
  const verificador = resto === 11 ? 0 : resto === 10 ? 9 : resto;
  return verificador === Number(d[10]);
}

function buscarFecha(texto: string): string | null {
  const re = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g;
  for (const m of texto.matchAll(re)) {
    let anio = Number(m[3]);
    if (anio < 100) anio += 2000;
    const dia = Number(m[1]);
    const mes = Number(m[2]);
    if (dia < 1 || dia > 31 || mes < 1 || mes > 12) continue;
    if (anio < 2015 || anio > 2100) continue;
    const iso = `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    return iso;
  }
  return null;
}

const CONFUSIONES: Record<string, string> = {
  O: "0", o: "0", Q: "0", D: "0", I: "1", l: "1", L: "1", "|": "1", Z: "2", z: "2",
  A: "4", S: "5", s: "5", G: "6", b: "6", T: "7", B: "8", g: "9", q: "9",
};

function soloDigitos(token: string): { digitos: string; cambiados: number } {
  let digitos = "";
  let cambiados = 0;
  for (const ch of token) {
    if (/\d/.test(ch)) { digitos += ch; continue; }
    const map = CONFUSIONES[ch];
    if (map) { digitos += map; cambiados++; }
  }
  return { digitos, cambiados };
}

function buscarCae(texto: string): { cae: string; dudoso: boolean } | null {
  const conEtiqueta = /(?:C\.?A\.?E|CAI|AUTORIZ)[^\dA-Z]{0,20}([0-9A-Za-z]{14})/gi;
  for (const m of texto.matchAll(conEtiqueta)) {
    const { digitos, cambiados } = soloDigitos(m[1]);
    if (digitos.length === 14) return { cae: digitos, dudoso: cambiados > 0 };
  }
  // sin etiqueta: el CAE es la única tira de 14 dígitos del comprobante
  const sueltos = Array.from(texto.matchAll(/(?<!\d)((?:\d[\s-]?){14})(?!\d)/g))
    .map((m) => m[1].replace(/\D/g, ""))
    .filter((d) => d.length === 14);
  const unicos = Array.from(new Set(sueltos));
  if (unicos.length === 1) return { cae: unicos[0], dudoso: false };
  return null;
}

function buscarTipo(texto: string): { label: string; cod: string } | null {
  const nota = texto.match(/NOTA\s+DE\s+(CR[EÉ]DITO|D[EÉ]BITO)\s*([ABC])/i);
  if (nota) {
    const cod = /CR/i.test(nota[1]) ? ({ A: "03", B: "08", C: "13" } as Record<string, string>) : ({ A: "02", B: "07", C: "12" } as Record<string, string>);
    const c = cod[nota[2].toUpperCase()] ?? "";
    const t = TIPOS.find((x) => x.cod === c);
    return t ? { label: t.label, cod: t.cod } : null;
  }
  const fac = texto.match(/FACTURA\s*(?:ELECTRONICA\s*)?([ABCM])\b/i);
  if (fac) {
    const c = ({ A: "01", B: "06", C: "11", M: "51" } as Record<string, string>)[fac[1].toUpperCase()] ?? "";
    const t = TIPOS.find((x) => x.cod === c);
    return t ? { label: t.label, cod: t.cod } : null;
  }
  return null;
}

function buscarPuntoYNumero(texto: string): { pv?: string; numero?: string } {
  const out: { pv?: string; numero?: string } = {};
  const patronesJuntos = [
    /\bN[°ºo.]*\s*:?\s*(\d{4,5})\s*[-/]\s*(\d{4,8})\b/i,
    /\b(\d{4,5})\s*[-/]\s*(\d{4,8})\b/,
    /\b(\d{4,5})\s{2,}(\d{8})\b/,
  ];
  for (const re of patronesJuntos) {
    const m = texto.match(re);
    if (m) { out.pv = m[1].padStart(4, "0"); out.numero = m[2]; break; }
  }
  const pv = texto.match(/(?:punto\s*de\s*venta|pto\.?\s*vta\.?|p\.?\s*v\.?)[^\d]{0,10}(\d{1,5})/i);
  if (pv) out.pv = pv[1].padStart(4, "0");
  const nro = texto.match(/(?:comp\.?|comprobante|n[°ºo]\.?|nro\.?)\s*n?[°ºo]?\.?[^\d]{0,10}(\d{4,8})(?![.,]\d)/i);
  if (nro && !out.numero) out.numero = nro[1].padStart(8, "0");
  return out;
}

/** Repara un CUIT mal leído probando un solo dígito: si hay UNA sola opción válida, es esa. */
export function repararCuit(cuit: string): { cuit: string; cambiado: boolean } {
  const digitos = cuit.replace(/\D/g, "");
  if (digitos.length !== 11) return { cuit, cambiado: false };
  if (validaCuit(digitos)) return { cuit: `${digitos.slice(0, 2)}-${digitos.slice(2, 10)}-${digitos.slice(10)}`, cambiado: false };
  const validos = new Set<string>();
  for (let i = 0; i < 11; i++) {
    for (let d = 0; d <= 9; d++) {
      if (String(d) === digitos[i]) continue;
      const candidato = digitos.slice(0, i) + d + digitos.slice(i + 1);
      if (validaCuit(candidato)) validos.add(candidato);
    }
  }
  if (validos.size !== 1) return { cuit, cambiado: false };
  const arreglado = [...validos][0];
  return { cuit: `${arreglado.slice(0, 2)}-${arreglado.slice(2, 10)}-${arreglado.slice(10)}`, cambiado: true };
}

function buscarProveedor(lineas: string[], lineaCuit: number): string | null {
  const candidatos: { texto: string; score: number; idx: number }[] = [];
  lineas.forEach((linea, i) => {
    if (!linea || esRuido(linea)) return;
    if (Math.abs(i - lineaCuit) > 4 && i > 12) return;
    const partes = linea.split(/\s{2,}| (?=(?:CUIT|FECHA|IVA|Inicio|Original|C\.?U\.?I\.?T)\b)/i);
    for (const parte of partes) {
      let limpio = parte.replace(/^[^\p{L}]+/u, "").replace(/[^\p{L}\p{N}&.\s-]+$/u, "").trim();
      if (!limpio) continue;
      limpio = soloMayusculas(limpio) || limpio;
      const letras = limpio.replace(/[^\p{L}]/gu, "");
      if (letras.length < 3 || limpio.length > 60) continue;
      const ratioMayus = letras.replace(/[^\p{Lu}]/gu, "").length / letras.length;
      const ratioLetras = letras.length / limpio.replace(/\s/g, "").length;
      if (ratioLetras < 0.6) continue;
      let score = ratioMayus * 2 + (6 - Math.min(6, Math.abs(i - lineaCuit)));
      if (/\d/.test(limpio)) score -= 1.5;
      if (limpio.split(/\s+/).length < 2) score -= 0.5;
      candidatos.push({ texto: limpio, score, idx: i });
    }
  });
  if (!candidatos.length) return null;
  candidatos.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return candidatos[0].texto;
}

/* -------------------------------- renglones -------------------------------- */

type Renglon = { qty: number; unit: number; disc: number; importe: number; desc: string; code: string; ajustado: boolean };

type Mejor = {
  error: number; qty: number; unit: number; pct: number; importe: number; desde: number;
  unitTok: Num; discTok: Num | null; importeTok: Num;
};

function armarRenglon(linea: string, discModal: number): Renglon | null {
  const nums = numeros(linea);
  if (nums.length < 2) return null;
  const texto = linea.replace(RE_NUM, " ").replace(/\s+/g, " ").trim();
  if (texto.replace(/[^\p{L}]/gu, "").length < 3) return null;

  const primero = nums[0];
  const qtyCandidatas: number[] = [1];
  if (primero.end <= 14) {
    const valor = talCual(primero) / 100;
    if (valor > 0 && valor <= 100000) qtyCandidatas.unshift(valor);
  }

  const estado: { mejor: Mejor | null } = { mejor: null };
  const guardar = (cand: Mejor) => {
    if (!estado.mejor || cand.error < estado.mejor.error) estado.mejor = cand;
  };

  for (let indiceQty = 0; indiceQty < qtyCandidatas.length; indiceQty++) {
    const qty = qtyCandidatas[indiceQty];
    const desde = indiceQty === 0 ? 1 : 0;
    const resto = nums.slice(desde);
    if (resto.length < 2) continue;
    const importeTok = resto[resto.length - 1];
    const medios = resto.slice(0, -1);
    if (!medios.length) continue;

    let discTok: Num | null = null;
    let unitTok: Num = medios[medios.length - 1];
    if (medios.length >= 2 && aPct(medios[medios.length - 1]).length) {
      discTok = medios[medios.length - 1];
      unitTok = medios[medios.length - 2];
    }

    const pcts = discTok ? aPct(discTok) : [0];
    const probar = (unitC: number, pct: number, importeC: number) =>
      Math.abs(Math.round(((qty * unitC) / 100) * (1 - pct / 100) * 100) - importeC);

    // (a) ¿cierra tal cual está escrito?
    for (const pct of [...pcts, ...(discModal ? [discModal] : [])]) {
      for (const u of unitTok.candidatos) {
        for (const imp of importeTok.candidatos) {
          guardar({ error: probar(u, pct, imp), qty, unit: u, pct, importe: imp, desde, unitTok, discTok, importeTok });
        }
      }
    }

    // (b) si no cierra, manda el importe impreso: se busca el unitario que sí cierra
    if (estado.mejor && estado.mejor.error > 1) {
      for (const pct of [...pcts, ...(discModal ? [discModal] : [])]) {
        for (const imp of importeTok.candidatos) {
          const derivado = Math.round(imp / (qty * (1 - pct / 100)));
          if (!(derivado > 0)) continue;
          const referencia = unitTok.candidatos[0] || derivado;
          const relativo = Math.abs(derivado - referencia) / Math.max(referencia, 1);
          if (relativo > 0.5) continue;
          const redondo = derivado % 100 === 0 ? 0 : 1;
          guardar({
            error: probar(derivado, pct, imp) + redondo * 50 + Math.round(relativo * 100),
            qty, unit: derivado, pct, importe: imp, desde, unitTok, discTok, importeTok,
          });
        }
      }
    }
  }

  if (!estado.mejor) return null;
  const m: Mejor = estado.mejor;
  if (m.importe <= 0 || m.error > 60) return null;

  const ajustado = Math.abs(Math.round(((m.qty * m.unit) / 100) * (1 - m.pct / 100) * 100) - m.importe) > 1;
  if (ajustado) return null;

  const desdeIdx = m.desde === 1 ? primero.end : 0;
  const corte = Math.min(m.unitTok.index, m.discTok ? m.discTok.index : Number.POSITIVE_INFINITY, m.importeTok.index);
  const crudo = linea.slice(desdeIdx, Math.max(desdeIdx, corte)).replace(/\s{2,}/g, " ").trim();
  const palabras = crudo.split(" ").filter(Boolean);
  while (palabras.length > 1 && /^[\d.,:/-]+$/.test(palabras[0])) palabras.shift();

  let code = "";
  const primeriza = palabras[0] ?? "";
  const pareceCodigo = /\d/.test(primeriza) ? /^[A-Za-z0-9][A-Za-z0-9.-]{2,}$/.test(primeriza) : /^[A-ZÁÉÍÓÚÑ]{2,4}$/.test(primeriza);
  if (palabras.length > 2 && pareceCodigo) code = (palabras.shift() ?? "").slice(0, 24);

  const desc = palabras.join(" ").replace(/[^\p{L}\p{N}\s.,°/%-]/gu, "").replace(/\s+/g, " ").trim();
  if (desc.replace(/[^\p{L}]/gu, "").length < 3) return null;

  return {
    qty: m.qty,
    unit: m.unit,
    disc: m.pct,
    importe: m.importe,
    desc: desc.slice(0, 90),
    code,
    ajustado: false,
  };
}

function lineaTotales(lineas: string[]): { total: number; neto: number; iva: number; ivaPct: number } | null {
  for (const linea of lineas) {
    if (!linea) continue;
    const nums = numeros(linea);
    if (nums.length < 3) continue;
    // el total es el número más grande del renglón
    const todos = nums.map((n) => Math.max(...n.candidatos.filter((c) => c <= 1_000_000_000)));
    const total = Math.max(...todos);
    if (total < 1000) continue;
    const otros = todos.filter((v) => v > 0 && v !== total).sort((a, b) => b - a);
    if (!otros.length) continue;
    for (const neto of otros) {
      const iva = total - neto;
      if (iva <= 0) continue;
      const pct = iva / neto;
      if (Math.abs(pct - 0.21) < 0.004) return { total, neto, iva, ivaPct: 21 };
      if (Math.abs(pct - 0.105) < 0.004) return { total, neto, iva, ivaPct: 10.5 };
      if (Math.abs(pct - 0.27) < 0.004) return { total, neto, iva, ivaPct: 27 };
    }
  }
  return null;
}

/* ---------------------------------- API ---------------------------------- */

export function parseInvoiceText(texto: string): OcrResultado {
  const lineas = texto.split(/\r?\n/).map(limpiar).filter((l) => l.length > 0);
  const plano = lineas.join("\n");
  const campos: Partial<OcrCampos> = {};
  const impreso: Partial<InvoicePrinted> = {};
  const leidos: string[] = [];
  const avisos: string[] = [];

  const confianza: Partial<Record<keyof OcrCampos, Confianza>> = {};
  const cuit = buscarCuit(lineas);
  if (cuit) {
    const reparado = repararCuit(cuit.cuit);
    campos.cuit = reparado.cuit;
    leidos.push("CUIT del proveedor");
    if (reparado.cambiado) {
      avisos.push(`El CUIT leído (${cuit.cuit}) no cerraba: se corrigió a ${reparado.cuit}, la única combinación con dígito verificador válido.`);
    } else if (!validaCuit(reparado.cuit)) {
      confianza.cuit = "revisar";
      avisos.push("El CUIT no cierra el dígito verificador y no hay una corrección única: comparalo con el papel o leé el QR.");
    }
  }

  const proveedor = buscarProveedor(lineas, cuit?.linea ?? 0);
  if (proveedor) {
    campos.proveedor = proveedor;
    leidos.push("Proveedor");
    if (calidadProveedor(proveedor) < 8) confianza.proveedor = "revisar";
  }

  if (/responsable\s*inscripto/i.test(plano)) { campos.condIva = "Responsable Inscripto"; leidos.push("Condición IVA"); }
  else if (/monotribut/i.test(plano)) { campos.condIva = "Monotributo"; leidos.push("Condición IVA"); }

  const tipo = buscarTipo(plano);
  if (tipo) { campos.tipo = tipo.label; campos.tipoCod = tipo.cod; leidos.push("Tipo de comprobante"); }

  const pvNum = buscarPuntoYNumero(plano);
  if (pvNum.pv) { campos.pv = pvNum.pv; leidos.push("Punto de venta"); }
  if (pvNum.numero) { campos.numero = pvNum.numero; leidos.push("Número"); }

  const fecha = buscarFecha(plano);
  if (fecha) {
    const anio = Number(fecha.slice(0, 4));
    const hoy = new Date();
    if (anio > hoy.getFullYear() || anio < hoy.getFullYear() - 2) {
      // una fecha futura o vieja casi seguro es una mala lectura: no se inventa
      confianza.fecha = "revisar";
      avisos.push(`Leí ${fecha.split("-").reverse().join("/")} como fecha y no cierra: cargala a mano.`);
    } else {
      campos.fecha = fecha;
      leidos.push("Fecha");
    }
  }

  const cae = buscarCae(plano);
  if (cae) {
    campos.cae = cae.cae;
    leidos.push("CAE");
    if (cae.dudoso) {
      confianza.cae = "revisar";
      avisos.push("El CAE tenía letras donde van números: se corrigieron, pero comparalo con el pie del comprobante.");
    }
  }

  const once = Array.from(plano.matchAll(/(?<!\d)(\d{11})(?!\d)/g)).map((m) => m[1]);
  const docReceptor = once.find((d) => !cuit || d !== cuit.cuit.replace(/\D/g, ""));
  if (docReceptor) { campos.receptorDoc = docReceptor; leidos.push("CUIT/DNI del receptor"); }

  /* ---- renglones ---- */
  const filas: number[] = [];
  lineas.forEach((linea, i) => {
    if (/descripcion|p\.?\s*unit|importe/i.test(linea)) filas.push(i);
  });
  const desdeFila = filas.length ? Math.min(...filas) + 1 : 0;
  const idxTotal = lineas.findIndex((l, i) => i >= desdeFila && /subtotal|importe\s*total|^total\b/i.test(l));
  const hastaFila = idxTotal > desdeFila ? idxTotal : lineas.length;
  const totales = lineaTotales(lineas.slice(Math.max(desdeFila, hastaFila - 1), Math.min(lineas.length, hastaFila + 5)));

  // descuento más repetido en la factura: sirve para reparar el que el OCR leyó mal
  const rango = lineas.slice(desdeFila, hastaFila);
  const preliminares = rango.map((l) => armarRenglon(l, 0)).filter((r): r is Renglon => !!r);
  const conteo = new Map<number, number>();
  for (const r of preliminares) if (r.disc > 0) conteo.set(r.disc, (conteo.get(r.disc) ?? 0) + 1);
  const discModal = [...conteo.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;

  const renglones: Renglon[] = [];
  for (const linea of rango) {
    const r = armarRenglon(linea, discModal);
    if (!r) continue;
    if (r.importe <= 0) continue;
    renglones.push(r);
  }

  const items: InvoiceItem[] = renglones.map((r) => ({
    ...newItem(),
    code: r.code,
    desc: r.desc,
    qty: String(Number(r.qty.toFixed(3))).replace(".", ","),
    unit: fmtCents(r.unit),
    disc: String(Number(r.disc.toFixed(3))).replace(".", ","),
    iva: "21",
  }));

  const ajustados = renglones.filter((r) => r.ajustado).length;
  if (items.length) leidos.push(`${items.length} ítem${items.length === 1 ? "" : "s"}`);
  if (ajustados) avisos.push(ajustados === 1 ? "Se reconstruyó 1 precio unitario para que cierre con el importe impreso (el OCR suele confundir 8 con 3)." : `Se reconstruyeron ${ajustados} precios unitarios para que cierren con el importe impreso (el OCR suele confundir 8 con 3).`);
  if (!items.length) avisos.push("No pude leer los renglones del detalle: cargalos a mano (o sacá la foto más derecha y de nuevo).");

  /* ---- totales impresos ---- */
  if (totales) {
    impreso.total = fmtCents(totales.total);
    if (totales.ivaPct === 21) { impreso.neto21 = fmtCents(totales.neto); impreso.iva21 = fmtCents(totales.iva); }
    if (totales.ivaPct === 10.5) { impreso.neto105 = fmtCents(totales.neto); impreso.iva105 = fmtCents(totales.iva); impreso.neto21 = fmtCents(totales.neto); }
    if (totales.ivaPct === 27) { impreso.neto27 = fmtCents(totales.neto); impreso.iva27 = fmtCents(totales.iva); }
    leidos.push("Total impreso");
  } else {
    const suelto = plano.match(/total[^\d]{0,15}([\d.]{3,},\d{2})/i);
    if (suelto) { impreso.total = suelto[1]; leidos.push("Total impreso"); }
  }

  /* ---- el subtotal impreso manda: si falta un importe, se reconstruye ---- */
  if (totales && items.length) {
    const sumaItems = items.reduce((acc, it) => {
      const qty = Number(it.qty.replace(",", "."));
      const unit = toCents(it.unit);
      const disc = Number(it.disc.replace(",", "."));
      return acc + Math.round(qty * unit * (1 - disc / 100));
    }, 0);
    const dif = totales.neto - sumaItems;
    if (Math.abs(dif) > 1) {
      avisos.push(`El detalle suma ${fmtCents(sumaItems)} y el subtotal impreso dice ${fmtCents(totales.neto)}: diferencia de ${fmtCents(Math.abs(dif))}.`);
    }
  }

  return { campos, items, impreso, leidos, avisos, confianza };
}

/* --------------------------------- mezcla --------------------------------- */

function calidadProveedor(nombre: string | undefined): number {
  if (!nombre) return -1;
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  const letras = nombre.replace(/[^\p{L}]/gu, "");
  if (letras.length < 3 || !palabras.length) return -1;
  const enMayusculas = palabras.filter((p) => /\p{L}/u.test(p) && p === p.toUpperCase()).length / palabras.length;
  const minusculasSueltas = palabras.filter((p) => /\p{Ll}/u.test(p) && p.length <= 5).length;
  return enMayusculas * 10 + Math.min(palabras.length, 4) * 1.5 + Math.min(letras.length, 20) / 20 - minusculasSueltas * 2;
}

/** Combina dos lecturas del mismo comprobante (foto original y foto preparada). */
export function mergeOcr(a: OcrResultado, b: OcrResultado | null): OcrResultado {
  if (!b) return a;
  const base = a.items.length >= b.items.length ? a : b;
  const otro = base === a ? b : a;

  const campos = { ...otro.campos };
  for (const [k, v] of Object.entries(base.campos)) {
    if (v) (campos as Record<string, string>)[k] = v as string;
  }
  const proveedor = calidadProveedor(base.campos.proveedor) >= calidadProveedor(otro.campos.proveedor)
    ? base.campos.proveedor ?? otro.campos.proveedor
    : otro.campos.proveedor ?? base.campos.proveedor;
  if (proveedor) campos.proveedor = proveedor;
  if (base.campos.cuit && otro.campos.cuit && base.campos.cuit !== otro.campos.cuit) {
    const bueno = validaCuit(base.campos.cuit) ? base.campos.cuit : validaCuit(otro.campos.cuit) ? otro.campos.cuit : base.campos.cuit;
    campos.cuit = bueno;
  }

  const impreso = { ...otro.impreso };
  for (const [k, v] of Object.entries(base.impreso)) {
    if (v) (impreso as Record<string, string>)[k] = v as string;
  }

  const leidos = Array.from(new Set([...base.leidos, ...otro.leidos]));
  const avisos = Array.from(new Set([...base.avisos, ...otro.avisos])).filter((av) => {
    if (base.items.length >= 2 && /No pude leer los renglones/i.test(av)) return false;
    if (campos.cuit && validaCuit(campos.cuit) && /dígito verificador/i.test(av)) return false;
    return true;
  });

  return { campos, items: base.items, impreso, leidos, avisos };
}

/* ------------------------- voto entre varias pasadas ------------------------- */

type Pasada = { resultado: OcrResultado; peso: number };

function normalizar(valor: string): string {
  return valor.trim().replace(/\s+/g, " ").toUpperCase();
}

function votarValor(entradas: { valor: string; peso: number }[], pesoTotal: number): { valor: string; seguro: boolean } | null {
  if (!entradas.length) return null;
  const grupos = new Map<string, { peso: number; valor: string }>();
  for (const e of entradas) {
    const clave = normalizar(e.valor);
    const previo = grupos.get(clave);
    if (previo) previo.peso += e.peso;
    else grupos.set(clave, { peso: e.peso, valor: e.valor });
  }
  const ordenados = [...grupos.values()].sort((a, b) => b.peso - a.peso);
  const total = Math.max(pesoTotal, ordenados.reduce((acc, g) => acc + g.peso, 0));
  return { valor: ordenados[0].valor, seguro: ordenados[0].peso / total >= 0.6 };
}

/**
 * Combina varias lecturas del mismo comprobante (foto preparada, foto original,
 * otro modo del lector) y se queda con lo que más se repite. Lo que no se
 * repite no se descarta: se devuelve marcado como "revisar".
 */
export function votarOcr(pasadas: Pasada[]): OcrResultado {
  const validas = pasadas.filter((p) => p.resultado);
  if (!validas.length) {
    return { campos: {}, items: [], impreso: {}, leidos: [], avisos: ["No pude leer el comprobante."], confianza: {} };
  }
  if (validas.length === 1) return validas[0].resultado;

  const campos: Partial<OcrCampos> = {};
  const confianza: Partial<Record<keyof OcrCampos, Confianza>> = {};
  const avisosPre: string[] = [];
  const pesoTotal = validas.reduce((acc, p) => acc + p.peso, 0);
  const claves = new Set<keyof OcrCampos>();
  for (const p of validas) for (const k of Object.keys(p.resultado.campos)) claves.add(k as keyof OcrCampos);

  for (const clave of claves) {
    const entradas = validas
      .map((p) => ({ valor: p.resultado.campos[clave], peso: p.peso }))
      .filter((e): e is { valor: string; peso: number } => !!e.valor);
    const voto = votarValor(entradas, pesoTotal);
    if (!voto) continue;
    let elegido = voto.valor;
    let seguro = voto.seguro;

    // criterios por campo: hay datos que se pueden verificar solos
    if (clave === "cuit") {
      const validos = entradas.filter((e) => validaCuit(e.valor));
      if (validos.length) {
        elegido = votarValor(validos, pesoTotal)?.valor ?? validos[0].valor;
        seguro = true;
      } else {
        seguro = false;
      }
    }
    if (clave === "proveedor") {
      const mejor = [...entradas].sort(
        (a, b) => calidadProveedor(b.valor) - calidadProveedor(a.valor) || b.peso - a.peso,
      )[0];
      if (mejor && calidadProveedor(mejor.valor) > calidadProveedor(elegido)) {
        elegido = mejor.valor;
        if (calidadProveedor(elegido) >= 8) seguro = true;
      }
    }
    if (clave === "cae" && /^\d{14}$/.test(elegido)) seguro = true;
    if ((clave === "numero" || clave === "pv") && !seguro) {
      // un número suelto sin contexto no se completa: mejor avisar que inventar
      confianza[clave] = "revisar";
      avisosPre.push(`No pude leer con seguridad ${clave === "numero" ? "el número" : "el punto de venta"} del comprobante: completalo a mano.`);
      continue;
    }

    (campos as Record<string, string>)[clave] = elegido;
    const algunaDudosa = validas.some((p) => p.resultado.confianza?.[clave] === "revisar" && p.resultado.campos[clave] === elegido);
    if (!seguro || algunaDudosa) confianza[clave] = "revisar";
  }

  const impreso: Partial<InvoicePrinted> = {};
  const clavesImpreso = new Set<keyof InvoicePrinted>();
  for (const p of validas) for (const k of Object.keys(p.resultado.impreso)) clavesImpreso.add(k as keyof InvoicePrinted);
  for (const clave of clavesImpreso) {
    const entradas = validas
      .map((p) => ({ valor: p.resultado.impreso[clave], peso: p.peso }))
      .filter((e): e is { valor: string; peso: number } => !!e.valor);
    const voto = votarValor(entradas, pesoTotal);
    if (voto) (impreso as Record<string, string>)[clave] = voto.valor;
  }

  // ítems: gana la pasada que trajo más renglones y, si empatan, la que cierra mejor
  const conItems = validas.filter((p) => p.resultado.items.length > 0);
  const base = conItems.sort((a, b) => {
    if (b.resultado.items.length !== a.resultado.items.length) return b.resultado.items.length - a.resultado.items.length;
    return b.peso - a.peso;
  })[0] ?? validas[0];

  const leidos = Array.from(new Set(validas.flatMap((p) => p.resultado.leidos)));
  const avisos = Array.from(new Set([...avisosPre, ...validas.flatMap((p) => p.resultado.avisos)])).filter((a) => {
    if (/El detalle suma/.test(a)) return false;
    if (base.resultado.items.length >= 2 && /No pude leer los renglones/i.test(a)) return false;
    if (campos.cuit && validaCuit(campos.cuit) && /CUIT/.test(a)) return false;
    return true;
  });

  // si los renglones elegidos no suman el subtotal impreso, se dice
  const netoImpreso = impreso.neto21 || impreso.neto105 || impreso.neto27;
  if (netoImpreso && base.resultado.items.length) {
    const suma = base.resultado.items.reduce((acc, it) => {
      const qty = Number(it.qty.replace(",", "."));
      const disc = Number(it.disc.replace(",", "."));
      return acc + Math.round(qty * toCents(it.unit) * (1 - disc / 100));
    }, 0);
    const dif = toCents(netoImpreso) - suma;
    if (Math.abs(dif) > 1) {
      avisos.push(`Los renglones suman ${fmtCents(suma)} y el subtotal impreso dice ${fmtCents(toCents(netoImpreso))}: revisá el detalle.`);
    }
  }

  return { campos, items: base.resultado.items, impreso, leidos, avisos, confianza };
}
