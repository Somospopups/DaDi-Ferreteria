/**
 * Importador de listas de precios — lógica pura, compartida entre servidor y navegador.
 * Acá viven: lectura de celdas, detección de encabezado, sugerencia de columnas
 * y el cálculo del precio final (costo + margen, con redondeo).
 */

export type Cell = string | number | boolean | null | undefined;

export type ImportField =
  | "sku"
  | "name"
  | "name2"
  | "brand"
  | "supplier_code"
  | "cost"
  | "margin"
  | "price"
  | "iva"
  | "unit";

export type ImportMapping = Partial<Record<ImportField, number | null>> & { discounts?: number[] };

export type ImportOptions = {
  defaultMargin: number;
  rounding: number;
  initialStock: number;
  deactivateMissing: boolean;
  fixedUnit: string;
};

export const DEFAULT_IMPORT_OPTIONS: ImportOptions = {
  defaultMargin: 35,
  rounding: 10,
  initialStock: 100,
  deactivateMissing: false,
  fixedUnit: "unidad",
};

/** Texto limpio de una celda (saca el apóstrofo que Excel usa para forzar texto). */
export function toText(c: Cell): string {
  if (c == null) return "";
  if (typeof c === "number") return Number.isInteger(c) ? String(c) : String(c);
  if (typeof c === "boolean") return c ? "1" : "";
  let s = String(c).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  if (s.startsWith("'")) s = s.slice(1).trim();
  return s;
}

