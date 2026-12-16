import "server-only";
import type { Db } from "@/lib/db";
import { parsePriceFile, type ParsedFile } from "./parse";
import {
  detectHeaderRow,
  suggestMapping,
  extractItem,
  sheetCols,
  normLabel,
  DEFAULT_IMPORT_OPTIONS,
  toText,
  type Cell,
  type ImportItem,
  type ImportMapping,
  type ImportOptions,
} from "./compute";
import { slugify } from "@/lib/format";

export type ImportSpec = {
  sheetIndex?: number | null;
  sheetName?: string | null;
  headerRow?: number | null;
  mapping?: ImportMapping | null;
  options?: Partial<ImportOptions> | null;
  /** firma de la hoja (la completa el servidor en el preview; el cliente la reenvía al guardar) */
  cols?: number | null;
  hdrSig?: string | null;
  /** cuando no se manda nada: se detecta todo automáticamente */
  auto?: boolean;
};

/** Firma de una hoja: cantidad de columnas + encabezados normalizados (si tiene). */
export function signatureOf(cols: number, headerRow: number, headerCells: Cell[] | undefined): { cols: number; hdrSig: string } {
  const sig = headerRow >= 0 && headerCells ? headerCells.map((c) => normLabel(c)).filter(Boolean).join("|") : "";
  return { cols, hdrSig: sig };
}

export type PreviewStats = { total: number; ok: number; skipped: number; reasons: [string, number][] };

export type PreviewResult = {
  fileName: string;
  kind: ParsedFile["kind"];
  sheets: { name: string; total: number }[];
  sheetIndex: number;
  headerRow: number;
  detected: boolean;
  headers: string[];
  colSamples: string[][];
  mapping: ImportMapping;
  options: ImportOptions;
  cols: number;
  hdrSig: string;
  items: ImportItem[];
  stats: PreviewStats;
};

const MAX_SAMPLE_ROWS = 8;
const MAX_PREVIEW_ITEMS = 12;

/** Elige la hoja y el encabezado cuando el pedido no trae nada (primera vez con un proveedor). */
export function detectSheet(parsed: ParsedFile): { sheetIndex: number; headerRow: number } {
  let bestSheet = 0;
  let bestHeader = -1;
  let bestScore = -1;
  for (let i = 0; i < parsed.sheets.length; i++) {
    const sh = parsed.sheets[i];
    if (sh.rows.length < 2) continue;
    const hr = detectHeaderRow(sh.rows);
    const score = (hr >= 0 ? 1_000_000 : 0) + sh.rows.length;
    if (score > bestScore) {
      bestScore = score;
      bestSheet = i;
      bestHeader = hr;
    }
  }
  return { sheetIndex: bestSheet, headerRow: bestHeader };
}

function mergeOptions(o?: Partial<ImportOptions> | null): ImportOptions {
  return { ...DEFAULT_IMPORT_OPTIONS, ...(o ?? {}) };
}

function resolveSpec(parsed: ParsedFile, spec: ImportSpec) {
  const needsDetect = spec.auto !== false && (spec.sheetIndex == null || spec.headerRow == null) && !spec.mapping;
  let sheetIndex = spec.sheetIndex ?? null;
  let headerRow = spec.headerRow ?? null;
  if (needsDetect || sheetIndex == null) {
    const d = detectSheet(parsed);
    sheetIndex = d.sheetIndex;
    if (headerRow == null) headerRow = d.headerRow;
  }
  const sheet = parsed.sheets[Math.max(0, Math.min(sheetIndex, parsed.sheets.length - 1))];
  if (headerRow == null) headerRow = detectHeaderRow(sheet.rows);
  let mapping = spec.mapping ?? null;
  if (!mapping) {
    mapping = headerRow >= 0 ? suggestMapping(sheet.rows[headerRow]) : {};
  }
  return { sheetIndex: Math.max(0, Math.min(sheetIndex, parsed.sheets.length - 1)), headerRow, mapping, options: mergeOptions(spec.options) };
}

function statsOf(items: ImportItem[]): PreviewStats {
  const reasons = new Map<string, number>();
  let ok = 0;
  for (const it of items) {
    if (it.ok) ok++;
    else reasons.set(it.reason ?? "descartado", (reasons.get(it.reason ?? "descartado") ?? 0) + 1);
  }
  return { total: items.length, ok, skipped: items.length - ok, reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]) };
}

/** Corre la extracción completa sobre una hoja. */
export function extractAll(parsed: ParsedFile, spec: ImportSpec) {
  const r = resolveSpec(parsed, spec);
  const sheet = parsed.sheets[r.sheetIndex];
  const dataRows = r.headerRow >= 0 ? sheet.rows.slice(r.headerRow + 1) : sheet.rows;
  const items = dataRows.map((row) => extractItem(row, r.mapping, r.options));
  return { ...r, sheet, dataRows, items };
}

export function runPreview(parsed: ParsedFile, spec: ImportSpec): PreviewResult {
  const { sheetIndex, headerRow, mapping, options, sheet, dataRows, items } = extractAll(parsed, spec);
  const cols = Math.max(sheetCols(sheet.rows), sheetCols(dataRows));
  const headers = headerRow >= 0 ? sheet.rows[headerRow].map((c) => toText(c)) : [];
  const startSample = headerRow >= 0 ? headerRow + 1 : 0;
  const sampleRows = sheet.rows.slice(startSample, startSample + 4);
  const colSamples: string[][] = [];
  for (let c = 0; c < cols; c++) {
    const vals: string[] = [];
    for (const r of sampleRows) {
      const t = toText(r[c] ?? null);
      if (t) vals.push(t.slice(0, 28));
      if (vals.length >= 3) break;
    }
    colSamples.push(vals);
  }
  const sig = signatureOf(sheetCols(sheet.rows), headerRow, headerRow >= 0 ? sheet.rows[headerRow] : undefined);
  return {
    fileName: parsed.fileName,
    kind: parsed.kind,
    sheets: parsed.sheets.map((s) => ({ name: s.name, total: s.rows.length })),
    sheetIndex,
    headerRow,
    detected: spec.auto !== false && !spec.mapping,
    headers,
    colSamples,
    mapping,
    options,
    cols: sig.cols,
    hdrSig: sig.hdrSig,
    items: items.filter((i) => i.ok || i.reason !== "sin nombre").slice(0, MAX_PREVIEW_ITEMS),
    stats: statsOf(items),
  };
}

