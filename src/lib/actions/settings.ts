"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "../auth";
import { FEATURE_KEYS, setFeature, setSetting, type FeatureKey } from "../settings";
import { cuitDigits, isValidCuit, formatCuit } from "../arca";

export type ToggleResult = { ok: boolean; error?: string };

/** Solo el rol admin (dueño) puede tocar los interruptores */
export async function setFeatureAction(key: string, on: boolean): Promise<ToggleResult> {
  const session = await getSession();
  if (!session || session.role !== "admin") return { ok: false, error: "No autorizado." };
  if (!(FEATURE_KEYS as string[]).includes(key)) return { ok: false, error: "Interruptor desconocido." };

  setFeature(key as FeatureKey, on);

  // refrescar las pantallas afectadas
  revalidatePath("/admin/control");
  revalidatePath("/");
  revalidatePath("/productos");
  revalidatePath("/checkout");
  revalidatePath("/carrito");
  revalidatePath("/vender");
  revalidatePath("/cuenta/registro");
  revalidatePath("/presupuestos");
  revalidatePath("/tiendas");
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
  const session = await getSession();
  if (!session || session.role !== "admin") return { ok: false, error: "No autorizado." };

  const apiKey = (input.apiKey ?? "").trim();
  const rep = cuitDigits(input.representada ?? "");
  const env = input.env === "homologacion" ? "homologacion" : "produccion";

  if (rep && !isValidCuit(rep)) return { ok: false, error: "El CUIT que consulta (representada) no es válido." };
  if (apiKey && apiKey.length < 12) return { ok: false, error: "La API key parece incompleta." };

  // Clave vacía = conservar la guardada; clearKey = borrarla
  if (input.clearKey) setSetting("arca_api_key", "");
  else if (apiKey) setSetting("arca_api_key", apiKey);

  setSetting("arca_representada", rep ? formatCuit(rep) : "");
  setSetting("arca_env", env);
  revalidatePath("/admin/control");
  return { ok: true };
}
