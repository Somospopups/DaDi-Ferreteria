"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "../db";
import { getSession } from "../auth";
import { lookupCuit } from "../arca";
import type {
  CustomerFichaData,
  FichaCustomer,
  FichaOrder,
  FichaNote,
  FichaCredit,
  FichaDelivery,
  FichaInvoice,
} from "../customer-types";
import { getComprobanteFactura, getComprobanteNotaCredito } from "../comprobante";
import type { ComprobanteFull } from "../comprobante";
import { getOrderWithItems } from "../queries";
import type { OrderRow, OrderItemRow } from "../queries";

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
  ivaCond?: number | null;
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

  const ivaCond = [1, 4, 5, 6, 7].includes(Number(data.ivaCond)) ? Number(data.ivaCond) : null;

  if (data.id > 0) {
    const exists = db.prepare("SELECT id FROM users WHERE id = ?").get(data.id) as { id: number } | undefined;
    if (!exists) return { ok: false, error: "El cliente no existe." };
    const dup = db.prepare("SELECT id FROM users WHERE email = ? AND id != ?").get(email, data.id);
    if (dup) return { ok: false, error: "Ya hay otro cliente con ese correo." };
    db.prepare(
      "UPDATE users SET name = ?, email = ?, phone = ?, address = ?, city = ?, province = ?, zip = ?, cuit = ?, iva_cond = COALESCE(?, iva_cond) WHERE id = ?"
    ).run(name, email, clean(data.phone), clean(data.address), clean(data.city), clean(data.province), clean(data.zip), clean(data.cuit), ivaCond, data.id);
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
      "INSERT INTO users (name, email, password_hash, role, phone, address, city, province, zip, cuit, iva_cond) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
    )
    .run(name, email, bcrypt.hashSync(temp, 10), "buyer", clean(data.phone), clean(data.address), clean(data.city), clean(data.province), clean(data.zip), clean(data.cuit), ivaCond)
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
  const nc = getDb().prepare("SELECT cae FROM credit_notes WHERE id = ? AND user_id = ?").get(id, userId) as { cae: string | null } | undefined;
  if (nc?.cae) return { ok: false, error: "Esta nota de crédito ya fue emitida en ARCA (tiene CAE) y no se puede eliminar." };
  getDb().prepare("DELETE FROM credit_notes WHERE id = ? AND user_id = ?").run(id, userId);
  refresh(userId);
  return { ok: true };
}

/** Remitos */
export async function addDeliveryNoteAction(input: {
  userId: number;
  orderId: number | null;
  description: string;
  amount?: number | null;
}): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const desc = (input.description ?? "").trim();
  if (desc.length < 2) return { ok: false, error: "Escribí qué lleva el remito." };
  const amount = input.amount === null || input.amount === undefined || Number(input.amount) === 0 || Number.isNaN(Number(input.amount)) ? null : Math.round(Number(input.amount) * 100) / 100;
  if (amount !== null && amount < 0) return { ok: false, error: "El monto no puede ser negativo." };
  const count = (db.prepare("SELECT COUNT(*) AS c FROM delivery_notes").get() as { c: number }).c;
  const number = "R-0001-" + String(count + 1).padStart(4, "0");
  const id = db
    .prepare("INSERT INTO delivery_notes (user_id, order_id, number, description, amount) VALUES (?,?,?,?,?)")
    .run(input.userId, input.orderId ?? null, number, desc, amount).lastInsertRowid as number;
  refresh(input.userId);
  return { ok: true, id };
}

/** Marcar / desmarcar un pedido como cobrado (para el filtro "Con deuda") */
export async function setOrderPaidAction(userId: number, orderId: number, paid: boolean): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const o = db.prepare("SELECT id, user_id FROM orders WHERE id = ?").get(orderId) as { id: number; user_id: number } | undefined;
  if (!o || o.user_id !== userId) return { ok: false, error: "El pedido no existe para este cliente." };
  db.prepare("UPDATE orders SET paid = ? WHERE id = ?").run(paid ? 1 : 0, orderId);
  refresh(userId);
  return { ok: true };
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

