/** Etiquetas y helpers puros de comprobantes (cliente + servidor) */

export const FACTURA_LETRA: Record<number, string> = { 1: "A", 6: "B", 11: "C" };
export const NC_LETRA: Record<number, string> = { 3: "A", 8: "B", 13: "C" };

export const CBTE_NOMBRE: Record<number, string> = {
  1: "Factura A",
  6: "Factura B",
  11: "Factura C",
  3: "Nota de Crédito A",
  8: "Nota de Crédito B",
  13: "Nota de Crédito C",
};

/** 0001-00000001 */
export function fmtCbteNro(ptoVta: number | null | undefined, nro: number | null | undefined): string {
  if (!ptoVta || !nro) return "";
  return `${String(ptoVta).padStart(4, "0")}-${String(nro).padStart(8, "0")}`;
}

/** 20261225 → 25/12/2026 */
export function fmtCaeVto(v: string | null | undefined): string {
  if (!v) return "";
  return /^\d{8}$/.test(v) ? `${v.slice(6, 8)}/${v.slice(4, 6)}/${v.slice(0, 4)}` : v;
}

export const IVA_COND_LABEL: Record<number, string> = {
  1: "Responsable Inscripto",
  4: "Exento",
  5: "Consumidor Final",
  6: "Monotributista",
  7: "No categorizado",
  10: "IVA Liberado – Ley 19.640",
  15: "IVA No Alcanzado",
};
