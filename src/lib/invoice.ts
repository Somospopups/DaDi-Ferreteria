/**
 * Planilla de facturas de la rendición de gastos (v45).
 *
 * Todo el dinero se maneja en CENTAVOS (enteros). Nunca se redondea "a ojo":
 * cada importe se calcula con aritmética entera y se compara contra lo que
 * dice impreso el comprobante. Si hay diferencia, se muestra; no se tapa.
 */

export type IvaRate = "21" | "10.5" | "27" | "exento" | "nogravado";

export type InvoiceItem = {
  id: string;
  code: string;
  desc: string;
  qty: string;
  unit: string;
  disc: string;
  iva: IvaRate;
};

export type InvoicePrinted = {
  neto21: string;
  iva21: string;
  neto105: string;
  iva105: string;
  neto27: string;
  iva27: string;
  exento: string;
  noGravado: string;
  percIva: string;
  percIibb: string;
  otros: string;
  total: string;
};

export type InvoiceData = {
  version: 1;
  proveedor: string;
  cuit: string;
  condIva: string;
  tipo: string;
  tipoCod: string;
  pv: string;
  numero: string;
  fecha: string;
  cae: string;
  caeVto: string;
  moneda: string;
  receptorDoc: string;
  items: InvoiceItem[];
  impreso: InvoicePrinted;
  origen: "manual" | "qr" | "ocr";
};

export const TIPOS: { label: string; cod: string }[] = [
  { label: "Factura A", cod: "01" },
  { label: "Nota de débito A", cod: "02" },
  { label: "Nota de crédito A", cod: "03" },
  { label: "Factura B", cod: "06" },
  { label: "Nota de débito B", cod: "07" },
  { label: "Nota de crédito B", cod: "08" },
  { label: "Factura C", cod: "11" },
  { label: "Nota de débito C", cod: "12" },
  { label: "Nota de crédito C", cod: "13" },
  { label: "Factura M", cod: "51" },
  { label: "Ticket / controlador fiscal", cod: "83" },
  { label: "Recibo", cod: "04" },
  { label: "Otro / sin discriminar", cod: "" },
];

export const COND_IVA = ["Responsable Inscripto", "Monotributo", "Exento", "Consumidor Final", "No categorizado"];

export const IVA_LABEL: Record<IvaRate, string> = {
  "21": "21%",
  "10.5": "10,5%",
  "27": "27%",
  exento: "Exento",
  nogravado: "No gravado",
};

export const newItem = (): InvoiceItem => ({
  id: Math.random().toString(36).slice(2, 9),
  code: "",
  desc: "",
  qty: "1",
  unit: "",
  disc: "0",
  iva: "21",
});

export function emptyInvoice(fecha = ""): InvoiceData {
  return {
    version: 1,
    proveedor: "",
    cuit: "",
    condIva: "",
    tipo: "Factura A",
    tipoCod: "01",
    pv: "",
    numero: "",
    fecha,
    cae: "",
    caeVto: "",
    moneda: "PES",
    receptorDoc: "",
    items: [newItem()],
    impreso: {
      neto21: "", iva21: "", neto105: "", iva105: "", neto27: "", iva27: "",
      exento: "", noGravado: "", percIva: "", percIibb: "", otros: "", total: "",
    },
    origen: "manual",
  };
}

/* --------------------------- dinero en centavos --------------------------- */

