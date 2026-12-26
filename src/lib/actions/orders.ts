"use server";

import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { getDb } from "../db";
import { createSessionCookie, getSession } from "../auth";
import { shippingFor } from "../format";
import { isFeatureOn } from "../settings";

export type PlaceOrderPayload = {
  items: { productId: number; qty: number }[];
  paymentMethod: string;
  deliveryMethod: string;
  address: string;
  city: string;
  province: string;
  zip: string;
  phone: string;
  notes: string;
  /** Datos de contacto para compras sin sesión (se reutilizan para crear la cuenta). */
  name?: string;
  email?: string;
  /** Opcional: crear cuenta real en el mismo submit del pedido. */
  password?: string;
  password2?: string;
};

export type PlaceOrderResult =
  | { ok: true; orderId: number; account: "registrada" | "invitado" }
  | { ok: false; error: string; code?: "email_en_uso" };

type P = { id: number; store_id: number; name: string; unit: string; image: string | null; price: number; stock: number; active: number };

export async function placeOrderAction(payload: PlaceOrderPayload): Promise<PlaceOrderResult> {
  const session = await getSession();
  if (!(await isFeatureOn("compras_online"))) return { ok: false, error: "Las compras online están pausadas en este momento." };
  if (!payload.items.length) return { ok: false, error: "Tu carrito está vacío." };
  if (!payload.paymentMethod) return { ok: false, error: "Elegí un medio de pago." };
  if (payload.deliveryMethod === "envio" && !(await isFeatureOn("envio_domicilio"))) {
    return { ok: false, error: "El envío a domicilio está pausado. Elegí retiro en el local." };
  }
  if (payload.deliveryMethod === "retiro" && !(await isFeatureOn("retiro_local"))) {
    return { ok: false, error: "El retiro en el local está pausado. Elegí envío a domicilio." };
  }
  const payAllowed: Record<string, boolean> = {
    "Mercado Pago": await isFeatureOn("pago_mercado_pago"),
    "Transferencia bancaria": await isFeatureOn("pago_transferencia"),
    "Tarjeta de crédito": await isFeatureOn("pago_tarjeta"),
    "Efectivo": await isFeatureOn("pago_efectivo"),
  };
  if (payAllowed[payload.paymentMethod] === false) {
    return { ok: false, error: "Ese medio de pago no está disponible. Elegí otro." };
  }
  if (payload.deliveryMethod === "envio" && (!payload.address.trim() || !payload.city.trim())) {
    return { ok: false, error: "Completá la dirección y la ciudad de entrega." };
  }

  const db = await getDb();
  const needsContact = !session || session.isGuest === true;
  let guestName = "";
  let guestEmail = "";
  let passHash: string | null = null;

  if (needsContact) {
    guestName = (payload.name ?? "").trim();
    guestEmail = (payload.email ?? "").trim().toLowerCase();
    const password = payload.password ?? "";
    const password2 = payload.password2 ?? "";

    if (guestName.length < 2) return { ok: false, error: "Ingresá tu nombre y apellido." };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) return { ok: false, error: "Ingresá un correo electrónico válido." };
    if (password || password2) {
      if (!(await isFeatureOn("registro_clientes"))) {
        return { ok: false, error: "El registro de cuentas nuevas está pausado. Podés confirmar el pedido igual, sin crear cuenta." };
      }
      if (password.length < 6) return { ok: false, error: "La contraseña debe tener al menos 6 caracteres." };
      if (password !== password2) return { ok: false, error: "Las contraseñas no coinciden." };
      passHash = bcrypt.hashSync(password, 10);
    }
    if (!session || guestEmail !== session.email.toLowerCase()) {
      const existing = await db.get("SELECT id FROM users WHERE email = ?", guestEmail);
      if (existing && existing.id !== session?.uid) {
        return { ok: false, code: "email_en_uso", error: "Ya existe una cuenta con ese correo. Ingresá para completar la compra." };
      }
    }
  }

  const lines: { p: P; qty: number }[] = [];
  for (const it of payload.items) {
    const p = (await db.get("SELECT * FROM products WHERE id = ? AND active = 1", it.productId)) as P | undefined;
    if (!p) return { ok: false, error: "Uno de los productos del carrito ya no está disponible." };
    const qty = Math.max(1, Math.floor(it.qty));
    if (p.stock < qty) return { ok: false, error: `Stock insuficiente para "${p.name}" (disponible: ${p.stock}).` };
    lines.push({ p, qty });
  }

  const subtotal = lines.reduce((acc, l) => acc + l.p.price * l.qty, 0);
  const shipping = shippingFor(subtotal, payload.deliveryMethod);
  const total = subtotal + shipping;

  let buyerId = session?.uid;
  const orderId = await db.tx(async (t) => {
    if (!buyerId) {
      // Compra sin cuenta: perfil buyer invisible (contraseña imposible de adivinar)
      // o cuenta real si eligió registrarse en el mismo submit.
      buyerId = Number(
        (
          await t.run(
            `INSERT INTO users (name, email, password_hash, role, is_guest, phone, address, city, province, zip)
             VALUES (?,?,?,?,?,?,?,?,?,?)`,
            guestName, guestEmail, passHash ?? bcrypt.hashSync(randomUUID(), 10), "buyer", passHash ? 0 : 1,
            payload.phone.trim() || null,
            payload.deliveryMethod === "envio" ? payload.address.trim() || null : null,
            payload.city.trim() || null, payload.province.trim() || null, payload.zip.trim() || null
          )
        ).lastInsertRowid
      );
    } else if (session?.isGuest) {
      await t.run(
        `UPDATE users SET name = ?, email = ?, is_guest = ?, password_hash = COALESCE(?, password_hash),
           phone = COALESCE(NULLIF(phone, ''), ?),
           address = COALESCE(NULLIF(address, ''), ?),
           city = COALESCE(NULLIF(city, ''), ?),
           province = COALESCE(NULLIF(province, ''), ?),
           zip = COALESCE(NULLIF(zip, ''), ?)
         WHERE id = ?`,
        guestName, guestEmail, passHash ? 0 : 1, passHash,
        payload.phone.trim() || null,
        payload.deliveryMethod === "envio" ? payload.address.trim() || null : null,
        payload.city.trim() || null, payload.province.trim() || null, payload.zip.trim() || null,
        buyerId
      );
    } else if (payload.phone.trim()) {
      await t.run("UPDATE users SET phone = ? WHERE id = ? AND (phone IS NULL OR phone = '')", payload.phone.trim(), buyerId);
    }

    const id = (
      await t.run(
        `INSERT INTO orders (user_id, status, subtotal, shipping, total, payment_method, delivery_method, address, city, province, zip, phone, notes)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        buyerId, "pendiente", subtotal, shipping, total, payload.paymentMethod, payload.deliveryMethod,
        payload.deliveryMethod === "envio" ? payload.address.trim() : null,
        payload.city.trim() || null, payload.province.trim() || null, payload.zip.trim() || null,
        payload.phone.trim() || null, payload.notes.trim() || null
      )
    ).lastInsertRowid;
    for (const { p, qty } of lines) {
      await t.run(
        `INSERT INTO order_items (order_id, product_id, store_id, product_name, unit, image, unit_price, quantity, line_total)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        id, p.id, p.store_id, p.name, p.unit, p.image, p.price, qty, p.price * qty
      );
      await t.run("UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?", qty, p.id);
    }
    return id;
  });

  if (!session) {
    await createSessionCookie(
      { uid: buyerId!, name: guestName, email: guestEmail, role: "buyer", storeId: null, isGuest: !passHash },
      true
    );
  } else if (session.isGuest && passHash) {
    await createSessionCookie(
      { uid: session.uid, name: guestName, email: guestEmail, role: "buyer", storeId: null, isGuest: false },
      true
    );
  }

  return { ok: true, orderId, account: passHash || (session && !session.isGuest) ? "registrada" : "invitado" };
}

