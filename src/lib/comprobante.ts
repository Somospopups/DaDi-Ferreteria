import "server-only";
import { getDb } from "./db";
import { fmtARS, fmtDate } from "./format";
import { CBTE_NOMBRE, FACTURA_LETRA, NC_LETRA, fmtCbteNro, fmtCaeVto, IVA_COND_LABEL } from "./fe-extras";
import { qrPngDataUrl, type ComprobanteData } from "./pdf-doc";

export type ComprobanteFull = ComprobanteData & {
  id: number;
  userId: number;
  numero: string;
  /** precio/fecha crudos para pantallas */
  totalNum: number;
  createdAt: string;
  qrUrl: string | null;
  cae: string | null;
  /** Motivo de la nota de crédito (null en facturas) */
  motivo: string | null;
  /** Tipo de comprobante AFIP (1=A, 6=B, 11=C / 3=NC A, 8=NC B, 13=NC C) */
  cbteTipo: number | null;
  /** En facturas anuladas: id de la NC que la anula */
  anuladaPorId: number | null;
  /** En notas de crédito: factura que anula (si corresponde) */
  facturaId: number | null;
  facturaNumero: string | null;
};

/** Arma los datos de una factura (por id) lista para pantalla/PDF. null si no existe. */
export async function getComprobanteFactura(invoiceId: number, opts?: { userId?: number }): Promise<ComprobanteFull | null> {
  const db = getDb();
  const inv = db
    .prepare(
      `SELECT i.id, i.user_id, i.number, i.total, i.created_at, i.estado, i.cae, i.cae_vto, i.cbte_tipo, i.cbte_nro, i.pto_vta, i.qr_url,
              i.neto, i.iva, i.transp_iva, i.transp_otros, i.anulada_por,
              u.name AS user_name, u.cuit AS user_cuit, u.iva_cond AS user_iva, u.address, u.city, u.province, u.zip
       FROM invoices i JOIN users u ON u.id = i.user_id WHERE i.id = ?`
    )
    .get(invoiceId) as
    | {
        id: number; user_id: number; number: string; total: number; created_at: string; estado: string;
        cae: string | null; cae_vto: string | null; cbte_tipo: number | null; cbte_nro: number | null; pto_vta: number | null; qr_url: string | null;
        neto: number | null; iva: number | null; transp_iva: number | null; transp_otros: number | null; anulada_por: number | null;
        user_name: string; user_cuit: string | null; user_iva: number | null; address: string | null; city: string | null; province: string | null; zip: string | null;
      }
    | undefined;
  if (!inv) return null;
  if (opts?.userId && inv.user_id !== opts.userId) return null;

  const items = db.prepare("SELECT remito_number, description, amount FROM invoice_items WHERE invoice_id = ? ORDER BY id").all(invoiceId) as
    { remito_number: string | null; description: string | null; amount: number }[];
  const anuladaPor = inv.anulada_por
    ? (db.prepare("SELECT number FROM credit_notes WHERE id = ?").get(inv.anulada_por) as { number: string } | undefined)?.number ?? null
    : null;

  const emitida = inv.estado === "emitida";
  const letra = inv.cbte_tipo ? FACTURA_LETRA[inv.cbte_tipo] ?? "" : "";
  const direccion = [inv.address, inv.city, inv.province, inv.zip ? `CP ${inv.zip}` : null].filter(Boolean).join(", ");
  const qrDataUrl = emitida && inv.qr_url ? await qrPngDataUrl(inv.qr_url) : null;
  const transp =
    emitida && inv.cbte_tipo === 6 && inv.transp_iva !== null
      ? `Régimen de Transparencia Fiscal al Consumidor (Ley 27.743): IVA Contenido ${fmtARS(inv.transp_iva ?? 0)} · Otros Impuestos Nacionales Indirectos ${fmtARS(inv.transp_otros ?? 0)}`
      : null;

  return {
    id: inv.id,
    userId: inv.user_id,
    numero: inv.number,
    totalNum: inv.total,
    createdAt: inv.created_at,
    kind: "factura",
    titulo: emitida ? "FACTURA" : "COMPROBANTE",
    letra,
    codigo: inv.number,
    emitida,
    cae: inv.cae,
    caeVtoLabel: fmtCaeVto(inv.cae_vto),
    cbteNroLabel: emitida ? fmtCbteNro(inv.pto_vta, inv.cbte_nro) : "",
    fechaLabel: fmtDate(inv.created_at),
    cliente: {
      nombre: inv.user_name,
      cuit: inv.user_cuit ?? "",
      condIva: IVA_COND_LABEL[inv.user_iva ?? 5] ?? "Consumidor Final",
      direccion,
    },
    items: items.map((it) => ({ remito: it.remito_number ?? "—", detalle: it.description ?? "—", monto: fmtARS(it.amount ?? 0) })),
    neto: emitida && inv.neto !== null && (inv.cbte_tipo === 1 || inv.cbte_tipo === 6) ? fmtARS(inv.neto) : null,
    iva: emitida && inv.iva !== null && (inv.cbte_tipo === 1 || inv.cbte_tipo === 6) ? fmtARS(inv.iva) : null,
    total: fmtARS(inv.total),
    transp,
    qrDataUrl,
    qrUrl: inv.qr_url,
    leyenda: emitida
      ? `Factura electrónica emitida por web services WSFEv1 de ARCA · remitos agrupados: ${items.map((i) => i.remito_number).filter(Boolean).join(", ")}.`
      : `Comprobante interno de agrupación de remitos de DA-DI Ferretería (${items.length} remito${items.length > 1 ? "s" : ""}). Todavía no fue emitido en ARCA.`,
    anuladaPor,
    motivo: null,
    cbteTipo: inv.cbte_tipo,
    anuladaPorId: inv.anulada_por,
    facturaId: null,
    facturaNumero: null,
  };
}

