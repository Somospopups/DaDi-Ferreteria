"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "../db";
import { getSession } from "../auth";

export type CrmResult = { ok: boolean; error?: string; id?: number };

async function adminGuard() {
  const session = await getSession();
  if (!session || session.role !== "admin") return null;
  return session;
}

function refresh(userId?: number) {
  revalidatePath("/admin/clientes");
  if (userId) revalidatePath(`/admin/clientes/${userId}`);
}

export type CustomerData = {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  province: string;
  zip: string;
  cuit: string;
};

/** Crear o editar la ficha de un cliente (admin) */
export async function saveCustomerAction(data: CustomerData): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };

  const name = (data.name ?? "").trim();
  const email = (data.email ?? "").trim().toLowerCase();
  if (name.length < 2) return { ok: false, error: "Ingresá el nombre del cliente." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Ingresá un correo válido." };

  const db = getDb();
  const clean = (v: string | undefined | null) => (v ?? "").trim() || null;

  if (data.id > 0) {
    const exists = db.prepare("SELECT id FROM users WHERE id = ?").get(data.id) as { id: number } | undefined;
    if (!exists) return { ok: false, error: "El cliente no existe." };
    const dup = db.prepare("SELECT id FROM users WHERE email = ? AND id != ?").get(email, data.id);
    if (dup) return { ok: false, error: "Ya hay otro cliente con ese correo." };
    db.prepare(
      "UPDATE users SET name = ?, email = ?, phone = ?, address = ?, city = ?, province = ?, zip = ?, cuit = ? WHERE id = ?"
    ).run(name, email, clean(data.phone), clean(data.address), clean(data.city), clean(data.province), clean(data.zip), clean(data.cuit), data.id);
    refresh(data.id);
    return { ok: true, id: data.id };
  }

  // Nuevo cliente: se crea como comprador con una contraseña temporal
  const dup = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (dup) return { ok: false, error: "Ya existe una cuenta con ese correo." };
  const bcrypt = (await import("bcryptjs")).default;
  const temp = "dadi" + Math.floor(1000 + Math.random() * 9000);
  const id = db
    .prepare(
      "INSERT INTO users (name, email, password_hash, role, phone, address, city, province, zip, cuit) VALUES (?,?,?,?,?,?,?,?,?,?)"
    )
    .run(name, email, bcrypt.hashSync(temp, 10), "buyer", clean(data.phone), clean(data.address), clean(data.city), clean(data.province), clean(data.zip), clean(data.cuit))
    .lastInsertRowid as number;
  refresh(id);
  return { ok: true, id, error: undefined };
}

/** Eliminar un cliente (solo si no tiene pedidos) */
export async function deleteCustomerAction(id: number): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const u = db.prepare("SELECT role FROM users WHERE id = ?").get(id) as { role: string } | undefined;
  if (!u) return { ok: false, error: "El cliente no existe." };
  if (u.role === "admin") return { ok: false, error: "No se puede eliminar a un administrador." };
  const orders = db.prepare("SELECT COUNT(*) AS c FROM orders WHERE user_id = ?").get(id) as { c: number };
  if (orders.c > 0) return { ok: false, error: "No se puede eliminar: el cliente tiene pedidos registrados." };
  db.prepare("DELETE FROM users WHERE id = ?").run(id);
  refresh();
  return { ok: true };
}

/** Anotaciones */
export async function addNoteAction(userId: number, body: string): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const text = (body ?? "").trim();
  if (text.length < 2) return { ok: false, error: "Escribí la anotación." };
  const db = getDb();
  const id = db.prepare("INSERT INTO customer_notes (user_id, body) VALUES (?,?)").run(userId, text).lastInsertRowid as number;
  refresh(userId);
  return { ok: true, id };
}

export async function deleteNoteAction(userId: number, id: number): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  getDb().prepare("DELETE FROM customer_notes WHERE id = ? AND user_id = ?").run(id, userId);
  refresh(userId);
  return { ok: true };
}

/** Notas de crédito */
export async function addCreditNoteAction(input: {
  userId: number;
  orderId: number | null;
  amount: number;
  reason: string;
}): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Ingresá un monto válido." };
  const count = (db.prepare("SELECT COUNT(*) AS c FROM credit_notes").get() as { c: number }).c;
  const number = "NC-0001-" + String(count + 1).padStart(4, "0");
  const id = db
    .prepare("INSERT INTO credit_notes (user_id, order_id, number, amount, reason) VALUES (?,?,?,?,?)")
    .run(input.userId, input.orderId ?? null, number, amount, (input.reason ?? "").trim() || null).lastInsertRowid as number;
  refresh(input.userId);
  return { ok: true, id };
}

export async function deleteCreditNoteAction(userId: number, id: number): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  getDb().prepare("DELETE FROM credit_notes WHERE id = ? AND user_id = ?").run(id, userId);
  refresh(userId);
  return { ok: true };
}

/** Remitos */
export async function addDeliveryNoteAction(input: {
  userId: number;
  orderId: number | null;
  description: string;
}): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const desc = (input.description ?? "").trim();
  if (desc.length < 2) return { ok: false, error: "Escribí qué lleva el remito." };
  const count = (db.prepare("SELECT COUNT(*) AS c FROM delivery_notes").get() as { c: number }).c;
  const number = "R-0001-" + String(count + 1).padStart(4, "0");
  const id = db
    .prepare("INSERT INTO delivery_notes (user_id, order_id, number, description) VALUES (?,?,?,?)")
    .run(input.userId, input.orderId ?? null, number, desc).lastInsertRowid as number;
  refresh(input.userId);
  return { ok: true, id };
}

export async function toggleDeliveryNoteAction(userId: number, id: number, status: string): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const st = status === "entregado" ? "pendiente" : "entregado";
  getDb().prepare("UPDATE delivery_notes SET status = ? WHERE id = ? AND user_id = ?").run(st, id, userId);
  refresh(userId);
  return { ok: true };
}

export async function deleteDeliveryNoteAction(userId: number, id: number): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  getDb().prepare("DELETE FROM delivery_notes WHERE id = ? AND user_id = ?").run(id, userId);
  refresh(userId);
  return { ok: true };
}
