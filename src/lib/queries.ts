import { getDb } from "./db";

export type Category = {
  id: number;
  name: string;
  slug: string;
  parent_id: number | null;
  icon: string | null;
};
export type CategoryWithChildren = Category & { children: Category[] };

export type StoreRow = {
  id: number;
  owner_user_id: number | null;
  name: string;
  slug: string;
  type: "fabricante" | "distribuidor";
  description: string | null;
  city: string | null;
  province: string | null;
  phone: string | null;
  rating: number;
  color: string;
  active: number;
  created_at: string;
};

export type ProductRow = {
  id: number;
  store_id: number;
  category_id: number | null;
  name: string;
  slug: string;
  brand: string | null;
  description: string | null;
  price: number;
  unit: string;
  stock: number;
  image: string | null;
  featured: number;
  active: number;
  created_at: string;
};

export type ProductCard = ProductRow & {
  store_name: string;
  store_slug: string;
  store_color: string;
  store_city: string | null;
  category_name: string | null;
  category_slug: string | null;
};

export function listCategories(): CategoryWithChildren[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM categories ORDER BY id").all() as Category[];
  const tops = rows.filter((c) => c.parent_id === null);
  return tops.map((t) => ({ ...t, children: rows.filter((c) => c.parent_id === t.id) }));
}

export function getCategoryBySlug(slug: string): Category | undefined {
  return getDb().prepare("SELECT * FROM categories WHERE slug = ?").get(slug) as Category | undefined;
}

const PRODUCT_SELECT = `
  SELECT p.*, s.name AS store_name, s.slug AS store_slug, s.color AS store_color, s.city AS store_city,
         c.name AS category_name, c.slug AS category_slug
  FROM products p
  JOIN stores s ON s.id = p.store_id
  LEFT JOIN categories c ON c.id = p.category_id
`;

export function listProducts(opts: {
  q?: string;
  category?: string;
  store?: string;
  sort?: string;
  featured?: boolean;
  limit?: number;
  offset?: number;
}): { items: ProductCard[]; total: number } {
  const db = getDb();
  const where: string[] = ["p.active = 1", "s.active = 1"];
  const params: unknown[] = [];

  if (opts.q) {
    where.push("(p.name LIKE ? OR p.brand LIKE ? OR p.description LIKE ? OR s.name LIKE ?)");
    const like = `%${opts.q}%`;
    params.push(like, like, like, like);
  }
  if (opts.category) {
    // Match the category or any of its children
    where.push("(c.slug = ? OR c.parent_id = (SELECT id FROM categories WHERE slug = ?))");
    params.push(opts.category, opts.category);
  }
  if (opts.store) {
    where.push("s.slug = ?");
    params.push(opts.store);
  }
  if (opts.featured) where.push("p.featured = 1");

  let order = "p.featured DESC, p.created_at DESC";
  if (opts.sort === "precio_asc") order = "p.price ASC";
  if (opts.sort === "precio_desc") order = "p.price DESC";
  if (opts.sort === "nombre") order = "p.name COLLATE NOCASE ASC";
  if (opts.sort === "nuevos") order = "p.created_at DESC";

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM products p JOIN stores s ON s.id = p.store_id LEFT JOIN categories c ON c.id = p.category_id ${whereSql}`
      )
      .get(...params) as { c: number }
  ).c;

  const limit = opts.limit ?? 24;
  const offset = opts.offset ?? 0;
  const items = db
    .prepare(`${PRODUCT_SELECT} ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as ProductCard[];

  return { items, total };
}

export function getProductBySlug(slug: string): ProductCard | undefined {
  return getDb().prepare(`${PRODUCT_SELECT} WHERE p.slug = ?`).get(slug) as ProductCard | undefined;
}

export function getProductById(id: number): ProductCard | undefined {
  return getDb().prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(id) as ProductCard | undefined;
}

export function relatedProducts(p: ProductCard, limit = 4): ProductCard[] {
  if (!p.category_id) return [];
  return getDb()
    .prepare(
      `${PRODUCT_SELECT} WHERE p.active = 1 AND p.category_id = ? AND p.id != ? ORDER BY p.featured DESC, RANDOM() LIMIT ?`
    )
    .all(p.category_id, p.id, limit) as ProductCard[];
}

export function getStoreBySlug(slug: string): StoreRow | undefined {
  return getDb().prepare("SELECT * FROM stores WHERE slug = ?").get(slug) as StoreRow | undefined;
}

export function listStores(): (StoreRow & { product_count: number })[] {
  return getDb()
    .prepare(
      `SELECT s.*, (SELECT COUNT(*) FROM products p WHERE p.store_id = s.id AND p.active = 1) AS product_count
       FROM stores s WHERE s.active = 1 ORDER BY s.name`
    )
    .all() as (StoreRow & { product_count: number })[];
}

export function listStoresForUser(userId: number): StoreRow[] {
  return getDb().prepare("SELECT * FROM stores WHERE owner_user_id = ? ORDER BY id").all(userId) as StoreRow[];
}

