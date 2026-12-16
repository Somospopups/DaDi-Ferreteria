"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "../auth";
import { loadPanelUser } from "../panel";
import { FEATURE_KEYS, setFeature, setSetting, type FeatureKey } from "../settings";
import { cuitDigits, isValidCuit, formatCuit } from "../arca";

export type ToggleResult = { ok: boolean; error?: string };

/** v28: el Super Admin (interruptores y ARCA) es exclusivo del DUEÑO. */
async function ownerGuard() {
  const session = await getSession();
  if (!session) return null;
  const user = await loadPanelUser(session);
  return user && user.owner ? user : null;
}

/** Solo el rol admin (dueño) puede tocar los interruptores */
export async function setFeatureAction(key: string, on: boolean): Promise<ToggleResult> {
  const session = await ownerGuard();
  if (!session) return { ok: false, error: "No autorizado." };
  if (!(FEATURE_KEYS as string[]).includes(key)) return { ok: false, error: "Interruptor desconocido." };

  await setFeature(key as FeatureKey, on);

  // refrescar las pantallas afectadas
  revalidatePath("/admin/control");
  revalidatePath("/");
  revalidatePath("/productos");
  revalidatePath("/checkout");
  revalidatePath("/carrito");
  revalidatePath("/vender");
  revalidatePath("/cuenta/registro");
  revalidatePath("/presupuestos");
  revalidatePath("/productos/[slug]", "page");

  return { ok: true };
}

/** Guardar la conexión con ARCA (solo admin). La API key no se devuelve nunca al cliente. */
export async function saveArcaConfigAction(input: {
  apiKey: string;
  representada: string;
  env: string;
  clearKey?: boolean;
}): Promise<ToggleResult> {
  const session = await ownerGuard();
  if (!session) return { ok: false, error: "No autorizado." };

  const apiKey = (input.apiKey ?? "").trim();
  const rep = cuitDigits(input.representada ?? "");
  const env = input.env === "homologacion" ? "homologacion" : "produccion";

  if (rep && !isValidCuit(rep)) return { ok: false, error: "El CUIT que consulta (representada) no es válido." };
  if (apiKey && apiKey.length < 12) return { ok: false, error: "La API key parece incompleta." };

  // Clave vacía = conservar la guardada; clearKey = borrarla
  if (input.clearKey) await setSetting("arca_api_key", "");
  else if (apiKey) await setSetting("arca_api_key", apiKey);

  await setSetting("arca_representada", rep ? formatCuit(rep) : "");
  await setSetting("arca_env", env);
  revalidatePath("/admin/control");
  return { ok: true };
}

/** Guardar la facturación electrónica: CUIT emisora, certificado, clave, punto de venta y ambiente (solo admin) */
export async function saveFeConfigAction(input: {
  cuit: string;
  cert: string;
  key: string;
  ptoVta: string;
  emisorCond: string;
  env: string;
  clearCert?: boolean;
}): Promise<ToggleResult> {
  const session = await ownerGuard();
  if (!session) return { ok: false, error: "No autorizado." };

  const cuit = cuitDigits(input.cuit ?? "");
  const ptoVta = String(input.ptoVta ?? "").trim();
  const emisorCond = input.emisorCond === "6" ? "6" : "1";
  const env = input.env === "homologacion" ? "homologacion" : "produccion";
  const cert = (input.cert ?? "").trim();
  const key = (input.key ?? "").trim();

  if (cuit && !isValidCuit(cuit)) return { ok: false, error: "El CUIT de DA-DI no es válido (revisá el dígito verificador)." };
  if (ptoVta) {
    const n = Number(ptoVta);
    if (!Number.isInteger(n) || n < 1 || n > 99999) return { ok: false, error: "El punto de venta debe ser un número entero entre 1 y 99999." };
  }
  if (cert && !cert.includes("BEGIN CERTIFICATE")) return { ok: false, error: "El certificado debe ser el archivo .crt / .pem (empieza con -----BEGIN CERTIFICATE-----)." };
  if (key && !/BEGIN (RSA |EC )?PRIVATE KEY/.test(key)) return { ok: false, error: "La clave privada debe ser el archivo .key (empieza con -----BEGIN PRIVATE KEY----- o -----BEGIN RSA PRIVATE KEY-----)." };

  if (input.clearCert) {
    await setSetting("arca_cert", "");
    await setSetting("arca_key", "");
  } else {
    if (cert) await setSetting("arca_cert", cert);
    if (key) await setSetting("arca_key", key);
  }

  await setSetting("arca_cuit", cuit ? formatCuit(cuit) : "");
  await setSetting("arca_pto_vta", ptoVta);
  await setSetting("arca_emisor_cond", emisorCond);
  await setSetting("arca_env", env);
  revalidatePath("/admin/control");
  return { ok: true };
}
