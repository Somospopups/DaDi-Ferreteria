/**
 * Circuito de facturación (simulado) — tipos y cuentas.
 *
 * Nada de esto toca la base: los documentos viven en el navegador.
 * El dinero se maneja en CENTAVOS (enteros), igual que en la planilla de
 * gastos, para que los totales cierren al centavo y no aparezcan diferencias
 * de redondeo entre el neto, el IVA y el total.
 */

import { fmtCents, toCents } from "@/lib/invoice";

export type DocKind = "factura" | "remito" | "nc";
export type Letra = "A" | "B" | "C";

/** Alícuotas que se usan en el mostrador */
export const ALICUOTAS = [21, 10.5, 0] as const;
export type Alicuota = (typeof ALICUOTAS)[number];

export type Item = {
  key: string;
  productId: number | null;
  sku: string | null;
  name: string;
  unit: string;
  qty: number;
  /** precio unitario FINAL (con IVA incluido), en centavos */
  precioCents: number;
  iva: Alicuota;
  /** descuento de la línea, 0 a 100 */
  descPct: number;
};

export type Cliente = {
  id: number | null;
  name: string;
  /** CUIT / DNI / vacío si es consumidor final */
  doc: string;
  /** 80 = CUIT, 96 = DNI, 99 = consumidor final */
  docTipo: number;
  /** 1 RI · 4 Exento · 5 Consumidor final · 6 Monotributo · 7 No categorizado */
  condIva: number;
  email: string | null;
  phone: string | null;
  address: string | null;
};

/** Cómo se entrega la mercadería */
export type Entrega =
  | { modo: "retiro"; retira: "cliente" | "tercero"; terceroNombre: string; terceroDoc: string }
  | { modo: "envio"; direccion: string; ciudad: string; cuando: string };

/** Una línea de texto para mostrar/imprimir la entrega */
export function textoEntrega(e: Entrega | null): string {
  if (!e) return "";
  if (e.modo === "retiro") {
    if (e.retira === "tercero" && e.terceroNombre.trim()) {
      const dni = e.terceroDoc.trim() ? ` (DNI ${e.terceroDoc.trim()})` : "";
      return `Retira ${e.terceroNombre.trim()}${dni} en el local`;
    }
    return "Retira el cliente en el local";
  }
  const partes = [e.direccion.trim(), e.ciudad.trim()].filter(Boolean).join(", ");
  return partes ? `Envío a ${partes}${e.cuando ? ` · ${e.cuando}` : ""}` : "Envío a domicilio";
}

export type Origen =
  | { tipo: "pedido"; ref: number; label: string }
  | { tipo: "factura"; ref: string; label: string }
  | { tipo: "remito"; ref: string; label: string };

export type Doc = {
  id: string;
  kind: DocKind;
  letra: Letra;
  ptoVta: number;
  numero: number;
  numeroFmt: string;
  /** alta del documento (ISO) */
  creado: string;
  /** fecha del comprobante yyyy-mm-dd */
  fecha: string;
  cliente: Cliente;
  items: Item[];
  netoCents: number;
  ivaCents: number;
  totalCents: number;
  estado: "emitido" | "anulado";
  cae: string;
  caeVto: string;
  medioPago: string;
  observaciones: string;
  origen: Origen | null;
  /** cómo se entrega (retiro en el local o envío) */
  entrega: Entrega | null;
  /** con cuánto pagó, si fue en efectivo */
  pagaConCents: number | null;
  /** motivo de la nota de crédito */
  motivo: string;
  /** número del comprobante que esta nota anula o ajusta */
  ajustaA: string | null;
  /** número de la nota de crédito que anuló este comprobante */
  anuladaPor: string | null;
  simulado: true;
};

export const COND_IVA: Record<number, string> = {
  1: "Responsable Inscripto",
  4: "Exento",
  5: "Consumidor Final",
  6: "Monotributista",
  7: "No categorizado",
  10: "IVA Liberado – Ley 19.640",
  15: "IVA No Alcanzado",
};

export const DOC_TIPO: Record<number, string> = {
  80: "CUIT",
  86: "CUIL",
  96: "DNI",
  99: "Consumidor final",
};

export const MEDIOS_PAGO = [
  "Efectivo",
  "Transferencia",
  "Mercado Pago",
  "Tarjeta de débito",
  "Tarjeta de crédito",
  "Cuenta corriente",
];

export const CONSUMIDOR_FINAL: Cliente = {
  id: null,
  name: "Consumidor final",
  doc: "",
  docTipo: 99,
  condIva: 5,
  email: null,
  phone: null,
  address: null,
};

/* ------------------------------- cuentas -------------------------------- */

export const plata = (cents: number) => "$ " + fmtCents(cents);
export const precioACents = (v: string | number) => toCents(v);

/** total de la línea en centavos, con su descuento */
export function lineaCents(it: Item): number {
  return Math.round(it.precioCents * it.qty * (1 - (it.descPct || 0) / 100));
}

export type Totales = {
  /** suma de líneas, es el total que paga el cliente */
  totalCents: number;
  /** neto sin IVA (siempre calculado; en B/C se muestra como informativo) */
  netoCents: number;
  ivaCents: number;
  /** IVA discriminado por alícuota (sólo tiene sentido en A) */
  porAlicuota: { iva: Alicuota; netoCents: number; ivaCents: number }[];
  unidades: number;
};