export type OrderRow = {
  id: number;
  user_id: number;
  status: string;
  subtotal: number;
  shipping: number;
  total: number;
  payment_method: string | null;
  delivery_method: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  zip: string | null;
  phone: string | null;
  notes: string | null;
  created_at: string;
  user_name?: string;
  user_email?: string;
};

export type OrderItemRow = {
  id: number;
  order_id: number;
  product_id: number | null;
  store_id: number | null;
  product_name: string;
  unit: string | null;
  image: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
  store_name?: string;
  store_slug?: string;
};

export function listOrdersByUser(userId: number): OrderRow[] {
  return getDb().prepare("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC").all(userId) as OrderRow[];
}

export function getOrderWithItems(orderId: number): { order: OrderRow; items: OrderItemRow[] } | undefined {
  const db = getDb();
  const order = db
    .prepare(
      `SELECT o.*, u.name AS user_name, u.email AS user_email FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ?`
    )
    .get(orderId) as OrderRow | undefined;
  if (!order) return undefined;
  const items = db
    .prepare(
      `SELECT oi.*, s.name AS store_name, s.slug AS store_slug FROM order_items oi LEFT JOIN stores s ON s.id = oi.store_id WHERE oi.order_id = ?`
    )
    .all(orderId) as OrderItemRow[];
  return { order, items };
}

/** Quote helpers */
export type QuoteRow = { id: number; user_id: number; name: string; status: string; created_at: string };
export type QuoteItemRow = { id: number; quote_id: number; product_id: number; quantity: number; p_name: string; p_slug: string; p_price: number; p_unit: string; p_image: string | null; store_name: string | null; store_slug: string | null; store_color: string | null };

export function listQuotesByUser(userId: number): QuoteRow[] {
  return getDb().prepare("SELECT * FROM quotes WHERE user_id = ? ORDER BY id DESC").all(userId) as QuoteRow[];
}

export function getQuoteWithItems(quoteId: number) {
  const db = getDb();
  const quote = db.prepare("SELECT * FROM quotes WHERE id = ?").get(quoteId) as QuoteRow | undefined;
  if (!quote) return undefined;
  const items = db
    .prepare(
      `SELECT qi.*, p.name AS p_name, p.slug AS p_slug, p.price AS p_price, p.unit AS p_unit, p.image AS p_image,
              s.name AS store_name, s.slug AS store_slug, s.color AS store_color
       FROM quote_items qi JOIN products p ON p.id = qi.product_id
       LEFT JOIN stores s ON s.id = p.store_id
       WHERE qi.quote_id = ? ORDER BY qi.id`
    )
    .all(quoteId) as QuoteItemRow[];
  return { quote, items };
}

export function getDefaultQuote(userId: number): QuoteRow | undefined {
  const db = getDb();
  let quote = db.prepare("SELECT * FROM quotes WHERE user_id = ? ORDER BY id LIMIT 1").get(userId) as QuoteRow | undefined;
  if (!quote) {
    const id = db
      .prepare("INSERT INTO quotes (user_id, name, status) VALUES (?,?,?)")
      .run(userId, "Mi presupuesto", "borrador").lastInsertRowid as number;
    quote = db.prepare("SELECT * FROM quotes WHERE id = ?").get(id) as QuoteRow;
  }
  return quote;
}

