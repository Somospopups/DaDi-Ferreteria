"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "../db";
import { getSession } from "../auth";
import { slugify, ORDER_STATUSES } from "../format";

export type FormResult = { ok: boolean; error?: string; id?: number };

async function panelGuard() {
  const session = await getSession();
  if (!session || (session.role !== "admin" && session.role !== "vendor")) return null;
  return session;
}

/** Which store ids can this user manage? admin → all, vendor → own */
function manageableStoreIds(session: { role: string; storeId: number | null; uid: number }): number[] | "all" {
  if (session.role === "admin") return "all";
  const db = getDb();
  const rows = db.prepare("SELECT id FROM stores WHERE owner_user_id = ?").all(session.uid) as { id: number }[];
  return rows.map((r) => r.id);
}

export async function saveProductAction(formData: FormData): Promise<FormResult> {
  const session = await panelGuard();
  if (!session) return { ok: false, error: "No autorizado." };
  const db = getDb();

  const id = Number(formData.get("id") || 0);
  const name = String(formData.get("name") ?? "").trim();
  const brand = String(formData.get("brand") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const price = Number(formData.get("price") ?? 0);
  const unit = String(formData.get("unit") ?? "unidad");
  const stock = Number(formData.get("stock") ?? 0);
  const categoryId = Number(formData.get("category_id") ?? 0) || null;
  const image = String(formData.get("image") ?? "").trim() || null;
  const featured = formData.get("featured") === "on" ? 1 : 0;
  const active = formData.get("active") === "on" ? 1 : 0;
  let storeId = Number(formData.get("store_id") ?? 0) || null;

  if (name.length < 3) return { ok: false, error: "El nombre debe tener al menos 3 caracteres." };
  if (!(price > 0)) return { ok: false, error: "El precio debe ser mayor a cero." };
  if (stock < 0) return { ok: false, error: "El stock no puede ser negativo." };

  const scope = manageableStoreIds(session);
  // Vendor can only operate on own stores
  if (scope !== "all") {
    if (!storeId) storeId = scope[0] ?? null;
    if (!storeId || !scope.includes(storeId)) return { ok: false, error: "No podés operar sobre esa tienda." };
  }
  if (!storeId) return { ok: false, error: "Seleccioná una tienda." };

  try {
    if (id) {
      // Verify ownership
      const current = db.prepare("SELECT store_id FROM products WHERE id = ?").get(id) as { store_id: number } | undefined;
      if (!current) return { ok: false, error: "Producto inexistente." };
      if (scope !== "all" && !scope.includes(current.store_id)) return { ok: false, error: "No autorizado." };

      db.prepare(
        `UPDATE products SET store_id=?, category_id=?, name=?, brand=?, description=?, price=?, unit=?, stock=?, image=?, featured=?, active=? WHERE id=?`
      ).run(storeId, categoryId, name, brand || null, description || null, price, unit, stock, image, featured, active, id);
      revalidatePath("/admin/products");
      revalidatePath("/productos");
      return { ok: true, id };
    }
    // New product
    let slug = slugify(name);
    const exists = db.prepare("SELECT id FROM products WHERE slug = ?").get(slug);
    if (exists) slug = `${slug}-${Date.now().toString(36)}`;
    const res = db
      .prepare(
        `INSERT INTO products (store_id, category_id, name, slug, brand, description, price, unit, stock, image, featured, active)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .run(storeId, categoryId, name, slug, brand || null, description || null, price, unit, stock, image, featured, active);
    revalidatePath("/admin/products");
    revalidatePath("/productos");
    return { ok: true, id: Number(res.lastInsertRowid) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function deleteProductAction(id: number): Promise<FormResult> {
  const session = await panelGuard();
  if (!session) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const scope = manageableStoreIds(session);
  const current = db.prepare("SELECT store_id FROM products WHERE id = ?").get(id) as { store_id: number } | undefined;
  if (!current) return { ok: false, error: "Producto inexistente." };
  if (scope !== "all" && !scope.includes(current.store_id)) return { ok: false, error: "No autorizado." };
  db.prepare("UPDATE products SET active = 0 WHERE id = ?").run(id);
  revalidatePath("/admin/products");
  revalidatePath("/productos");
  return { ok: true };
}

export async function toggleProductActiveAction(id: number, active: boolean): Promise<FormResult> {
  const session = await panelGuard();
  if (!session) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const scope = manageableStoreIds(session);
  const current = db.prepare("SELECT store_id FROM products WHERE id = ?").get(id) as { store_id: number } | undefined;
  if (!current) return { ok: false, error: "Producto inexistente." };
  if (scope !== "all" && !scope.includes(current.store_id)) return { ok: false, error: "No autorizado." };
  db.prepare("UPDATE products SET active = ? WHERE id = ?").run(active ? 1 : 0, id);
  revalidatePath("/admin/products");
  revalidatePath("/productos");
  return { ok: true };
}

export async function updateOrderStatusAction(orderId: number, status: string): Promise<FormResult> {
  const session = await panelGuard();
  if (!session) return { ok: false, error: "No autorizado." };
  if (!ORDER_STATUSES.includes(status as (typeof ORDER_STATUSES)[number])) {
    return { ok: false, error: "Estado inválido." };
  }
  const db = getDb();
  const scope = manageableStoreIds(session);
  if (scope !== "all") {
    const has = db
      .prepare("SELECT 1 FROM order_items WHERE order_id = ? AND store_id IN (SELECT id FROM stores WHERE owner_user_id = ?)")
      .get(orderId, session.uid);
    if (!has) return { ok: false, error: "No autorizado." };
  }
  db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, orderId);
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/cuenta/pedidos");
  return { ok: true };
}

export async function saveStoreAction(formData: FormData): Promise<FormResult> {
  const session = await panelGuard();
  if (!session) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const id = Number(formData.get("id") || 0);
  const name = String(formData.get("name") ?? "").trim();
  const type = String(formData.get("type") ?? "distribuidor");
  const description = String(formData.get("description") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const province = String(formData.get("province") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const color = String(formData.get("color") ?? "#15814b").trim();
  const ownerEmail = String(formData.get("owner_email") ?? "").trim().toLowerCase();
  const active = formData.get("active") === "on" ? 1 : 0;

  if (name.length < 3) return { ok: false, error: "El nombre de la tienda es obligatorio." };

  let ownerId: number | null = null;
  if (ownerEmail) {
    const owner = db.prepare("SELECT id, role FROM users WHERE email = ?").get(ownerEmail) as { id: number; role: string } | undefined;
    if (!owner) return { ok: false, error: "No existe un usuario con ese correo. Creá primero la cuenta del vendedor." };
    ownerId = owner.id;
  }

  try {
    if (id) {
      const current = db.prepare("SELECT owner_user_id FROM stores WHERE id = ?").get(id) as { owner_user_id: number | null } | undefined;
      if (!current) return { ok: false, error: "Tienda inexistente." };
      if (session.role !== "admin" && current.owner_user_id !== session.uid) return { ok: false, error: "No autorizado." };
      db.prepare(
        `UPDATE stores SET name=?, type=?, description=?, city=?, province=?, phone=?, color=?, active=?, owner_user_id=? WHERE id=?`
      ).run(name, type, description || null, city || null, province || null, phone || null, color, active, session.role === "admin" ? ownerId : current.owner_user_id, id);
      revalidatePath("/admin/stores");
      return { ok: true, id };
    }
    let slug = slugify(name);
    const exists = db.prepare("SELECT id FROM stores WHERE slug = ?").get(slug);
    if (exists) slug = `${slug}-${Date.now().toString(36)}`;
    const res = db
      .prepare(
        `INSERT INTO stores (owner_user_id, name, slug, type, description, city, province, phone, color, active)
         VALUES (?,?,?,?,?,?,?,?,?,?)`
      )
      .run(ownerId, name, slug, type, description || null, city || null, province || null, phone || null, color, active);
    revalidatePath("/admin/stores");
    return { ok: true, id: Number(res.lastInsertRowid) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function toggleStoreActiveAction(id: number, active: boolean): Promise<FormResult> {
  const session = await panelGuard();
  if (!session || session.role !== "admin") return { ok: false, error: "No autorizado." };
  getDb().prepare("UPDATE stores SET active = ? WHERE id = ?").run(active ? 1 : 0, id);
  revalidatePath("/admin/stores");
  return { ok: true };
}

export async function createVendorUserAction(formData: FormData): Promise<FormResult> {
  const session = await panelGuard();
  if (!session || session.role !== "admin") return { ok: false, error: "No autorizado." };
  const db = getDb();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (name.length < 2) return { ok: false, error: "Ingresá el nombre del vendedor." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Correo inválido." };
  if (password.length < 6) return { ok: false, error: "La contraseña debe tener al menos 6 caracteres." };
  if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) {
    return { ok: false, error: "Ya existe un usuario con ese correo." };
  }
  const bcrypt = (await import("bcryptjs")).default;
  db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)").run(
    name,
    email,
    bcrypt.hashSync(password, 10),
    "vendor"
  );
  revalidatePath("/admin/customers");
  return { ok: true };
}