export type QuoteResult = { ok: true; quoteId: number } | { ok: false; error: string };

/** Add a product (or set qty) in the user's default presupuesto */
export async function addToQuoteAction(productId: number, qty = 1): Promise<QuoteResult> {
  if (!(await isFeatureOn("presupuestos"))) return { ok: false, error: "Los presupuestos están desactivados por el momento." };
  const session = await getSession();
  if (!session) return { ok: false, error: "necesita_login" };
  if (session.isGuest) return { ok: false, error: "Creá tu cuenta para usar presupuestos." };
  const db = await getDb();
  const p = await db.get("SELECT id FROM products WHERE id = ? AND active = 1", productId);
  if (!p) return { ok: false, error: "Producto no disponible." };

  let quote = await db.get("SELECT id FROM quotes WHERE user_id = ? ORDER BY id LIMIT 1", session.uid) as { id: number } | undefined;
  if (!quote) {
    const id = (await db.run("INSERT INTO quotes (user_id, name, status) VALUES (?,?,?)", session.uid, "Mi presupuesto", "borrador")).lastInsertRowid as number;
    quote = { id };
  }
  await db.run(`INSERT INTO quote_items (quote_id, product_id, quantity) VALUES (?,?,?)
     ON CONFLICT(quote_id, product_id) DO UPDATE SET quantity = quantity + excluded.quantity`, quote.id, productId, Math.max(1, qty));
  return { ok: true, quoteId: quote.id };
}

export async function updateQuoteItemAction(quoteItemId: number, qty: number) {
  const session = await getSession();
  if (!session) return { ok: false as const, error: "No autorizado" };
  const db = await getDb();
  const row = await db.get("SELECT qi.id, q.user_id FROM quote_items qi JOIN quotes q ON q.id = qi.quote_id WHERE qi.id = ?", quoteItemId) as { id: number; user_id: number } | undefined;
  if (!row || row.user_id !== session.uid) return { ok: false as const, error: "No autorizado" };
  if (qty <= 0) await db.run("DELETE FROM quote_items WHERE id = ?", quoteItemId);
  else await db.run("UPDATE quote_items SET quantity = ? WHERE id = ?", qty, quoteItemId);
  return { ok: true as const };
}

export async function requestQuoteAction(quoteId: number) {
  const session = await getSession();
  if (!session || session.isGuest) return { ok: false as const, error: "No autorizado" };
  const db = await getDb();
  const res = await db.run("UPDATE quotes SET status = 'solicitado' WHERE id = ? AND user_id = ?", quoteId, session.uid);
  return { ok: res.changes > 0 } as { ok: boolean };
}