/**
 * Los precios del catálogo son FINALES (con impuestos incluidos).
 * - Factura A: se discrimina: neto = total / (1 + alícuota)
 * - Factura B/C: el IVA no se discrimina, pero se calcula el "IVA contenido"
 *   para la leyenda de transparencia.
 */
export function totalesDe(items: Item[], letra: Letra): Totales {
  const mapa = new Map<Alicuota, { neto: number; iva: number }>();
  let total = 0;
  let unidades = 0;

  for (const it of items) {
    const bruto = lineaCents(it);
    total += bruto;
    unidades += it.qty;
    const alic = (it.iva ?? 21) as Alicuota;
    const factor = 1 + alic / 100;
    const neto = Math.round(bruto / factor);
    const iva = bruto - neto;
    const acc = mapa.get(alic) ?? { neto: 0, iva: 0 };
    mapa.set(alic, { neto: acc.neto + neto, iva: acc.iva + iva });
  }

  const porAlicuota = [...mapa.entries()]
    .map(([iva, v]) => ({ iva, netoCents: v.neto, ivaCents: v.iva }))
    .sort((a, b) => b.iva - a.iva);

  const neto = porAlicuota.reduce((s, x) => s + x.netoCents, 0);
  const iva = porAlicuota.reduce((s, x) => s + x.ivaCents, 0);
  void letra;

  return { totalCents: total, netoCents: neto, ivaCents: iva, porAlicuota, unidades };
}

/* ---------------------------- numeración y CAE --------------------------- */

export const ptoVtaLabel = (n: number) => String(n).padStart(4, "0");
export const numeroLabel = (n: number) => String(n).padStart(8, "0");
export const fmtNumero = (pto: number, nro: number) => `${ptoVtaLabel(pto)}-${numeroLabel(nro)}`;

/** prefijo de la numeración: las facturas y NC comparten tipo por letra */
export function claveContador(kind: DocKind, letra: Letra, pto: number): string {
  return `${kind}-${letra}-${pto}`;
}

function hash14(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 = (h1 ^ c) * 16777619;
    h2 = (h2 + c * (i + 7)) * 2654435761;
    h1 >>>= 0;
    h2 >>>= 0;
  }
  const a = String(h1).padStart(10, "0").slice(-10);
  const b = String(h2 % 10000).padStart(4, "0");
  return a + b;
}

/** CAE simulado: 14 dígitos, siempre el mismo para el mismo comprobante */
export function caeSimulado(numeroFmt: string, fecha: string): string {
  return hash14(`dadi-demo|${numeroFmt}|${fecha}`);
}

/** vencimiento del CAE: 10 días después de la fecha del comprobante */
export function caeVencimiento(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() + 10);
  return d.toISOString().slice(0, 10);
}

/* -------------------------------- fechas -------------------------------- */

export function hoyISO(): string {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

/** 2026-12-24 → 24/12/2026 */
export function fechaCorta(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

/** 2026-12-24T10:22:00Z → 24/12 10:22 */
export function fechaHoraCorta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${mi}`;
}

/* -------------------------------- varios -------------------------------- */

let seq = 0;
export function nuevoId(prefijo = "d"): string {
  seq += 1;
  return `${prefijo}${Date.now().toString(36)}${seq.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function nombreComprobante(kind: DocKind, letra: Letra): string {
  if (kind === "factura") return `Factura ${letra}`;
  if (kind === "nc") return `Nota de crédito ${letra}`;
  return "Remito";
}

/** Códigos de comprobante AFIP, para mostrar y para el QR */
export const CBTE_COD: Record<"factura" | "nc", Record<Letra, number>> = {
  factura: { A: 1, B: 6, C: 11 },
  nc: { A: 3, B: 8, C: 13 },
};

/** Valida un CUIT con el dígito verificador (módulo 11) */
export function cuitValido(raw: string): boolean {
  const s = (raw || "").replace(/\D/g, "");
  if (s.length !== 11) return false;
  const mult = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let suma = 0;
  for (let i = 0; i < 10; i++) suma += Number(s[i]) * mult[i];
  const resto = suma % 11;
  const dv = resto === 0 ? 0 : resto === 1 ? 9 : 11 - resto;
  return dv === Number(s[10]);
}

/** Validación antes de emitir: devuelve la lista de lo que falta */
export function revisarAntesDeEmitir(
  kind: DocKind,
  letra: Letra,
  items: Item[],
  cliente: Cliente,
): string[] {
  const faltan: string[] = [];
  if (items.length === 0) faltan.push("cargá al menos un producto");
  if (items.some((i) => i.qty <= 0)) faltan.push("hay líneas con cantidad 0");
  if (items.some((i) => i.precioCents <= 0)) faltan.push("hay líneas sin precio");
  if (kind !== "remito") {
    if (letra === "A") {
      if (cliente.docTipo !== 80) faltan.push("la factura A necesita CUIT del cliente");
      else if (!cuitValido(cliente.doc)) faltan.push("el CUIT del cliente no cierra (dígito verificador)");
      if (!cliente.name.trim()) faltan.push("falta la razón social del cliente");
    }
    if (letra === "B" && cliente.condIva === 1 && cliente.docTipo === 80 && !cuitValido(cliente.doc)) {
      faltan.push("el CUIT del cliente no cierra (dígito verificador)");
    }
  }
  return faltan;
}