/** "1.234,56" | "1234,56" | "1,234.56" | "1234.56" -> 123456 centavos */
export function toCents(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return Math.round(value * 100);
  let s = String(value).trim();
  if (!s) return 0;
  s = s.replace(/[^\d.,-]/g, "");
  if (!s) return 0;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    // el último de los dos es el separador decimal
    if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (lastComma > -1) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else {
    // sólo puntos: "1.234" con 3 decimales es miles; "1234.56" es decimal
    const parts = s.split(".");
    if (parts.length > 2) s = parts.join("");
    else if (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3) s = parts.join("");
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

/** 123456 -> "1.234,56" */
export function fmtCents(cents: number): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const int = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const dec = (abs % 100).toString().padStart(2, "0");
  return `${neg ? "-" : ""}${int},${dec}`;
}

/** número a partir de un texto con coma o punto (cantidades, porcentajes) */
export function toNum(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const s = String(value).trim().replace(/[^\d.,-]/g, "");
  if (!s) return 0;
  const normalizado = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = Number(normalizado);
  return Number.isFinite(n) ? n : 0;
}

/** qty × unitario con % de descuento, todo en centavos, redondeo half-up sólo al final */
export function lineCents(item: InvoiceItem): number {
  const qty = Math.round(toNum(item.qty) * 1000); // milesimal para cantidades
  const unit = toCents(item.unit);
  const disc = Math.round(toNum(item.disc) * 100); // centésimas de punto porcentual
  if (!unit) return 0;
  const bruto = qty * unit; // centavos × 1000
  const conDesc = bruto * (10000 - disc); // sobre 10.000
  return Math.round(conDesc / (1000 * 10000));
}

/* ------------------------------- totales --------------------------------- */

export type Totals = {
  porAlicuota: { rate: IvaRate; neto: number; iva: number }[];
  neto: number;
  iva: number;
  exento: number;
  noGravado: number;
  percIva: number;
  percIibb: number;
  otros: number;
  total: number;
  lineas: Record<string, number>;
};

export function computeTotals(inv: InvoiceData): Totals {
  const lineas: Record<string, number> = {};
  const netos: Record<string, number> = { "21": 0, "10.5": 0, "27": 0, exento: 0, nogravado: 0 };
  for (const item of inv.items) {
    const cents = lineCents(item);
    lineas[item.id] = cents;
    netos[item.iva] = (netos[item.iva] ?? 0) + cents;
  }
  const porAlicuota = (["21", "10.5", "27"] as IvaRate[]).map((rate) => {
    const neto = netos[rate] ?? 0;
    const alic = rate === "21" ? 21 : rate === "10.5" ? 10.5 : 27;
    // alícuota en centésimas de punto: 21% => 2100/10000
    const iva = Math.round((neto * Math.round(alic * 100)) / 10000);
    return { rate, neto, iva };
  });
  const percIva = toCents(inv.impreso.percIva);
  const percIibb = toCents(inv.impreso.percIibb);
  const otros = toCents(inv.impreso.otros);
  const exento = netos.exento ?? 0;
  const noGravado = netos.nogravado ?? 0;
  const neto = porAlicuota.reduce((s, a) => s + a.neto, 0) + exento + noGravado;
  const iva = porAlicuota.reduce((s, a) => s + a.iva, 0);
  const total = neto + iva + percIva + percIibb + otros;
  return { porAlicuota, neto, iva, exento, noGravado, percIva, percIibb, otros, total, lineas };
}

export type Cuadre = {
  totalCalculado: number;
  totalImpreso: number;
  diferencia: number;
  cuadra: boolean;
  hayImpreso: boolean;
};

export function computeCuadre(inv: InvoiceData, totals: Totals): Cuadre {
  const totalImpreso = toCents(inv.impreso.total);
  const diferencia = totals.total - totalImpreso;
  return {
    totalCalculado: totals.total,
    totalImpreso,
    diferencia,
    cuadra: totalImpreso === totals.total,
    hayImpreso: totalImpreso > 0,
  };
}

/* ------------------------------ QR de ARCA ------------------------------ */

export type QrPayload = {
  ver?: number; fecha?: string; cuit?: number; ptoVta?: number; tipoCmp?: number;
  nroCmp?: number; importe?: number; moneda?: string; ctz?: number;
  tipoDocRec?: number; nroDocRec?: number; tipoCodAut?: string; codAut?: number;
};

/** Toma el texto del QR (URL de AFIP/ARCA o el JSON base64) y devuelve los datos. */
export function parseArcaQr(raw: string): QrPayload | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const p = url.searchParams.get("p");
    if (!p) return null;
    const json = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/")));
    return json as QrPayload;
  } catch {
    try {
      const json = JSON.parse(raw);
      if (json && typeof json === "object") return json as QrPayload;
    } catch {
      return null;
    }
  }
  return null;
}

