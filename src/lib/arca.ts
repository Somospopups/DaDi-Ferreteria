import "server-only";
import { getArcaConfig } from "./settings";
import { cuitDigits, isValidCuit } from "./cuit";
export { cuitDigits, isValidCuit, formatCuit } from "./cuit";


/**
 * Conexión con ARCA (ex AFIP) para autocompletar los datos de un cliente
 * a partir de su CUIT / CUIL.
 *
 * Dos caminos:
 *  1) Proveedor arca.api.com.ar (requiere API key gratuita, se configura en /admin/control).
 *     Devuelve razón social / nombre y domicilio fiscal (padrón constancia / A13).
 *  2) Padrón público de ARCA (sin clave): GET soa.afip.gob.ar/sr-padron/v2/persona/{cuit}.
 *     Se intenta si no hay API key configurada. Puede no estar disponible según el día.
 *
 * Además, SIEMPRE se valida el dígito verificador del CUIT localmente (sin internet).
 */

export type ArcaPerson = {
  cuit: string;
  name: string;
  address?: string;
  city?: string;
  province?: string;
  zip?: string;
  condicion?: string;
  /** Condición frente al IVA para facturar (1 RI, 4 Exento, 5 CF, 6 Monotributo...) */
  condicionIva?: number;
  tipoPersona?: string;
};

export type ArcaLookup =
  | { ok: true; found: true; person: ArcaPerson; source: "sdk" | "proveedor" | "padron" }
  | { ok: true; found: false; error: string }
  | { ok: false; error: string };

type ProviderData = {
  found?: boolean;
  reason?: string;
  error?: string;
  data?: {
    cuit?: number | string;
    tipoPersona?: string;
    estadoClave?: string;
    datosGenerales?: {
      razonSocial?: string;
      nombre?: string;
      apellido?: string;
      domicilioFiscal?: {
        direccion?: string;
        localidad?: string;
        codPostal?: string;
        descripcionProvincia?: string;
      };
    };
    datosMonotributo?: unknown;
    datosRegimenGeneral?: { impuesto?: unknown[] };
  };
};

function condicionFromProvider(d: ProviderData["data"]): string | undefined {
  if (!d) return undefined;
  let c: string | undefined;
  if (d.datosMonotributo) c = "Monotributista";
  else if (d.datosRegimenGeneral) c = "Responsable Inscripto";
  if (d.estadoClave && !/ACTIVO/i.test(d.estadoClave)) {
    c = (c ? c + " · " : "") + `Estado ARCA: ${d.estadoClave}`;
  }
  return c;
}

async function lookupViaProvider(cuit: string, apiKey: string, representada: string, env: string): Promise<ArcaLookup> {
  const res = await fetch("https://arca.api.com.ar/api/padron/constancia", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ environment: env, representada, cuit }),
    signal: AbortSignal.timeout(9000),
  });

  let body: ProviderData | null = null;
  try {
    body = (await res.json()) as ProviderData;
  } catch {
    // respuesta sin JSON
  }

  if (res.status === 401 || res.status === 403) {
    return { ok: false, error: "La clave de ARCA fue rechazada. Revisá la API key en Super Admin → Conexión ARCA." };
  }
  if (!res.ok) {
    const detail = body?.error ?? body?.reason ?? `HTTP ${res.status}`;
    return { ok: false, error: `El servicio de ARCA respondió con un error (${detail}). Probá de nuevo en unos minutos.` };
  }
  if (!body?.found || !body.data) {
    return { ok: true, found: false, error: body?.reason ?? "Ese CUIT no aparece en el padrón de ARCA." };
  }

  const g = body.data.datosGenerales ?? {};
  const name = (g.razonSocial || [g.apellido, g.nombre].filter(Boolean).join(" ") || "").trim();
  const dom = g.domicilioFiscal ?? {};
  if (!name) return { ok: true, found: false, error: "ARCA devolvió el CUIT pero sin nombre ni razón social." };

  return {
    ok: true,
    found: true,
    source: "proveedor",
    person: {
      cuit,
      name,
      address: dom.direccion || undefined,
      city: dom.localidad || undefined,
      province: dom.descripcionProvincia || undefined,
      zip: dom.codPostal || undefined,
      condicion: condicionFromProvider(body.data),
      tipoPersona: body.data.tipoPersona,
    },
  };
}

type PadronPersona = {
  persona?: {
    razonSocial?: string;
    apellido?: string;
    nombre?: string;
    estadoClave?: string;
    domicilio?: { direccion?: string; localidad?: string; codPostal?: string; descripcionProvincia?: string; tipoDomicilio?: string }[];
  };
};