/** Número tolerante: entiende 28.568,62 · 28568,6185 · 28,568.62 · 28568.62 · $ 1.234 */
export function parseNumber(c: Cell): number | null {
  if (typeof c === "number") return Number.isFinite(c) ? c : null;
  if (c == null) return null;
  let s = String(c).replace(/\u00a0/g, " ").replace(/\$/g, "").replace(/\s/g, "").replace(/^'/, "").trim();
  if (!s) return null;
  s = s.replace(/^ARS/i, "");
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) s = s.replace(/\./g, "").replace(/,/g, ".");
    else s = s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    s = s.replace(",", ".");
  } else if ((s.match(/\./g) ?? []).length > 1) {
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const UNIT_ALIASES: [RegExp, string][] = [
  [/^(u|un|unid|unidad|unidades|u\.|un\.)$/i, "unidad"],
  [/^(kg|kgs|kilo|kilos|kg\.)$/i, "kg"],
  [/^(mt|mts|mts\.|m|metro|metros|ml|m\.l\.)$/i, "metro"],
  [/^(m2|m²|mt2)$/i, "m²"],
  [/^(m3|m³|mt3)$/i, "m³"],
  [/^rollo/i, "rollo"],
  [/^caja/i, "caja"],
  [/^(bolsa|bolsas|bol)$/i, "bolsa"],
  [/^pallet/i, "pallet"],
  [/^(servicio|serv)/i, "servicio"],
];

export function normalizeUnit(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  for (const [re, unit] of UNIT_ALIASES) if (re.test(s)) return unit;
  return "unidad";
}

/** Precio final: si viene un precio ya calculado se usa tal cual; si hay costo, costo × (1 + margen%). */
export function computePrice(
  cost: number | null,
  margin: number | null,
  direct: number | null,
  opts: { defaultMargin: number; rounding: number }
): number | null {
  let p: number | null = null;
  if (direct != null && Number.isFinite(direct) && direct > 0) {
    p = direct;
  } else if (cost != null && Number.isFinite(cost) && cost > 0) {
    const m = margin != null && Number.isFinite(margin) && margin >= 0 ? margin : opts.defaultMargin;
    p = cost * (1 + m / 100);
  }
  if (p == null) return null;
  const r = Number(opts.rounding) || 0;
  if (r > 0) return Math.ceil(p / r) * r;
  return Math.round(p * 100) / 100;
}

export type ImportItem = {
  sku: string;
  name: string;
  brand: string | null;
  supplierCode: string | null;
  cost: number | null;
  margin: number | null;
  iva: number | null;
  discounts: string | null;
  unit: string;
  price: number | null;
  ok: boolean;
  reason: string | null;
};

/** Convierte una fila cruda en un artículo listo para guardar. */
export function extractItem(row: Cell[], mapping: ImportMapping, options: ImportOptions): ImportItem {
  const at = (i: number | null | undefined) => (i == null || i < 0 ? null : (row[i] ?? null));
  const sku = toText(at(mapping.sku)).slice(0, 60);
  const name = [toText(at(mapping.name)), toText(at(mapping.name2))]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  const brand = toText(at(mapping.brand)).slice(0, 60) || null;
  const supplierCode = toText(at(mapping.supplier_code)).slice(0, 60) || null;
  const cost = parseNumber(at(mapping.cost));
  const margin = parseNumber(at(mapping.margin));
  const direct = parseNumber(at(mapping.price));
  const iva = parseNumber(at(mapping.iva));
  const unitRaw = mapping.unit != null && mapping.unit >= 0 ? toText(at(mapping.unit)) : "";
  const unit = normalizeUnit(unitRaw) || normalizeUnit(options.fixedUnit || "unidad") || "unidad";
  const discounts =
    (mapping.discounts ?? [])
      .map((i) => toText(row[i] ?? null))
      .filter(Boolean)
      .join(" · ")
      .slice(0, 120) || null;
  const price = computePrice(cost, margin, direct, options);

  let reason: string | null = null;
  if (!sku) reason = "sin código";
  else if (name.length < 2) reason = "sin nombre";
  else if (price == null || price <= 0) reason = "sin precio";

  return {
    sku,
    name: name || "—",
    brand,
    supplierCode,
    cost,
    margin,
    iva,
    discounts,
    unit,
    price,
    ok: reason == null,
    reason,
  };
}

/** Normaliza una etiqueta de encabezado: minúsculas, sin acentos, sin puntos. */
export function normLabel(c: Cell): string {
  return toText(c)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\./g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const HEADER_KEYWORDS = [
  "codigo", "articulo", "detalle", "nombre", "descripcion", "precio", "costo",
  "margen", "iva", "tasa", "unidad", "dto", "descuento", "marca", "barra",
  "proveedor", "rubro", "categoria", "patron",
];

/** Busca la fila de encabezado entre las primeras 15. Devuelve -1 si la hoja no tiene encabezado. */
export function detectHeaderRow(rows: Cell[][]): number {
  const max = Math.min(15, rows.length);
  let best = -1;
  let bestScore = 0;
  for (let i = 0; i < max; i++) {
    const row = rows[i] ?? [];
    const cells = row.map((c) => normLabel(c)).filter(Boolean);
    if (cells.length < 3) continue;
    let kw = 0;
    for (const c of cells) if (HEADER_KEYWORDS.some((k) => c.includes(k))) kw++;
    if (kw === 0) continue;
    const numeric = row.filter((c) => toText(c) !== "" && parseNumber(c) != null).length;
    const textCells = cells.length - numeric;
    const score = kw * 2 + (textCells >= 3 ? 1 : 0) - (numeric > textCells ? 2 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return bestScore >= 4 ? best : -1;
}

/** Adivina qué columna es cada cosa a partir de los encabezados. */
export function suggestMapping(headers: Cell[]): ImportMapping {
  const map: ImportMapping = {};
  const discounts: number[] = [];
  let strongSupplier = false;
  let strongBrand = false;

  headers.forEach((h, i) => {
    const n = normLabel(h);
    if (!n) return;

    if (/^dto\b|\bdto\b|descuento/.test(n)) {
      discounts.push(i);
      return;
    }
    if (/barra/.test(n)) return;
    if (/condicion/.test(n)) return;
    if (/detalle/.test(n) && !/patron/.test(n) && !/detalle articulo/.test(n) && !/detalle nivel 3/.test(n)) return;

    if (/proveedor|\bprov\b/.test(n)) {
      if (/articulo/.test(n) && !strongSupplier) {
        map.supplier_code = i;
        strongSupplier = true;
      } else if (map.supplier_code == null) {
        map.supplier_code = i;
      }
      return;
    }
    if (/margen/.test(n)) {
      if (map.margin == null) map.margin = i;
      return;
    }
    if (/costo/.test(n)) {
      if (map.cost == null) map.cost = i;
      return;
    }
    if (/iva|tasa/.test(n)) {
      if (map.iva == null) map.iva = i;
      return;
    }
    if (/precio lista|precio de lista/.test(n)) {
      // Las listas mayoristas dicen "Precio Lista": es lo que paga el comercio → costo.
      if (map.cost == null) map.cost = i;
      return;
    }
    if (/precio/.test(n)) {
      if (map.price == null) map.price = i;
      return;
    }
    if (/unidad/.test(n)) {
      if (map.unit == null) map.unit = i;
      return;
    }
    if (/detalle nivel 3|marca|fabricante/.test(n)) {
      map.brand = i;
      strongBrand = true;
      return;
    }
    if (/nivel 3/.test(n)) {
      if (map.brand == null && !strongBrand) map.brand = i;
      return;
    }
    if (/detalle articulo|detalle art\b/.test(n)) {
      if (map.name2 == null) map.name2 = i;
      return;
    }
    if (/^nombre|nombre articulo|detalle patron|^descripcion$|^detalle$/.test(n)) {
      if (map.name == null) map.name = i;
      return;
    }
    if (/^cod articulo|^codigo articulo|^cod$|^codigo$/.test(n)) {
      if (map.sku == null) map.sku = i;
      return;
    }
    if (/\bcod/.test(n)) {
      if (map.sku == null) map.sku = i;
      return;
    }
  });

  if (discounts.length) map.discounts = discounts.slice(0, 4);
  return map;
}

/** Cantidad de columnas de una hoja (máximo largo de fila). */
export function sheetCols(rows: Cell[][]): number {
  let n = 0;
  for (const r of rows) if (r.length > n) n = r.length;
  return n;
}