const pad = (n: number | string, len: number) => String(n ?? "").padStart(len, "0");

/** Vuelca los datos del QR en la planilla (sólo pisa lo que el QR sabe con certeza). */
export function applyQr(inv: InvoiceData, qr: QrPayload): InvoiceData {
  const tipo = TIPOS.find((t) => t.cod === pad(qr.tipoCmp ?? "", 2)) ?? TIPOS[0];
  const importe = typeof qr.importe === "number" ? Math.round(qr.importe * 100) : 0;
  return {
    ...inv,
    tipo: tipo.label,
    tipoCod: tipo.cod,
    pv: qr.ptoVta ? pad(qr.ptoVta, 4) : inv.pv,
    numero: qr.nroCmp ? pad(qr.nroCmp, 8) : inv.numero,
    fecha: qr.fecha ?? inv.fecha,
    cae: qr.codAut ? String(qr.codAut) : inv.cae,
    moneda: qr.moneda ?? inv.moneda,
    cuit: qr.cuit ? formatCuit(String(qr.cuit)) : inv.cuit,
    receptorDoc: qr.nroDocRec ? String(qr.nroDocRec) : inv.receptorDoc,
    impreso: { ...inv.impreso, total: importe ? fmtCents(importe) : inv.impreso.total },
    origen: "qr",
  };
}

export function formatCuit(value: string): string {
  const d = value.replace(/\D/g, "");
  if (d.length !== 11) return value;
  return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
}

/* ------------------------------ validaciones ----------------------------- */

export type Issue = { level: "error" | "warn"; text: string };

export function validateInvoice(inv: InvoiceData, totals: Totals): Issue[] {
  const issues: Issue[] = [];
  if (!inv.proveedor.trim()) issues.push({ level: "warn", text: "Falta la razón social del proveedor." });
  if (inv.cuit.replace(/\D/g, "").length !== 11) issues.push({ level: "error", text: "El CUIT del proveedor debe tener 11 dígitos." });
  if (!inv.fecha) issues.push({ level: "error", text: "Falta la fecha del comprobante." });
  if (!inv.pv.trim()) issues.push({ level: "warn", text: "Falta el punto de venta." });
  if (!inv.numero.trim()) issues.push({ level: "error", text: "Falta el número del comprobante." });
  if (inv.cae && inv.cae.replace(/\D/g, "").length !== 14) issues.push({ level: "error", text: "El CAE debe tener 14 dígitos." });
  if (!inv.cae) issues.push({ level: "warn", text: "Falta el CAE (o CAI) del comprobante." });
  if (totals.total <= 0) issues.push({ level: "error", text: "La planilla no suma ningún importe." });
  const cuadre = computeCuadre(inv, totals);
  if (cuadre.hayImpreso && !cuadre.cuadra) {
    issues.push({
      level: "warn",
      text: `No cuadra: la planilla suma ${fmtCents(cuadre.totalCalculado)} y el comprobante dice ${fmtCents(cuadre.totalImpreso)} (diferencia ${fmtCents(cuadre.diferencia)}).`,
    });
  }
  if (inv.tipoCod === "01" && !totals.iva) issues.push({ level: "warn", text: "Es Factura A y no hay IVA discriminado: revisá las alícuotas de los ítems." });
  return issues;
}

/** Texto para el concepto de la rendición: "LUPI RENAULT — Factura A 0006-00005438" */
export function invoiceConcept(inv: InvoiceData): string {
  const partes = [inv.proveedor.trim() || "Comprobante", inv.tipo];
  const num = [inv.pv, inv.numero].filter(Boolean).join("-");
  if (num) partes.push(num);
  return partes.join(" · ").slice(0, 180);
}
