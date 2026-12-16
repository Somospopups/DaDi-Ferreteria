"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { getDb } from "../db";
import { getSession } from "../auth";
import { loadPanelUser, isStaffKind, parsePerms, FUNC_KEYS, PRESETS, type StaffKind } from "../panel";

/**
 * v28 — Gestión de usuarios del equipo (solo el DUEÑO).
 *
 * - Crea cuentas de tipo administrativo / caja / vendedor.
 * - Cada tipo arranca con sus funciones predeterminadas y el dueño puede
 *   tildar o destildar funciones por persona.
 * - También permite editar, cambiar la clave y eliminar (con protecciones).
 */

export type UserResult = { ok: boolean; error?: string; id?: number };

async function ownerGuard() {
  const session = await getSession();
  if (!session) return null;
  const user = await loadPanelUser(session);
  return user && user.owner ? user : null;
}

/** Rol de tabla (`role`) que corresponde a cada tipo de usuario del panel. */
function roleForKind(kind: StaffKind): "admin" | "vendor" {
  return kind === "vendedor" ? "vendor" : "admin";
}

/**
 * Funciones tildadas en el formulario. Devuelve null si el formulario NO trae
 * el marcador `perms_present` (para no pisar lo que ya estaba guardado).
 */
function readPerms(formData: FormData): string[] | null {
  if (!formData.has("perms_present")) return null;
  const raw = formData.getAll("perms").map(String);
  const perms = raw.filter((k) => (FUNC_KEYS as string[]).includes(k));
  return Array.from(new Set(perms));
}

export async function createStaffUserAction(formData: FormData): Promise<UserResult> {
  const owner = await ownerGuard();
  if (!owner) return { ok: false, error: "Solo el dueño puede crear usuarios." };

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const kindRaw = String(formData.get("kind") ?? "");
  const kind: StaffKind = isStaffKind(kindRaw) ? kindRaw : "vendedor";

  if (name.length < 2) return { ok: false, error: "Ingresá el nombre del usuario." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Correo inválido." };
  if (password.length < 6) return { ok: false, error: "La contraseña debe tener al menos 6 caracteres." };

  const db = await getDb();
  if (await db.get("SELECT id FROM users WHERE email = ?", email)) {
    return { ok: false, error: "Ya existe un usuario con ese correo." };
  }

  // sin tildes explícitas, arranca con las funciones predeterminadas de su tipo
  const perms = readPerms(formData) ?? [...PRESETS[kind]];
  const role = roleForKind(kind);

  await db.run(
    "INSERT INTO users (name, email, password_hash, role, staff_kind, perms, is_owner) VALUES (?,?,?,?,?,?,0)",
    name, email, bcrypt.hashSync(password, 10), role, kind, JSON.stringify(perms)
  );
  revalidatePath("/admin/customers");
  return { ok: true };
}

export async function updateStaffUserAction(formData: FormData): Promise<UserResult> {
  const owner = await ownerGuard();
  if (!owner) return { ok: false, error: "Solo el dueño puede editar usuarios." };

  const id = Number(formData.get("id") ?? 0);
  const db = await getDb();
  const current = (await db.get("SELECT id, name, email, role, is_owner, staff_kind, perms FROM users WHERE id = ?", id)) as
    | { id: number; name: string; email: string; role: string; is_owner: number; staff_kind: string | null; perms: string | null }
    | undefined;
  if (!current) return { ok: false, error: "El usuario no existe." };
  if (current.role !== "admin" && current.role !== "vendor") return { ok: false, error: "Ese usuario no es del equipo del panel." };

  const name = String(formData.get("name") ?? "").trim();
  const kindRaw = String(formData.get("kind") ?? "");
  const kind: StaffKind = isStaffKind(kindRaw) ? kindRaw : (current.staff_kind as StaffKind) || "administrativo";
  const password = String(formData.get("password") ?? "");

  if (name.length < 2) return { ok: false, error: "Ingresá el nombre del usuario." };
  if (password && password.length < 6) return { ok: false, error: "La contraseña nueva debe tener al menos 6 caracteres." };

  const isOwner = Number(current.is_owner) === 1;

  // El dueño no se puede "degradar": mantiene acceso total y su tipo no cambia.
  const nextKind = isOwner ? "administrativo" : kind;
  const nextRole = isOwner ? "admin" : roleForKind(kind);
  const sent = readPerms(formData);
  const perms = isOwner
    ? JSON.stringify(FUNC_KEYS)
    : JSON.stringify(sent ?? parsePerms(current.perms) ?? [...PRESETS[kind]]);

  if (password) {
    await db.run(
      "UPDATE users SET name = ?, staff_kind = ?, role = ?, perms = ?, password_hash = ? WHERE id = ?",
      name, nextKind, nextRole, perms, bcrypt.hashSync(password, 10), id
    );
  } else {
    await db.run(
      "UPDATE users SET name = ?, staff_kind = ?, role = ?, perms = ? WHERE id = ?",
      name, nextKind, nextRole, perms, id
    );
  }
  revalidatePath("/admin/customers");
  revalidatePath("/admin", "layout");
  return { ok: true, id };
}

export async function deleteStaffUserAction(id: number): Promise<UserResult> {
  const owner = await ownerGuard();
  if (!owner) return { ok: false, error: "Solo el dueño puede eliminar usuarios." };

  const db = await getDb();
  const u = (await db.get("SELECT id, role, is_owner FROM users WHERE id = ?", id)) as
    | { id: number; role: string; is_owner: number }
    | undefined;
  if (!u) return { ok: false, error: "El usuario no existe." };
  if (Number(u.is_owner) === 1) return { ok: false, error: "El dueño no se puede eliminar." };
  if (u.id === owner.uid) return { ok: false, error: "No te podés eliminar a vos mismo." };
  if (u.role !== "admin" && u.role !== "vendor") return { ok: false, error: "Ese usuario no es del equipo del panel." };

  const stores = (await db.get("SELECT COUNT(*) AS c FROM stores WHERE owner_user_id = ?", id)) as { c: number };
  if (Number(stores.c) > 0) {
    return {
      ok: false,
      error: "Este usuario es responsable de una tienda. Pasale la tienda a otro usuario antes de eliminarlo.",
    };
  }

  await db.run("DELETE FROM users WHERE id = ?", id);
  revalidatePath("/admin/customers");
  return { ok: true };
}

/** Cuenta cuántos dueños hay (para no dejar el sistema sin dueño). */
export async function countOwners(): Promise<number> {
  const db = await getDb();
  const r = (await db.get("SELECT COUNT(*) AS c FROM users WHERE is_owner = 1")) as { c: number };
  return Number(r.c);
}

export { parsePerms };
