import { getSession } from "./auth";
import { loadPanelUser, can, type PanelUser, type FuncKey } from "./panel";

/**
 * Guards para server actions y route handlers (v28).
 * Leen el usuario fresco de la base: rol, dueño y funciones.
 */

/** Usuario del panel (admin/vendor) o null. */
export async function staffUser(): Promise<PanelUser | null> {
  const s = await getSession();
  if (!s) return null;
  return loadPanelUser(s);
}

/** Usuario del panel con la función pedida (el dueño siempre pasa). */
export async function staffWith(f: FuncKey): Promise<PanelUser | null> {
  const u = await staffUser();
  if (!u) return null;
  return can(u, f) ? u : null;
}

/** Usuario del panel con AL MENOS UNA de las funciones pedidas. */
export async function staffWithAny(funcs: FuncKey[]): Promise<PanelUser | null> {
  const u = await staffUser();
  if (!u) return null;
  return u.owner || funcs.some((f) => u.perms.includes(f)) ? u : null;
}

/** Solo el DUEÑO (acceso total: usuarios y Super Admin). */
export async function ownerUser(): Promise<PanelUser | null> {
  const u = await staffUser();
  return u && u.owner ? u : null;
}
