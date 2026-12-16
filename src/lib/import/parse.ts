import "server-only";
import * as XLSX from "xlsx";
import type { Cell } from "./compute";

export type ParsedSheet = {
  name: string;
  rows: Cell[][];
  totalRows: number;
};

export type ParsedFile = {
  fileName: string;
  kind: "xlsx" | "xls" | "csv";
  sheets: ParsedSheet[];
};

function toCell(v: unknown): Cell {
  if (v == null) return "";
  if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") return v;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

/**
 * Lee un archivo de lista de precios (.xlsx moderno, .xls viejo de Excel 97-2003 o .csv /.txt).
 * Devuelve todas las hojas con sus filas como matriz de celdas.
 */
export function parsePriceFile(fileName: string, buf: Buffer): ParsedFile {
  const lower = fileName.toLowerCase();
  const kind: ParsedFile["kind"] = lower.endsWith(".xlsx") || lower.endsWith(".xlsm")
    ? "xlsx"
    : lower.endsWith(".csv") || lower.endsWith(".txt") || lower.endsWith(".tsv")
      ? "csv"
      : "xls";

  let wb: XLSX.WorkBook;
  if (kind === "csv") {
    // CSV argentino: separado por ; con coma decimal y, muchas veces, guardado en Windows-1252.
    const raw = buf.toString("latin1");
    const firstLine = raw.slice(0, 2000).split(/\r?\n/)[0] ?? "";
    const semi = (firstLine.match(/;/g) ?? []).length;
    const comma = (firstLine.match(/,/g) ?? []).length;
    const tab = (firstLine.match(/\t/g) ?? []).length;
    const FS = tab > semi && tab > comma ? "\t" : semi >= comma ? ";" : ",";
    wb = XLSX.read(raw, { type: "string", FS, raw: true, codepage: 1252 });
  } else {
    wb = XLSX.read(buf, { type: "buffer", cellDates: false, raw: true });
  }

  const sheets: ParsedSheet[] = wb.SheetNames.map((name) => {
    const sh = wb.Sheets[name];
    const raw = XLSX.utils.sheet_to_json(sh, { header: 1, raw: true, defval: "", blankrows: false }) as unknown[][];
    const all: Cell[][] = raw.map((r) => r.map(toCell));
    return { name, rows: all, totalRows: all.length };
  });

  return { fileName, kind, sheets };
}
