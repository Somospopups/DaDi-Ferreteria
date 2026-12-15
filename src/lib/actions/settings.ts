"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "../auth";
import { FEATURE_KEYS, setFeature, type FeatureKey } from "../settings";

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