/** Conexión ARCA: buscar datos de un CUIT / CUIL para autocompletar la ficha */
export type CuitLookupResult =
  | {
      ok: true;
      found: true;
      person: {
        cuit: string; name: string; address?: string; city?: string; province?: string; zip?: string;
        condicion?: string; condicionIva?: number; tipoPersona?: string;
      };
      source: "sdk" | "proveedor" | "padron";
    }
  | { ok: true; found: false; error: string }
  | { ok: false; error: string };

export async function lookupCuitAction(raw: string): Promise<CuitLookupResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  return lookupCuit(raw);
}

/** Facturas: agrupar varios remitos en una sola factura (sin CAE; para imprimir / presentar) */
export async function createInvoiceAction(input: { userId: number; deliveryIds: number[] }): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const ids = Array.from(new Set((input.deliveryIds ?? []).map(Number).filter((n) => Number.isFinite(n) && n > 0)));
  if (ids.length === 0) return { ok: false, error: "Elegí al menos un remito para facturar." };

  const placeholders = ids.map(() => "?").join(",");
  const rows = db
    .prepare(
      `SELECT id, number, description, amount, invoice_id FROM delivery_notes
       WHERE user_id = ? AND id IN (${placeholders}) ORDER BY id`
    )
    .all(input.userId, ...ids) as { id: number; number: string; description: string | null; amount: number | null; invoice_id: number | null }[];

  if (rows.length !== ids.length) return { ok: false, error: "Alguno de los remitos no existe o no es de este cliente." };
  const yaFacturado = rows.find((r) => r.invoice_id);
  if (yaFacturado) return { ok: false, error: `El remito ${yaFacturado.number} ya está incluido en otra factura.` };

  const total = rows.reduce((a, r) => a + (r.amount ?? 0), 0);
  const count = (db.prepare("SELECT COUNT(*) AS c FROM invoices").get() as { c: number }).c;
  const number = "F-0001-" + String(count + 1).padStart(4, "0");

  let invoiceId = 0;
  const tx = db.transaction(() => {
    invoiceId = db.prepare("INSERT INTO invoices (user_id, number, total) VALUES (?,?,?)").run(input.userId, number, total).lastInsertRowid as number;
    const insItem = db.prepare("INSERT INTO invoice_items (invoice_id, delivery_note_id, remito_number, description, amount) VALUES (?,?,?,?,?)");
    const mark = db.prepare("UPDATE delivery_notes SET invoice_id = ? WHERE id = ?");
    for (const r of rows) {
      insItem.run(invoiceId, r.id, r.number, r.description, r.amount ?? 0);
      mark.run(invoiceId, r.id);
    }
  });
  tx();

  refresh(input.userId);
  return { ok: true, id: invoiceId };
}

/** Eliminar una factura: los remitos vuelven a quedar disponibles para facturar */
export async function deleteInvoiceAction(userId: number, invoiceId: number): Promise<CrmResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const inv = db.prepare("SELECT id FROM invoices WHERE id = ? AND user_id = ?").get(invoiceId, userId);
  if (!inv) return { ok: false, error: "La factura no existe." };
  const tx = db.transaction(() => {
    db.prepare("UPDATE delivery_notes SET invoice_id = NULL WHERE invoice_id = ?").run(invoiceId);
    db.prepare("DELETE FROM invoice_items WHERE invoice_id = ?").run(invoiceId);
    db.prepare("DELETE FROM invoices WHERE id = ?").run(invoiceId);
  });
  tx();
  refresh(userId);
  return { ok: true };
}

/** Factura electrónica: emitir en ARCA una factura interna (agrupación de remitos) */
export type EmitInvoiceResult =
  | { ok: true; cae: string; cbteTipo: number; cbteNro: number; ptoVta: number; letra: string; id?: number }
  | { ok: false; error: string; detalle?: string[] };