async function lookupViaPadronPublico(cuit: string): Promise<ArcaLookup | null> {
  try {
    const res = await fetch(`https://soa.afip.gob.ar/sr-padron/v2/persona/${cuit}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null; // servicio caído o inexistente: se informa como "no configurado"
    const j = (await res.json()) as PadronPersona;
    const p = j?.persona;
    const name = (p?.razonSocial || [p?.apellido, p?.nombre].filter(Boolean).join(" ") || "").trim();
    if (!name) return { ok: true, found: false, error: "Ese CUIT no aparece en el padrón de ARCA." };
    const dom =
      (p?.domicilio ?? []).find((d) => /FISCAL/i.test(d?.tipoDomicilio ?? "")) ?? (p?.domicilio ?? [])[0] ?? {};
    return {
      ok: true,
      found: true,
      source: "padron",
      person: {
        cuit,
        name,
        address: dom.direccion || undefined,
        city: dom.localidad || undefined,
        province: dom.descripcionProvincia || undefined,
        zip: dom.codPostal || undefined,
      },
    };
  } catch {
    return null;
  }
}

const NOT_CONNECTED =
  "La conexión con ARCA todavía no está configurada. Entrá a Super Admin → Conexión ARCA y cargá el certificado (para padrón y facturación) o la clave gratuita de arca.api.com.ar; después volvé a probar.";

/**
 * Padrón real por web services (@ramiidv/arca-padron): constancia de
 * inscripción → nombre/razón social, domicilio fiscal y condición frente al IVA.
 * Requiere el certificado configurado (mismo que se usa para facturar).
 */
async function lookupViaSdk(cuit: string): Promise<ArcaLookup | null> {
  const cfg = await getArcaConfig();
  const emisorCuit = cuitDigits(cfg.cuit);
  if (!cfg.cert.trim() || !cfg.key.trim() || !isValidCuit(emisorCuit)) return null;

  try {
    const { ArcaPadron, condicionIvaDesdePadron } = await import("@ramiidv/arca-padron");
    const padron = new ArcaPadron({
      cuit: emisorCuit,
      cert: cfg.cert,
      key: cfg.key,
      production: cfg.env === "produccion",
      timeout: 15000,
    });

    let persona;
    try {
      persona = await padron.getConstanciaInscripcion(cuit);
    } catch (e) {
      const pe = e as { name?: string; code?: string; reason?: string; message?: string };
      if (pe.name === "ArcaPadronServiceError" || pe.code === "ARCA_PADRON_SERVICE" || pe.reason === "inexistente") {
        return { ok: true, found: false, error: "Ese CUIT no aparece en el padrón de ARCA." };
      }
      throw e;
    }

    const name = (persona.razonSocial || [persona.apellido, persona.nombre].filter(Boolean).join(" ") || "").trim();
    if (!name) return { ok: true, found: false, error: "ARCA devolvió el CUIT pero sin nombre ni razón social." };

    const dom = persona.domicilioFiscal ?? {};
    const { condicionIva } = condicionIvaDesdePadron(persona);

    let condicion: string | undefined;
    if (condicionIva === 1) condicion = "Responsable Inscripto";
    else if (condicionIva === 6) condicion = "Monotributista";
    else if (condicionIva === 4) condicion = "Exento";
    else if (condicionIva === 15) condicion = "IVA No Alcanzado";
    if (persona.estadoClave && !/ACTIVO/i.test(persona.estadoClave)) {
      condicion = (condicion ? condicion + " · " : "") + `Estado ARCA: ${persona.estadoClave}`;
    }

    return {
      ok: true,
      found: true,
      source: "sdk",
      person: {
        cuit,
        name,
        address: dom.direccion || undefined,
        city: dom.localidad || undefined,
        province: dom.descripcionProvincia || undefined,
        zip: dom.codPostal || undefined,
        condicion,
        condicionIva: condicionIva ?? undefined,
        tipoPersona: persona.tipoPersona,
      },
    };
  } catch (e) {
    const err = e as { name?: string; code?: string; message?: string; retryable?: boolean };
    if (err.code === "ARCA_AUTH_ERROR" || err.name === "ArcaAuthError") {
      // El certificado está cargado pero WSAA no dio ticket (asociación del servicio, CUIT o red)
      return {
        ok: false,
        error:
          "No se pudo autenticar con ARCA (WSAA) para consultar el padrón. Revisá que el certificado esté asociado al servicio ws_sr_constancia_inscripcion y que el CUIT sea el correcto. " +
          (err.retryable ? "(Parece un problema momentáneo: probá de nuevo en unos minutos.)" : ""),
      };
    }
    if (err.code === "ARCA_VALIDATION_ERROR") {
      return { ok: false, error: `El certificado o la config de ARCA no son válidos: ${err.message ?? ""}` };
    }
    return null; // otro error: se intenta el otro camino
  }
}

export async function lookupCuit(raw: string): Promise<ArcaLookup> {
  const digits = cuitDigits(raw);
  if (digits.length !== 11) {
    return { ok: true, found: false, error: "El CUIT / CUIL debe tener 11 números (ej: 20-12345678-9)." };
  }
  if (!isValidCuit(digits)) {
    return { ok: true, found: false, error: "Ese número no es un CUIT / CUIL válido: no coincide el dígito verificador." };
  }

  const cfg = await getArcaConfig();

  // 1) padrón real por web services (si hay certificado cargado)
  const viaSdk = await lookupViaSdk(digits);
  if (viaSdk && (viaSdk.ok === false || viaSdk.found)) return viaSdk;
  if (viaSdk && viaSdk.ok && !viaSdk.found && viaSdk.error.includes("no aparece")) return viaSdk;

  // 2) proveedor con API key
  if (cfg.apiKey) {
    if (!cfg.representada || !isValidCuit(cuitDigits(cfg.representada))) {
      return {
        ok: false,
        error: "Falta el CUIT que consulta (representada) en Super Admin → Conexión ARCA.",
      };
    }
    try {
      return await lookupViaProvider(digits, cfg.apiKey, cuitDigits(cfg.representada), cfg.env);
    } catch {
      return { ok: false, error: "No se pudo conectar con el servicio de ARCA. Revisá la conexión a internet y probá de nuevo." };
    }
  }

  const viaPadron = await lookupViaPadronPublico(digits);
  if (viaPadron) return viaPadron;

  return { ok: false, error: NOT_CONNECTED };
}