/** Dashboard aggregates scoped by role */
export function panelStats(role: string, storeId: number | null) {
  const db = getDb();
  const isVendor = role === "vendor" && storeId;
  const today = new Date().toISOString().slice(0, 10);

  if (isVendor) {
    const sales = db
      .prepare(
        `SELECT COALESCE(SUM(oi.line_total),0) AS total FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE oi.store_id = ? AND o.status != 'cancelado'`
      )
      .get(storeId) as { total: number };
    const month = db
      .prepare(
        `SELECT COALESCE(SUM(oi.line_total),0) AS total FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE oi.store_id = ? AND o.status != 'cancelado' AND substr(o.created_at,1,7) = ?`
      )
      .get(storeId, today.slice(0, 7)) as { total: number };
    const orders = db
      .prepare(
        `SELECT COUNT(DISTINCT oi.order_id) AS c FROM order_items oi WHERE oi.store_id = ?`
      )
      .get(storeId) as { c: number };
    const pending = db
      .prepare(
        `SELECT COUNT(DISTINCT oi.order_id) AS c FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE oi.store_id = ? AND o.status IN ('pendiente','confirmado','en_preparacion')`
      )
      .get(storeId) as { c: number };
    const products = db
      .prepare("SELECT COUNT(*) AS c, COALESCE(SUM(stock),0) AS s FROM products WHERE store_id = ? AND active = 1")
      .get(storeId) as { c: number; s: number };
    const lowStock = db
      .prepare("SELECT COUNT(*) AS c FROM products WHERE store_id = ? AND active = 1 AND stock < 30")
      .get(storeId) as { c: number };
    return {
      salesTotal: sales.total,
      salesMonth: month.total,
      ordersCount: orders.c,
      pendingOrders: pending.c,
      productsCount: products.c,
      stockUnits: products.s,
      lowStock: lowStock.c,
      customersCount: 0,
      isVendor: true,
    };
  }

  const sales = db
    .prepare("SELECT COALESCE(SUM(total),0) AS total FROM orders WHERE status != 'cancelado'")
    .get() as { total: number };
  const month = db
    .prepare(
      "SELECT COALESCE(SUM(total),0) AS total FROM orders WHERE status != 'cancelado' AND substr(created_at,1,7) = ?"
    )
    .get(today.slice(0, 7)) as { total: number };
  const orders = db.prepare("SELECT COUNT(*) AS c FROM orders").get() as { c: number };
  const pending = db
    .prepare("SELECT COUNT(*) AS c FROM orders WHERE status IN ('pendiente','confirmado','en_preparacion')")
    .get() as { c: number };
  const products = db.prepare("SELECT COUNT(*) AS c FROM products WHERE active = 1").get() as { c: number };
  const customers = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'buyer'").get() as { c: number };
  const vendors = db.prepare("SELECT COUNT(*) AS c FROM stores WHERE active = 1").get() as { c: number };
  return {
    salesTotal: sales.total,
    salesMonth: month.total,
    ordersCount: orders.c,
    pendingOrders: pending.c,
    productsCount: products.c,
    stockUnits: 0,
    lowStock: 0,
    customersCount: customers.c,
    vendorsCount: vendors.c,
    isVendor: false,
  };
}

export function salesByMonth(storeId: number | null): { month: string; total: number }[] {
  const db = getDb();
  let rows: { month: string; total: number }[];
  if (storeId) {
    rows = db
      .prepare(
        `SELECT substr(o.created_at,1,7) AS month, COALESCE(SUM(oi.line_total),0) AS total
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE oi.store_id = ? AND o.status != 'cancelado'
         GROUP BY month ORDER BY month`
      )
      .all(storeId) as { month: string; total: number }[];
  } else {
    rows = db
      .prepare(
        `SELECT substr(created_at,1,7) AS month, COALESCE(SUM(total),0) AS total
         FROM orders WHERE status != 'cancelado' GROUP BY month ORDER BY month`
      )
      .all() as { month: string; total: number }[];
  }
  return rows.slice(-8);
}

export function topProducts(storeId: number | null, limit = 5) {
  const db = getDb();
  if (storeId) {
    return db
      .prepare(
        `SELECT oi.product_name AS name, SUM(oi.quantity) AS qty, SUM(oi.line_total) AS total
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE oi.store_id = ? AND o.status != 'cancelado'
         GROUP BY oi.product_name ORDER BY total DESC LIMIT ?`
      )
      .all(storeId, limit) as { name: string; qty: number; total: number }[];
  }
  return db
    .prepare(
      `SELECT product_name AS name, SUM(quantity) AS qty, SUM(line_total) AS total
       FROM order_items GROUP BY product_name ORDER BY total DESC LIMIT ?`
    )
    .all(limit) as { name: string; qty: number; total: number }[];
}

export function listOrdersPanel(storeId: number | null, opts: { status?: string; limit?: number } = {}) {
  const db = getDb();
  const limit = opts.limit ?? 100;
  if (storeId) {
    const where = opts.status ? "AND o.status = ?" : "";
    const params: unknown[] = [storeId];
    if (opts.status) params.push(opts.status);
    const rows = db
      .prepare(
        `SELECT o.*, u.name AS user_name, u.email AS user_email,
                COALESCE((SELECT SUM(oi.line_total) FROM order_items oi WHERE oi.order_id = o.id AND oi.store_id = ?),0) AS total
         FROM orders o JOIN users u ON u.id = o.user_id
         WHERE 1=1 ${where.replace("o.status", "o.status")} AND EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.store_id = ?)
         ORDER BY o.created_at DESC LIMIT ?`
      )
      .all(...(opts.status ? [storeId, opts.status, storeId, limit] : [storeId, storeId, limit])) as OrderRow[];
    return rows;
  }
  const where = opts.status ? "WHERE o.status = ?" : "";
  return db
    .prepare(
      `SELECT o.*, u.name AS user_name, u.email AS user_email FROM orders o JOIN users u ON u.id = o.user_id ${where} ORDER BY o.created_at DESC LIMIT ?`
    )
    .all(...(opts.status ? [opts.status, limit] : [limit])) as OrderRow[];
}

/** For the vendor order detail, items limited to their store */
export function storeItemsOfOrder(orderId: number, storeId: number): OrderItemRow[] {
  return getDb()
    .prepare("SELECT * FROM order_items WHERE order_id = ? AND store_id = ?")
    .all(orderId, storeId) as OrderItemRow[];
}
