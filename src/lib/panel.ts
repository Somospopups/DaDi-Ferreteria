import { cache } from "react";
import { getDb } from "./db";
import type { Role, SessionPayload } from "./session";
import {
  type StaffKind,
  type FuncKey,
  type PanelUser,
  FUNCS,
  FUNC_KEYS,
  KIND_LABEL,
  KIND_DESC,
  PRESETS,
  FUNC_PATH,
  isStaffKind,
  parsePerms,
  homeFor,
  homeFromRow,
  resolveStaff,
} from "./panel-shared";

/**
 * v28 — Perfil Dueño y funciones del equipo (lado servidor).
 *
 * - El DUEÑO (is_owner = 1) tiene acceso a absolutamente todo: es el único que
 *   gestiona usuarios y el Super Admin (interruptores de la tienda y ARCA).
 * - El resto del equipo entra al panel según su TIPO (administrativo, caja,
 *   vendedor) que trae funciones predeterminadas, y el dueño puede tildar o
 *   destildar funciones por persona.
 *
 * Los permisos se leen SIEMPRE frescos de la base (no del token de sesión),
 * así un cambio hecho por el dueño aplica en la próxima pantalla que abra
 * la persona, sin volver a iniciar sesión.
 */

export {
  type StaffKind,
  type FuncKey,
  type PanelUser,
  FUNCS,
  FUNC_KEYS,
  KIND_LABEL,
  KIND_DESC,
  PRESETS,
  FUNC_PATH,
  isStaffKind,
  parsePerms,
  homeFor,
  homeFromRow,
  resolveStaff,
};

const STAFF_ROLES = new Set(["admin", "vendor"]);

/**
 * Carga el usuario del panel desde la base (rol, dueño y funciones frescos).
 * Devuelve null si no es staff o si la cuenta ya no existe.
 */
const loadPanelUserByUid = cache(async function loadPanelUserByUid(uid: number): Promise<PanelUser | null> {
  const db = await getDb();
  const row = (await db.get(
    "SELECT id, name, email, role, is_owner, staff_kind, perms FROM users WHERE id = ?",
    uid
  )) as
    | { id: number; name: string; email: string; role: string; is_owner: number | null; staff_kind: string | null; perms: string | null }
    | undefined;
  if (!row || !STAFF_ROLES.has(row.role)) return null;

  const { owner, kind, perms } = resolveStaff(row);

  // Contexto de tienda para el panel.
  // - Modo single-store (MVP): si no hay tienda asignada al usuario, se usa la única tienda del negocio.
  // - Compatibilidad: si el vendedor tiene tienda asignada por owner_user_id, se respeta.
  let storeId: number | null = null;
  if (row.role === "vendor" && !owner) {
    const st = (await db.get("SELECT id FROM stores WHERE owner_user_id = ? ORDER BY id LIMIT 1", row.id)) as
      | { id: number }
      | undefined;
    storeId = st?.id ?? null;
  }
  if (storeId == null) {
    const fallback = (await db.get("SELECT id FROM stores WHERE active = 1 ORDER BY id LIMIT 1")) as
      | { id: number }
      | undefined;
    storeId = fallback?.id ?? null;
  }

  return {
    uid: row.id,
    name: row.name,
    email: row.email,
    role: row.role as Role,
    storeId,
    owner,
    kind,
    perms,
  };
});

/**
 * v34: el mismo usuario del panel se lee UNA vez por request (la página y su layout
 * lo piden por separado). Se cachea por uid: el objeto `session` cambia en cada llamada.
 */
export async function loadPanelUser(session: SessionPayload): Promise<PanelUser | null> {
  return loadPanelUserByUid(session.uid);
}

/** ¿Este usuario del panel puede usar la función? El dueño puede todo. */
export function can(user: { owner: boolean; perms: FuncKey[] } | null | undefined, f: FuncKey): boolean {
  if (!user) return false;
  return user.owner || user.perms.includes(f);
}
