import "server-only";
import { getArcaConfig } from "./settings";
import { cuitDigits, isValidCuit } from "./cuit";
import { CONDICION_IVA_OPTIONS, CBTE_TIPO_LABEL, tipoFactura, type EmisorCond } from "./arca-fe-types";
export { CONDICION_IVA_OPTIONS, CBTE_TIPO_LABEL, tipoFactura };
export type { EmisorCond };

/**
 * Facturación electrónica ARCA (WSFEv1) con @ramiidv/arca-facturacion.
 * Emite Factura A / B / C reales con CAE, vencimiento y QR oficial.
 *
 * La configuración (CUIT emisora, certificado, clave, punto de venta, ambiente)
 * vive en la tabla `settings` y se carga desde /admin/control.
 */

export type ReceptorCond = 1 | 4 | 5 | 6 | 7 | 10 | 15;

export type FeReady = {
  ready: boolean;
  missing: string[];
  cuit: string;
  ptoVta: number;
  production: boolean;
  emisorCond: EmisorCond;
};

/** ¿Está todo lo necesario para facturar? */
export async function feConfigCheck(): Promise<FeReady> {
  const c = await getArcaConfig();
  const missing: string[] = [];
  const cuit = cuitDigits(c.cuit);
  if (!cuit || !isValidCuit(cuit)) missing.push("CUIT de DA-DI");
  if (!c.cert.trim()) missing.push("certificado");
  if (!c.key.trim()) missing.push("clave privada");
  const ptoVta = Number(c.ptoVta);
  if (!Number.isInteger(ptoVta) || ptoVta < 1) missing.push("punto de venta");
  return {
    ready: missing.length === 0,
    missing,
    cuit,
    ptoVta: Number.isInteger(ptoVta) ? ptoVta : 0,
    production: c.env === "produccion",
    emisorCond: c.emisorCond === "6" ? 6 : 1,
  };
}

export type FeEmitResult =
  | {
      ok: true;
      cae: string;
      caeVencimiento: string | null;
      cbteTipo: number;
      cbteNro: number;
      ptoVta: number;
      qrUrl: string;
      neto: number;
      iva: number;
      total: number;
      transpIva: number | null;
      transpOtros: number | null;
    }
  | { ok: false; error: string; detalle?: string[] };

export type FeRequest = {
  /** totales de cada remito agrupado (IVA incluido) */
  items: { descripcion: string; total: number }[];
  /** datos del receptor */
  receptor: { cuit: string; condicionIva: number; razonSocial?: string };
  /** cargos/número de comprobante a emitir (se consulta el último si no viene) */
  cbteNro?: number;
};

/**
 * Emite la factura electrónica en ARCA. Nunca lanza: devuelve { ok } y un
 * mensaje en castellano listo para mostrar.
 */
