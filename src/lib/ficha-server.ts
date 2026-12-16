import type { CustomerFichaData, FichaCredit, FichaCustomer, FichaDelivery, FichaInvoice, FichaNote, FichaOrder } from "./customer-types";

/**
 * v34: las lecturas de la ficha del cliente, agrupadas para salir en UN SOLO viaje
 * a la base (db.allMany). Lo usan la server action y la página /admin/clientes
 * (así el enlace directo ?ficha=7 abre la ficha ya cargada, sin pantalla de espera).
 */
export type FichaQuery = { sql: string; args?: unknown[] };

export function fichaQueries(uid: number): FichaQuery[] {
  return [
    { sql: "SELECT * FROM users WHERE id = ? AND role = 'buyer'", args: [uid] },
    {
      sql: `SELECT o.id, o.status, o.total, o.payment_method, o.delivery_method, o.created_at, o.paid,
              (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS items_count,
              (SELECT oi.product_name FROM order_items oi WHERE oi.order_id = o.id LIMIT 1) AS first_item
       FROM orders o WHERE o.user_id = ? ORDER BY o.created_at DESC, o.id DESC`,
      args: [uid],
    },
    { sql: "SELECT id, body, created_at FROM customer_notes WHERE user_id = ? ORDER BY id DESC", args: [uid] },
    { sql: "SELECT id, order_id, number, amount, reason, created_at, cae FROM credit_notes WHERE user_id = ? ORDER BY id DESC", args: [uid] },
    {
      sql: `SELECT d.id, d.order_id, d.number, d.description, d.status, d.created_at, d.amount, d.invoice_id,
              EXISTS(
                SELECT 1 FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
                WHERE i.user_id = d.user_id
                  AND (ii.delivery_note_id = d.id OR (ii.delivery_note_id IS NULL AND ii.remito_number = d.number))
              ) AS billed
       FROM delivery_notes d WHERE d.user_id = ? ORDER BY d.id DESC`,
      args: [uid],
    },
    { sql: "SELECT id, number, total, created_at, estado, cae, cae_vto, cbte_tipo, cbte_nro, pto_vta, anulada_por FROM invoices WHERE user_id = ? ORDER BY id DESC", args: [uid] },
    {
      sql: `SELECT ii.invoice_id, ii.remito_number, ii.description, ii.amount
       FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.user_id = ? ORDER BY ii.id`,
      args: [uid],
    },
  ];
}

type FichaResults = [
  FichaCustomer[],
  FichaOrder[],
  FichaNote[],
  FichaCredit[],
  FichaDelivery[],
  Omit<FichaInvoice, "items">[],
  { invoice_id: number; remito_number: string | null; description: string | null; amount: number }[],
];

/** Arma la ficha a partir de los resultados de fichaQueries (en el mismo orden). */
export function buildFichaData(results: FichaResults): { ok: true; data: CustomerFichaData } | { ok: false; error: string } {
  const [customerRows, orders, notes, credits, deliveries, invoices, invItems] = results;
  const customer = customerRows[0] as FichaCustomer | undefined;
  if (!customer) return { ok: false, error: "El cliente no existe." };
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

export type { FichaResults };