/** Arma los datos de una nota de crédito (por id). null si no existe. */
export async function getComprobanteNotaCredito(creditId: number, opts?: { userId?: number }): Promise<ComprobanteFull | null> {
  const db = getDb();
  const c = db
    .prepare(
      `SELECT c.id, c.user_id, c.number, c.amount, c.reason, c.created_at, c.cae, c.cae_vto, c.cbte_tipo, c.cbte_nro, c.pto_vta, c.qr_url,
              c.factura_id, c.neto, c.iva, c.transp_iva, c.transp_otros,
              u.name AS user_name, u.cuit AS user_cuit, u.iva_cond AS user_iva, u.address, u.city, u.province, u.zip
       FROM credit_notes c JOIN users u ON u.id = c.user_id WHERE c.id = ?`
    )
    .get(creditId) as
    | {
        id: number; user_id: number; number: string; amount: number; reason: string | null; created_at: string;
        cae: string | null; cae_vto: string | null; cbte_tipo: number | null; cbte_nro: number | null; pto_vta: number | null; qr_url: string | null;
        factura_id: number | null; neto: number | null; iva: number | null; transp_iva: number | null; transp_otros: number | null;
        user_name: string; user_cuit: string | null; user_iva: number | null; address: string | null; city: string | null; province: string | null; zip: string | null;
      }
    | undefined;
  if (!c) return null;
  if (opts?.userId && c.user_id !== opts.userId) return null;

  const items = db.prepare("SELECT remito_number, description, amount FROM credit_note_items WHERE credit_note_id = ? ORDER BY id").all(creditId) as
    { remito_number: string | null; description: string | null; amount: number }[];
  const emitida = !!c.cae;
  const letra = c.cbte_tipo ? NC_LETRA[c.cbte_tipo] ?? "" : "";
  const direccion = [c.address, c.city, c.province, c.zip ? `CP ${c.zip}` : null].filter(Boolean).join(", ");
  const qrDataUrl = emitida && c.qr_url ? await qrPngDataUrl(c.qr_url) : null;
  const facturaNum = c.factura_id
    ? (db.prepare("SELECT number FROM invoices WHERE id = ?").get(c.factura_id) as { number: string } | undefined)?.number ?? null
    : null;
  const transp =
    emitida && c.cbte_tipo === 8 && c.transp_iva !== null
      ? `Régimen de Transparencia Fiscal al Consumidor (Ley 27.743): IVA Contenido ${fmtARS(c.transp_iva ?? 0)} · Otros Impuestos Nacionales Indirectos ${fmtARS(c.transp_otros ?? 0)}`
      : null;

  const titulo = emitida ? "NOTA DE CRÉDITO" : "NOTA DE CRÉDITO INTERNA";

  return {
    id: c.id,
    userId: c.user_id,
    numero: c.number,
    totalNum: c.amount,
    createdAt: c.created_at,
    kind: "nota_credito",
    titulo,
    letra,
    codigo: c.number,
    emitida,
    cae: c.cae,
    caeVtoLabel: fmtCaeVto(c.cae_vto),
    cbteNroLabel: emitida ? fmtCbteNro(c.pto_vta, c.cbte_nro) : "",
    fechaLabel: fmtDate(c.created_at),
    cliente: {
      nombre: c.user_name,
      cuit: c.user_cuit ?? "",
      condIva: IVA_COND_LABEL[c.user_iva ?? 5] ?? "Consumidor Final",
      direccion,
    },
    items: items.length
      ? items.map((it) => ({ remito: it.remito_number ?? "—", detalle: it.description ?? "—", monto: fmtARS(it.amount ?? 0) }))
      : [{ remito: "—", detalle: c.reason ?? "Nota de crédito", monto: fmtARS(c.amount) }],
    neto: emitida && c.neto !== null && (c.cbte_tipo === 3 || c.cbte_tipo === 8) ? fmtARS(c.neto) : null,
    iva: emitida && c.iva !== null && (c.cbte_tipo === 3 || c.cbte_tipo === 8) ? fmtARS(c.iva) : null,
    total: fmtARS(c.amount),
    transp,
    qrDataUrl,
    qrUrl: c.qr_url,
    leyenda: emitida
      ? `Nota de crédito electrónica emitida por web services WSFEv1 de ARCA${facturaNum ? ` · anula la factura ${facturaNum}` : ""}. ${CBTE_NOMBRE[c.cbte_tipo ?? 0] ?? ""}`
      : `Nota de crédito interna de DA-DI Ferretería${c.reason ? ` · ${c.reason}` : ""}.`,
    anuladaPor: null,
    motivo: c.reason ?? (facturaNum ? `Anula la factura ${facturaNum}` : null),
    cbteTipo: c.cbte_tipo,
    anuladaPorId: null,
    facturaId: c.factura_id,
    facturaNumero: facturaNum,
  };
}