export async function emitirFacturaElectronica(req: FeRequest): Promise<FeEmitResult> {
  const check = await feConfigCheck();
  if (!check.ready) {
    return {
      ok: false,
      error: `Falta configurar la facturación electrónica (${check.missing.join(", ")}). Cargala en Super Admin → Facturación ARCA.`,
    };
  }

  const cfg = await getArcaConfig();
  const recCuit = cuitDigits(req.receptor.cuit);
  if (!isValidCuit(recCuit)) {
    return { ok: false, error: "El cliente no tiene un CUIT / CUIL válido cargado en su ficha. Editala y agregalo para poder facturarle en ARCA." };
  }
  if (recCuit === check.cuit) {
    return { ok: false, error: "El CUIT del cliente es el mismo que el de DA-DI: no se puede facturar a la propia empresa." };
  }

  const { tipo, letra } = tipoFactura(check.emisorCond, req.receptor.condicionIva);
  if (letra === "A" && !req.receptor.razonSocial) {
    // la razón social no viaja a ARCA; es solo informativa en la ficha
  }

  const items = req.items.filter((i) => i.total > 0);
  if (items.length === 0) return { ok: false, error: "No hay montos para facturar." };

  // importes en pesos con 2 decimales
  const totales = items.map((i) => Math.round(i.total * 100) / 100);

  let mod: typeof import("@ramiidv/arca-facturacion");
  try {
    mod = await import("@ramiidv/arca-facturacion");
  } catch (e) {
    return { ok: false, error: "No se pudo cargar el módulo de facturación ARCA.", detalle: [String((e as Error)?.message ?? e)] };
  }
  const { ArcaFacturacion } = mod;

  let arca: InstanceType<typeof ArcaFacturacion>;
  try {
    arca = new ArcaFacturacion({
      cuit: check.cuit,
      cert: cfg.cert,
      key: cfg.key,
      production: check.production,
      timeout: 20000,
    });
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    return { ok: false, error: `El certificado o la clave de ARCA no son válidos: ${msg}` };
  }

  // Clase C (monotributista): no discrimina IVA → va como no gravado/exento (el SDK lo trata con tipoC)
  const lineItems = totales.map((t) => ({ total: t, iva: mod.IvaTipo.IVA_21 }));

  try {
    const r = await arca.facturar({
      ptoVta: check.ptoVta,
      cbteTipo: tipo,
      cbteNro: req.cbteNro,
      docTipo: mod.DocTipo.CUIT,
      docNro: Number(recCuit),
      condicionIva: req.receptor.condicionIva,
      items: lineItems,
    });

    const qrUrl = arca.urlQR(r);
    const imp = r.importes;
    const tf = (imp as { transparenciaFiscal?: { ivaContenido?: number; otrosImpuestosNacionalesIndirectos?: number } }).transparenciaFiscal;

    return {
      ok: true,
      cae: r.cae,
      caeVencimiento: r.caeVencimiento ?? null,
      cbteTipo: r.cbteTipo,
      cbteNro: r.cbteNro,
      ptoVta: r.ptoVta,
      qrUrl,
      neto: imp.neto,
      iva: imp.iva,
      total: imp.total,
      transpIva: tf?.ivaContenido ?? null,
      transpOtros: tf?.otrosImpuestosNacionalesIndirectos ?? null,
    };
  } catch (e) {
    const err = e as {
      name?: string;
      code?: string;
      message?: string;
      observaciones?: { code?: number | string; msg?: string; message?: string }[];
      errors?: { code?: number | string; msg?: string }[];
      faultCode?: string;
      retryable?: boolean;
    };
    // ArcaRechazoError → observaciones de ARCA
    if (err.code === "ARCA_RECHAZO" || err.name === "ArcaRechazoError") {
      const obs = (err.observaciones ?? []).map((o) => `${o.code ?? ""} ${o.msg ?? o.message ?? ""}`.trim()).filter(Boolean);
      return {
        ok: false,
        error: "ARCA rechazó el comprobante. Revisá los datos del cliente (CUIT, condición frente al IVA) y volvé a intentar.",
        detalle: obs,
      };
    }
    if (err.code === "ARCA_WSFE_ERROR" || err.name === "ArcaWSFEError") {
      const es = (err.errors ?? []).map((o) => `${o.code ?? ""} ${o.msg ?? ""}`.trim()).filter(Boolean);
      return { ok: false, error: "ARCA devolvió un error al procesar el pedido de factura.", detalle: es };
    }
    if (err.code === "ARCA_AUTH_ERROR" || err.name === "ArcaAuthError") {
      return {
        ok: false,
        error:
          "No se pudo autenticar con ARCA (WSAA). Revisá que el certificado esté asociado al servicio wsfe en ARCA y que la CUIT sea la correcta.",
        detalle: [String(err.message ?? "")],
      };
    }
    if (err.code === "ARCA_VALIDATION_ERROR" || err.name === "ArcaValidationError") {
      return { ok: false, error: `Datos inválidos para ARCA: ${err.message ?? ""}` };
    }
    if (err.code === "ARCA_RESULTADO_INCIERTO") {
      return {
        ok: false,
        error:
          "ARCA no respondió a tiempo y el resultado es incierto. Esperá unos minutos y verificá en el portal de ARCA (Comprobantes en línea) si la factura se emitió antes de reintentar.",
      };
    }
    return { ok: false, error: `Error inesperado al facturar: ${err.message ?? String(e)}` };
  }
}

/** Verificación de conectividad con WSFEv1 (sin certificado válido da error de auth, pero status() no requiere auth) */
export async function feStatus(): Promise<{ ok: boolean; wsfe?: string; wsfex?: string; error?: string }> {
  const check = await feConfigCheck();
  if (!check.ready) return { ok: false, error: `Configuración incompleta: falta ${check.missing.join(", ")}` };
  const cfg = await getArcaConfig();
  try {
    const mod = await import("@ramiidv/arca-facturacion");
    const arca = new mod.ArcaFacturacion({
      cuit: check.cuit,
      cert: cfg.cert,
      key: cfg.key,
      production: check.production,
      timeout: 15000,
    });
    const s = await arca.status();
    return {
      ok: !!(s.wsfe?.ok),
      wsfe: s.wsfe?.ok ? `${s.wsfe.status?.appserver ?? ""} / ${s.wsfe.status?.dbserver ?? ""} / ${s.wsfe.status?.authserver ?? ""}` : "caído",
      wsfex: s.wsfex?.ok ? "OK" : "caído",
    };
  } catch (e) {
    return { ok: false, error: String((e as Error)?.message ?? e) };
  }
}

/** Cuenta (cantidad) de remitos ya facturados — helper para numeración local */
export function nextInvoiceNumber(count: number): string {
  return "F-0001-" + String(count + 1).padStart(4, "0");
}

export type FeCreditReq = {
  items: { descripcion: string; total: number }[];
  receptor: { cuit: string; condicionIva: number; razonSocial?: string };
  /** Comprobante original que se anula */
  original: { cbteTipo: number; ptoVta: number; nro: number };
};

export type FeCreditResult = FeEmitResult;