export async function emitInvoiceAction(userId: number, invoiceId: number): Promise<EmitInvoiceResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();

  const inv = db.prepare("SELECT id, user_id, number, total, estado FROM invoices WHERE id = ? AND user_id = ?").get(invoiceId, userId) as
    | { id: number; user_id: number; number: string; total: number; estado: string }
    | undefined;
  if (!inv) return { ok: false, error: "La factura no existe." };
  if (inv.estado === "emitida") return { ok: false, error: "Esta factura ya fue emitida en ARCA." };

  const buyer = db.prepare("SELECT name, cuit, iva_cond FROM users WHERE id = ?").get(userId) as
    | { name: string; cuit: string | null; iva_cond: number | null }
    | undefined;
  if (!buyer) return { ok: false, error: "El cliente no existe." };

  const items = db.prepare("SELECT remito_number, description, amount FROM invoice_items WHERE invoice_id = ? ORDER BY id").all(invoiceId) as
    { remito_number: string | null; description: string | null; amount: number }[];

  const { emitirFacturaElectronica, CBTE_TIPO_LABEL } = await import("../arca-fe");
  const res = await emitirFacturaElectronica({
    items: items.map((it) => ({ descripcion: `${it.remito_number ?? "Remito"} — ${it.description ?? "mercadería"}`, total: it.amount ?? 0 })),
    receptor: { cuit: buyer.cuit ?? "", condicionIva: buyer.iva_cond ?? 5, razonSocial: buyer.name },
  });
  if (!res.ok) return { ok: false, error: res.error, detalle: res.detalle };

  db.prepare(
    `UPDATE invoices SET estado = 'emitida', cae = ?, cae_vto = ?, cbte_tipo = ?, cbte_nro = ?, pto_vta = ?, qr_url = ?,
                         neto = ?, iva = ?, transp_iva = ?, transp_otros = ? WHERE id = ?`
  ).run(res.cae, res.caeVencimiento, res.cbteTipo, res.cbteNro, res.ptoVta, res.qrUrl, res.neto, res.iva, res.transpIva, res.transpOtros, invoiceId);

  refresh(userId);
  return {
    ok: true,
    cae: res.cae,
    cbteTipo: res.cbteTipo,
    cbteNro: res.cbteNro,
    ptoVta: res.ptoVta,
    letra: CBTE_TIPO_LABEL[res.cbteTipo] ?? "Factura",
  };
}