export type CommitResult = {
  ok: true;
  created: number;
  updated: number;
  deactivated: number;
  skipped: number;
  reasons: [string, number][];
  storeId: number;
  total: number;
  /** v25: id del lote (lista importada) que agrupa los artículos creados en esta importación */
  batchId: number;
};

/** Aplica la lista a la base: crea lo nuevo, actualiza por código de artículo (store + sku). */
export async function runCommit(db: Db, storeId: number, parsed: ParsedFile, spec: ImportSpec): Promise<CommitResult> {
  const { items, options } = extractAll(parsed, spec);
  const good = items.filter((i) => i.ok && i.price != null);

  // dedupe dentro del archivo: gana la última aparición del mismo código
  const bySku = new Map<string, ImportItem>();
  for (const it of good) bySku.set(it.sku, it);

  const existing = await db.all<{ id: number; sku: string }>(
    "SELECT id, sku FROM products WHERE store_id = ? AND sku IS NOT NULL AND sku <> ''",
    storeId
  );
  const existingBySku = new Map(existing.map((e) => [e.sku, e.id]));

  const slugTaken = new Set((await db.all<{ slug: string }>("SELECT slug FROM products")).map((r) => r.slug));

  const UPDATE_SQL = `UPDATE products SET name = ?, brand = COALESCE(?, brand), supplier_code = COALESCE(?, supplier_code),
       cost = ?, margin = COALESCE(?, margin), iva = COALESCE(?, iva), discounts = COALESCE(?, discounts),
       unit = ?, price = ? WHERE id = ?`;
  // v25: import_batch_id marca la lista que creó el artículo (para poder borrar la lista con sus artículos)
  const INSERT_SQL = `INSERT INTO products (store_id, category_id, name, slug, brand, description, price, unit, stock, image, featured, active, sku, supplier_code, cost, margin, iva, discounts, import_batch_id)
     VALUES (?, NULL, ?, ?, ?, NULL, ?, ?, ?, NULL, 0, 1, ?, ?, ?, ?, ?, ?, ?)`;

  let created = 0;
  let updated = 0;
  let deactivated = 0;

  const freshSlug = (name: string, sku: string) => {
    const base = slugify(`${name}-${sku}`).slice(0, 70) || `prod-${sku}`;
    let slug = base;
    let n = 2;
    while (slugTaken.has(slug)) slug = `${base}-${n++}`;
    slugTaken.add(slug);
    return slug;
  };

  // v25: la importación queda registrada como "lote" (lista importada). Se crea antes de
  // insertar los artículos para que los nuevos apunten a él (import_batch_id).
  const batchRes = await db.run(
    "INSERT INTO import_batches (store_id, profile_id, file_name, profile_name, created_count, updated_count, deactivated_count, created_at) VALUES (?, NULL, ?, ?, 0, 0, 0, datetime('now'))",
    storeId, parsed.fileName, null
  );
  const batchId = Number(batchRes.lastInsertRowid);

  // Armamos todas las sentencias y las aplicamos en tandas dentro de UNA transacción
  // (batch atómico de libSQL: rápido y todo-o-nada).
  const stmts: { sql: string; args: unknown[] }[] = [];
  for (const it of bySku.values()) {
    const id = existingBySku.get(it.sku);
    if (id) {
      stmts.push({ sql: UPDATE_SQL, args: [it.name, it.brand, it.supplierCode, it.cost, it.margin, it.iva, it.discounts, it.unit, it.price, id] });
      updated++;
    } else {
      stmts.push({
        sql: INSERT_SQL,
        args: [
          storeId, it.name, freshSlug(it.name, it.sku), it.brand, it.price, it.unit,
          Math.max(0, Math.round(options.initialStock)), it.sku, it.supplierCode, it.cost, it.margin, it.iva, it.discounts, batchId,
        ],
      });
      created++;
    }
  }
  if (spec.options?.deactivateMissing) {
    const fileSkus = new Set(bySku.keys());
    const toDeactivate = [...existingBySku.entries()].filter(([sku]) => !fileSkus.has(sku)).map(([, id]) => id);
    for (let i = 0; i < toDeactivate.length; i += 400) {
      const chunk = toDeactivate.slice(i, i + 400);
      stmts.push({ sql: `UPDATE products SET active = 0 WHERE id IN (${chunk.map(() => "?").join(",")})`, args: chunk });
    }
    deactivated = toDeactivate.length;
  }

  if (stmts.length) {
    await db.tx(async (t) => {
      await t.batch(stmts);
    });
  }
  await db.run(
    "UPDATE import_batches SET created_count = ?, updated_count = ?, deactivated_count = ? WHERE id = ?",
    created, updated, deactivated, batchId
  );

  const st = statsOf(items);
  return { ok: true, created, updated, deactivated, skipped: st.skipped, reasons: st.reasons, storeId, total: st.total, batchId };
}

export { parsePriceFile };