/**
 * Emite una Nota de Crédito electrónica que anula (totalmente) una factura
 * ya emitida en ARCA. El SDK infiere el tipo de NC de la clase del original
 * (A → NC A, B → NC B, C → NC C).
 */
export async function emitirNotaCreditoElectronica(req: FeCreditReq): Promise<FeCreditResult> {
  const check = await feConfigCheck();
  if (!check.ready) {
    return { ok: false, error: `Falta configurar la facturación electrónica (${check.missing.join(", ")}). Cargala en Super Admin → Facturación ARCA.` };
  }
  const cfg = await getArcaConfig();
  const recCuit = cuitDigits(req.receptor.cuit);
  if (!isValidCuit(recCuit)) {
    return { ok: false, error: "El cliente no tiene un CUIT / CUIL válido cargado en su ficha." };
  }
  const items = req.items.filter((i) => i.total > 0);
  if (items.length === 0) return { ok: false, error: "No hay montos para acreditar." };

  let mod: typeof import("@ramiidv/arca-facturacion");
  try {
    mod = await import("@ramiidv/arca-facturacion");
  } catch (e) {
    return { ok: false, error: "No se pudo cargar el módulo de facturación ARCA.", detalle: [String((e as Error)?.message ?? e)] };
  }
  const { ArcaFacturacion } = mod;

  let arca: InstanceType<typeof ArcaFacturacion>;
  try {
    arca = new ArcaFacturacion({ cuit: check.cuit, cert: cfg.cert, key: cfg.key, production: check.production, timeout: 20000 });
  } catch (e) {
    return { ok: false, error: `El certificado o la clave de ARCA no son válidos: ${String((e as Error)?.message ?? e)}` };
  }

  const lineItems = items.map((i) => ({ total: Math.round(i.total * 100) / 100, iva: mod.IvaTipo.IVA_21 }));

  try {
    const r = await arca.notaCredito({
      ptoVta: check.ptoVta,
      docTipo: mod.DocTipo.CUIT,
      docNro: Number(recCuit),
      condicionIva: req.receptor.condicionIva,
      items: lineItems,
      comprobanteOriginal: { tipo: req.original.cbteTipo, ptoVta: req.original.ptoVta, nro: req.original.nro },
    });
    const qrUrl = arca.urlQR(r);
    const imp = r.importes;
    const tf = imp.transparenciaFiscal;
    return {
      ok: true,
      cae: r.cae,
      caeVencimiento: r.caeVencimiento ?? null,
      cbteTipo: r.cbteTipo,
      cbteNro: r.cbteNro,
      ptoVta: r.ptoVta,
      qrUrl,
      neto: imp.neto,
      iva: imp.iva,
      total: imp.total,
      transpIva: tf?.ivaContenido ?? null,
      transpOtros: tf?.otrosImpuestosNacionalesIndirectos ?? null,
    };
  } catch (e) {
    const err = e as {
      name?: string; code?: string; message?: string;
      observaciones?: { code?: number | string; msg?: string; message?: string }[];
      errors?: { code?: number | string; msg?: string }[];
    };
    if (err.code === "ARCA_RECHAZO" || err.name === "ArcaRechazoError") {
      const obs = (err.observaciones ?? []).map((o) => `${o.code ?? ""} ${o.msg ?? o.message ?? ""}`.trim()).filter(Boolean);
      return { ok: false, error: "ARCA rechazó la nota de crédito. Verificá que la factura original siga vigente y volvé a intentar.", detalle: obs };
    }
    if (err.code === "ARCA_WSFE_ERROR" || err.name === "ArcaWSFEError") {
      const es = (err.errors ?? []).map((o) => `${o.code ?? ""} ${o.msg ?? ""}`.trim()).filter(Boolean);
      return { ok: false, error: "ARCA devolvió un error al procesar la nota de crédito.", detalle: es };
    }
    if (err.code === "ARCA_AUTH_ERROR" || err.name === "ArcaAuthError") {
      return {
        ok: false,
        error: "No se pudo autenticar con ARCA (WSAA). Revisá que el certificado esté asociado al servicio wsfe y que la CUIT sea la correcta.",
        detalle: [String(err.message ?? "")],
      };
    }
    if (err.code === "ARCA_VALIDATION_ERROR" || err.name === "ArcaValidationError") {
      return { ok: false, error: `Datos inválidos para ARCA: ${err.message ?? ""}` };
    }
    if (err.code === "ARCA_RESULTADO_INCIERTO") {
      return { ok: false, error: "ARCA no respondió a tiempo y el resultado es incierto. Verificá en el portal de ARCA antes de reintentar." };
    }
    return { ok: false, error: `Error inesperado al emitir la nota de crédito: ${err.message ?? String(e)}` };
  }
}

/** ¿Está configurada la facturación electrónica? (para la UI) */
export async function feReadyInfo(): Promise<{ ready: boolean; missing: string[] }> {
  const c = await feConfigCheck();
  return { ready: c.ready, missing: c.missing };
}
