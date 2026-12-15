"use server";

import { getDb } from "../db";
import { getSession } from "../auth";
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
};

export type PlaceOrderResult = { ok: true; orderId: number } | { ok: false; error: string };

type P = { id: number; store_id: number; name: string; unit: string; image: string | null; price: number; stock: number; active: number };

export async function placeOrderAction(payload: PlaceOrderPayload): Promise<PlaceOrderResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Tenés que iniciar sesión para confirmar el pedido." };
  if (!isFeatureOn("compras_online")) return { ok: false, error: "Las compras online están pausadas en este momento." };
  if (!payload.items.length) return { ok: false, error: "Tu carrito está vacío." };
  if (!payload.paymentMethod) return { ok: false, error: "Elegí un medio de pago." };
  if (payload.deliveryMethod === "envio" && !isFeatureOn("envio_domicilio")) {
    return { ok: false, error: "El envío a domicilio está pausado. Elegí retiro en el local." };
  }
  if (payload.deliveryMethod === "retiro" && !isFeatureOn("retiro_local")) {
    return { ok: false, error: "El retiro en el local está pausado. Elegí envío a domicilio." };
  }
  const payAllowed: Record<string, boolean> = {
    "Mercado Pago": isFeatureOn("pago_mercado_pago"),
    "Transferencia bancaria": isFeatureOn("pago_transferencia"),
    "Tarjeta de crédito": isFeatureOn("pago_tarjeta"),
    "Efectivo": isFeatureOn("pago_efectivo"),
  };
  if (payAllowed[payload.paymentMethod] === false) {
    return { ok: false, error: "Ese medio de pago no está disponible. Elegí otro." };
  }
  if (payload.deliveryMethod === "envio" && (!payload.address.trim() || !payload.city.trim())) {
    return { ok: false, error: "Completá la dirección y la ciudad de entrega." };
  }

  const db = getDb();
  const getProduct = db.prepare("SELECT * FROM products WHERE id = ? AND active = 1");

  const lines: { p: P; qty: number }[] = [];
  for (const it of payload.items) {
    const p = getProduct.get(it.productId) as P | undefined;
    if (!p) return { ok: false, error: "Uno de los productos del carrito ya no está disponible." };
    const qty = Math.max(1, Math.floor(it.qty));
    if (p.stock < qty) return { ok: false, error: `Stock insuficiente para "${p.name}" (disponible: ${p.stock}).` };
    lines.push({ p, qty });
  }

  const subtotal = lines.reduce((acc, l) => acc + l.p.price * l.qty, 0);
  const shipping = shippingFor(subtotal, payload.deliveryMethod);
  const total = subtotal + shipping;

  const tx = db.transaction(() => {
    const orderId = db
      .prepare(
        `INSERT INTO orders (user_id, status, subtotal, shipping, total, payment_method, delivery_method, address, city, province, zip, phone, notes)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .run(
        session.uid,
        "pendiente",
        subtotal,
        shipping,
        total,
        payload.paymentMethod,
        payload.deliveryMethod,
        payload.deliveryMethod === "envio" ? payload.address.trim() : null,
        payload.city.trim() || null,
        payload.province.trim() || null,
        payload.zip.trim() || null,
        payload.phone.trim() || null,
        payload.notes.trim() || null
      ).lastInsertRowid as number;

    const insItem = db.prepare(
      `INSERT INTO order_items (order_id, product_id, store_id, product_name, unit, image, unit_price, quantity, line_total)
       VALUES (?,?,?,?,?,?,?,?,?)`
    );
    const decStock = db.prepare("UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?");
    for (const { p, qty } of lines) {
      insItem.run(orderId, p.id, p.store_id, p.name, p.unit, p.image, p.price, qty, p.price * qty);
      decStock.run(qty, p.id);
    }
    return orderId;
  });

  const orderId = tx();
  return { ok: true, orderId };
}

export type QuoteResult = { ok: true; quoteId: number } | { ok: false; error: string };

/** Add a product (or set qty) in the user's default presupuesto */
export async function addToQuoteAction(productId: number, qty = 1): Promise<QuoteResult> {
  if (!isFeatureOn("presupuestos")) return { ok: false, error: "Los presupuestos están desactivados por el momento." };
  const session = await getSession();
  if (!session) return { ok: false, error: "necesita_login" };
  const db = getDb();
  const p = db.prepare("SELECT id FROM products WHERE id = ? AND active = 1").get(productId);
  if (!p) return { ok: false, error: "Producto no disponible." };

  let quote = db.prepare("SELECT id FROM quotes WHERE user_id = ? ORDER BY id LIMIT 1").get(session.uid) as { id: number } | undefined;
  if (!quote) {
    const id = db
      .prepare("INSERT INTO quotes (user_id, name, status) VALUES (?,?,?)")
      .run(session.uid, "Mi presupuesto", "borrador").lastInsertRowid as number;
    quote = { id };
  }
  db.prepare(
    `INSERT INTO quote_items (quote_id, product_id, quantity) VALUES (?,?,?)
     ON CONFLICT(quote_id, product_id) DO UPDATE SET quantity = quantity + excluded.quantity`
  ).run(quote.id, productId, Math.max(1, qty));
  return { ok: true, quoteId: quote.id };
}

export async function updateQuoteItemAction(quoteItemId: number, qty: number) {
  const session = await getSession();
  if (!session) return { ok: false as const, error: "No autorizado" };
  const db = getDb();
  const row = db
    .prepare("SELECT qi.id, q.user_id FROM quote_items qi JOIN quotes q ON q.id = qi.quote_id WHERE qi.id = ?")
    .get(quoteItemId) as { id: number; user_id: number } | undefined;
  if (!row || row.user_id !== session.uid) return { ok: false as const, error: "No autorizado" };
  if (qty <= 0) db.prepare("DELETE FROM quote_items WHERE id = ?").run(quoteItemId);
  else db.prepare("UPDATE quote_items SET quantity = ? WHERE id = ?").run(qty, quoteItemId);
  return { ok: true as const };
}

export async function requestQuoteAction(quoteId: number) {
  const session = await getSession();
  if (!session) return { ok: false as const, error: "No autorizado" };
  const db = getDb();
  const res = db
    .prepare("UPDATE quotes SET status = 'solicitado' WHERE id = ? AND user_id = ?")
    .run(quoteId, session.uid);
  return { ok: res.changes > 0 } as { ok: boolean };
}