/** Nota de crédito ELECTRÓNICA: anula en ARCA una factura emitida (emite NC con CAE) */
export async function emitCreditNoteAction(userId: number, invoiceId: number): Promise<EmitInvoiceResult> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();

  const inv = db
    .prepare("SELECT id, user_id, number, total, estado, cae, cbte_tipo, cbte_nro, pto_vta FROM invoices WHERE id = ? AND user_id = ?")
    .get(invoiceId, userId) as
    | { id: number; user_id: number; number: string; total: number; estado: string; cae: string | null; cbte_tipo: number | null; cbte_nro: number | null; pto_vta: number | null }
    | undefined;
  if (!inv) return { ok: false, error: "La factura no existe." };
  if (inv.estado !== "emitida" || !inv.cae || !inv.cbte_tipo || !inv.cbte_nro || !inv.pto_vta) {
    return { ok: false, error: "Solo se puede anular con nota de crédito una factura ya emitida en ARCA." };
  }
  const ya = db.prepare("SELECT id FROM credit_notes WHERE factura_id = ? AND cae IS NOT NULL").get(invoiceId);
  if (ya) return { ok: false, error: "Esta factura ya tiene una nota de crédito electrónica." };

  const buyer = db.prepare("SELECT name, cuit, iva_cond FROM users WHERE id = ?").get(userId) as
    | { name: string; cuit: string | null; iva_cond: number | null }
    | undefined;
  if (!buyer) return { ok: false, error: "El cliente no existe." };

  const items = db.prepare("SELECT remito_number, description, amount FROM invoice_items WHERE invoice_id = ? ORDER BY id").all(invoiceId) as
    { remito_number: string | null; description: string | null; amount: number }[];

  const { emitirNotaCreditoElectronica, CBTE_TIPO_LABEL } = await import("../arca-fe");
  const res = await emitirNotaCreditoElectronica({
    items: items.map((it) => ({ descripcion: `${it.remito_number ?? "Remito"} — ${it.description ?? "mercadería"}`, total: it.amount ?? 0 })),
    receptor: { cuit: buyer.cuit ?? "", condicionIva: buyer.iva_cond ?? 5, razonSocial: buyer.name },
    original: { cbteTipo: inv.cbte_tipo, ptoVta: inv.pto_vta, nro: inv.cbte_nro },
  });
  if (!res.ok) return { ok: false, error: res.error, detalle: res.detalle };

  const count = (db.prepare("SELECT COUNT(*) AS c FROM credit_notes").get() as { c: number }).c;
  const number = "NC-0001-" + String(count + 1).padStart(4, "0");

  let cnId = 0;
  const tx = db.transaction(() => {
    cnId = db
      .prepare(
        `INSERT INTO credit_notes (user_id, order_id, number, amount, reason, factura_id, cae, cae_vto, cbte_tipo, cbte_nro, pto_vta, qr_url, neto, iva, transp_iva, transp_otros)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .run(
        userId, null, number, res.total, `Anula factura ${inv.number} (${CBTE_TIPO_LABEL[res.cbteTipo] ?? "NC"} ${res.ptoVta}-${String(res.cbteNro).padStart(8, "0")})`,
        invoiceId, res.cae, res.caeVencimiento, res.cbteTipo, res.cbteNro, res.ptoVta, res.qrUrl, res.neto, res.iva, res.transpIva, res.transpOtros
      ).lastInsertRowid as number;
    const insItem = db.prepare("INSERT INTO credit_note_items (credit_note_id, remito_number, description, amount) VALUES (?,?,?,?)");
    for (const it of items) insItem.run(cnId, it.remito_number, it.description, it.amount ?? 0);
    db.prepare("UPDATE invoices SET anulada_por = ? WHERE id = ?").run(cnId, invoiceId);
  });
  tx();

  refresh(userId);
  return { ok: true, cae: res.cae, cbteTipo: res.cbteTipo, cbteNro: res.cbteNro, ptoVta: res.ptoVta, letra: CBTE_TIPO_LABEL[res.cbteTipo] ?? "Nota de Crédito", id: cnId };
}

/** Generar (o devolver) el link público para compartir una factura */
export async function shareInvoiceAction(userId: number, invoiceId: number): Promise<{ ok: boolean; token?: string; error?: string }> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const inv = db.prepare("SELECT id, share_token FROM invoices WHERE id = ? AND user_id = ?").get(invoiceId, userId) as
    | { id: number; share_token: string | null }
    | undefined;
  if (!inv) return { ok: false, error: "La factura no existe." };
  let token = inv.share_token;
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, "0")).join("");
    db.prepare("UPDATE invoices SET share_token = ? WHERE id = ?").run(token, invoiceId);
  }
  return { ok: true, token };
}

/** Generar (o devolver) el link público para compartir una nota de crédito */
export async function shareCreditNoteAction(userId: number, creditId: number): Promise<{ ok: boolean; token?: string; error?: string }> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const cn = db.prepare("SELECT id, share_token FROM credit_notes WHERE id = ? AND user_id = ?").get(creditId, userId) as
    | { id: number; share_token: string | null }
    | undefined;
  if (!cn) return { ok: false, error: "La nota de crédito no existe." };
  let token = cn.share_token;
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, "0")).join("");
    db.prepare("UPDATE credit_notes SET share_token = ? WHERE id = ?").run(token, creditId);
  }
  return { ok: true, token };
}


/** Ficha completa de un cliente (ventana con dock). Solo admin. */
export async function getCustomerFichaAction(
  userId: number
): Promise<{ ok: true; data: CustomerFichaData } | { ok: false; error: string }> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const db = getDb();
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) return { ok: false, error: "Cliente inválido." };

  const customer = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'buyer'").get(uid) as FichaCustomer | undefined;
  if (!customer) return { ok: false, error: "El cliente no existe." };

  const orders = db
    .prepare(
      `SELECT o.id, o.status, o.total, o.payment_method, o.delivery_method, o.created_at, o.paid,
              (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS items_count,
              (SELECT oi.product_name FROM order_items oi WHERE oi.order_id = o.id LIMIT 1) AS first_item
       FROM orders o WHERE o.user_id = ? ORDER BY o.created_at DESC, o.id DESC`
    )
    .all(uid) as FichaOrder[];

  const notes = db.prepare("SELECT id, body, created_at FROM customer_notes WHERE user_id = ? ORDER BY id DESC").all(uid) as FichaNote[];
  const credits = db
    .prepare("SELECT id, order_id, number, amount, reason, created_at, cae FROM credit_notes WHERE user_id = ? ORDER BY id DESC")
    .all(uid) as FichaCredit[];
  const deliveries = db
    .prepare(
      `SELECT d.id, d.order_id, d.number, d.description, d.status, d.created_at, d.amount, d.invoice_id,
              EXISTS(
                SELECT 1 FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
                WHERE i.user_id = d.user_id
                  AND (ii.delivery_note_id = d.id OR (ii.delivery_note_id IS NULL AND ii.remito_number = d.number))
              ) AS billed
       FROM delivery_notes d WHERE d.user_id = ? ORDER BY d.id DESC`
    )
    .all(uid) as FichaDelivery[];
  const invoices = db
    .prepare("SELECT id, number, total, created_at, estado, cae, cae_vto, cbte_tipo, cbte_nro, pto_vta, anulada_por FROM invoices WHERE user_id = ? ORDER BY id DESC")
    .all(uid) as Omit<FichaInvoice, "items">[];
  const invItems = db
    .prepare(
      `SELECT ii.invoice_id, ii.remito_number, ii.description, ii.amount
       FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.user_id = ? ORDER BY ii.id`
    )
    .all(uid) as { invoice_id: number; remito_number: string | null; description: string | null; amount: number }[];

  const data: CustomerFichaData = {
    customer,
    orders,
    notes,
    credits,
    deliveries,
    invoices: invoices.map((inv) => ({
      ...inv,
      items: invItems
        .filter((it) => it.invoice_id === inv.id)
        .map(({ remito_number, description, amount }) => ({ remito_number, description, amount })),
    })),
  };
  return { ok: true, data };
}


/** Comprobante completo (factura o nota de crédito) para verlo dentro de la ficha */
export async function getComprobanteAction(
  kind: "factura" | "nota_credito",
  id: number
): Promise<{ ok: true; c: ComprobanteFull } | { ok: false; error: string }> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const num = Number(id);
  if (!Number.isInteger(num) || num <= 0) return { ok: false, error: "Comprobante inválido." };
  const c = kind === "nota_credito" ? await getComprobanteNotaCredito(num) : await getComprobanteFactura(num);
  if (!c) return { ok: false, error: "El comprobante no existe." };
  return { ok: true, c };
}

/** Pedido con sus ítems, para verlo dentro de la ficha del cliente */
export async function getOrderDetailAction(
  orderId: number
): Promise<{ ok: true; order: OrderRow; items: OrderItemRow[] } | { ok: false; error: string }> {
  if (!(await adminGuard())) return { ok: false, error: "No autorizado." };
  const num = Number(orderId);
  if (!Number.isInteger(num) || num <= 0) return { ok: false, error: "Pedido inválido." };
  const data = getOrderWithItems(num);
  if (!data) return { ok: false, error: "El pedido no existe." };
  return { ok: true, order: data.order, items: data.items };
}
