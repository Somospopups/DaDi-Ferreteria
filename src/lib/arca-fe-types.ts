/** Constantes puras de facturación ARCA (se pueden usar en cliente y servidor) */

export type EmisorCond = 1 | 6; // 1 = Responsable Inscripto, 6 = Monotributista

export const CONDICION_IVA_OPTIONS: { value: number; label: string; corto: string }[] = [
  { value: 5, label: "Consumidor Final", corto: "CF" },
  { value: 1, label: "Responsable Inscripto", corto: "RI" },
  { value: 6, label: "Monotributista", corto: "MT" },
  { value: 4, label: "Exento", corto: "EX" },
  { value: 7, label: "No categorizado", corto: "NC" },
];

export const CBTE_TIPO_LABEL: Record<number, string> = {
  1: "Factura A",
  6: "Factura B",
  11: "Factura C",
};

export const CBTE_LETRA: Record<number, string> = { 1: "A", 6: "B", 11: "C" };

/** Tipo de comprobante (factura) según condición del emisor y del receptor. */
export function tipoFactura(emisor: EmisorCond, receptor: number): { tipo: 1 | 6 | 11; letra: "A" | "B" | "C" } {
  if (emisor === 6) return { tipo: 11, letra: "C" }; // Monotributista → Factura C
  if (receptor === 1 || receptor === 6) return { tipo: 1, letra: "A" };
  return { tipo: 6, letra: "B" };
}
