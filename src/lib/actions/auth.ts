"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { getDb } from "../db";
import { createSessionCookie, destroySession, getSession } from "../auth";
import type { Role } from "../session";
import { homeFromRow } from "../panel";
import { isFeatureOn } from "../settings";

type UserRow = { id: number; name: string; email: string; password_hash: string; role: Role };

export type AuthState = { error?: string; email?: string } | undefined;

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const remember = formData.get("remember") === "on";
  const next = String(formData.get("next") ?? "");
  const audience = String(formData.get("audience") ?? "panel"); // 'panel' (admin login) or 'tienda'

  if (!email || !password) return { error: "Ingresá tu correo y contraseña.", email };

  const db = await getDb();
  const user = await db.get("SELECT * FROM users WHERE email = ?", email) as UserRow | undefined;
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return { error: "Credenciales inválidas. Verificá tu correo y contraseña.", email };
  }

  let storeId: number | null = null;
  if (user.role === "vendor") {
    const store = await db.get("SELECT id FROM stores WHERE owner_user_id = ? ORDER BY id LIMIT 1", user.id) as { id: number } | undefined;
    storeId = store?.id ?? null;
  }

  // v28: la pantalla inicial del panel depende del dueño y de las funciones tildadas
  let panelHome = "/admin";
  if (user.role === "admin" || user.role === "vendor") {
    const staff = await db.get("SELECT role, is_owner, staff_kind, perms FROM users WHERE id = ?", user.id) as
      | { role: string; is_owner: number | null; staff_kind: string | null; perms: string | null }
      | undefined;
    if (staff) panelHome = homeFromRow(staff);
  }

  await createSessionCookie(
    { uid: user.id, name: user.name, email: user.email, role: user.role, storeId },
    remember
  );

  if (audience === "panel") {
    if (user.role === "buyer") {
      redirect(next && next.startsWith("/") ? next : "/cuenta");
    }
    redirect(panelHome);
  }
  redirect(next && next.startsWith("/") ? next : "/cuenta");
}

export async function registerAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!(await isFeatureOn("registro_clientes"))) {
    return { error: "El registro de cuentas nuevas está pausado. Escribinos por WhatsApp y te creamos la cuenta." };
  }
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const password2 = String(formData.get("password2") ?? "");
  const next = String(formData.get("next") ?? "");

  if (name.length < 2) return { error: "Ingresá tu nombre completo." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Ingresá un correo electrónico válido." };
  if (password.length < 6) return { error: "La contraseña debe tener al menos 6 caracteres." };
  if (password !== password2) return { error: "Las contraseñas no coinciden." };

  const db = await getDb();
  const exists = await db.get("SELECT id FROM users WHERE email = ?", email);
  if (exists) return { error: "Ya existe una cuenta con ese correo. Probá iniciar sesión." };

  const hash = bcrypt.hashSync(password, 10);
  const id = (await db.run("INSERT INTO users (name, email, password_hash, role, phone) VALUES (?,?,?,?,?)", name, email, hash, "buyer", phone || null)).lastInsertRowid as number;

  await createSessionCookie({ uid: id, name, email, role: "buyer", storeId: null }, true);
  redirect(next && next.startsWith("/") ? next : "/cuenta");
}

export type GuestUpgradeResult = { ok: true } | { ok: false; error: string };

/** Convierte el perfil creado en el checkout en una cuenta completa, reutilizando nombre y email. */
export async function completeGuestRegistrationAction(password: string, password2: string): Promise<GuestUpgradeResult> {
  if (!(await isFeatureOn("registro_clientes"))) {
    return { ok: false, error: "El registro de cuentas nuevas está pausado por ahora." };
  }
  const session = await getSession();
  if (!session || !session.isGuest) {
    return { ok: false, error: "No hay una compra pendiente de registrar." };
  }
  if (password.length < 6) return { ok: false, error: "La contraseña debe tener al menos 6 caracteres." };
  if (password !== password2) return { ok: false, error: "Las contraseñas no coinciden." };

  const db = await getDb();
  const user = await db.get("SELECT is_guest FROM users WHERE id = ?", session.uid) as { is_guest: number } | undefined;
  if (!user || user.is_guest !== 1) {
    return { ok: false, error: "Esta cuenta ya está registrada. Ingresá con tu contraseña." };
  }

  const hash = bcrypt.hashSync(password, 10);
  await db.run("UPDATE users SET password_hash = ?, is_guest = 0 WHERE id = ? AND is_guest = 1", hash, session.uid);
  await createSessionCookie(
    { uid: session.uid, name: session.name, email: session.email, role: "buyer", storeId: null, isGuest: false },
    true
  );
  return { ok: true };
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}
