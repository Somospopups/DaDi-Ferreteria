import { getDb } from "./db";
import { foldText } from "./format";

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

export async function listCategories(): Promise<CategoryWithChildren[]> {
  const db = await getDb();
  const rows = await db.all<Category>("SELECT * FROM categories ORDER BY id");
  const tops = rows.filter((c) => c.parent_id === null);
  return tops.map((t) => ({ ...t, children: rows.filter((c) => c.parent_id === t.id) }));
}

export async function getCategoryBySlug(slug: string): Promise<Category | undefined> {
  return (await getDb()).get<Category>("SELECT * FROM categories WHERE slug = ?", slug);
}

const PRODUCT_SELECT = `
  SELECT p.*, s.name AS store_name, s.slug AS store_slug, s.color AS store_color, s.city AS store_city,
         c.name AS category_name, c.slug AS category_slug
  FROM products p
  JOIN stores s ON s.id = p.store_id
  LEFT JOIN categories c ON c.id = p.category_id
`;

export async function listProducts(opts: {
  q?: string;
  category?: string;
  store?: string;
  sort?: string;
  featured?: boolean;
  limit?: number;
  offset?: number;
}): Promise<{ items: ProductCard[]; total: number }> {
  const db = await getDb();
  const where: string[] = ["p.active = 1", "s.active = 1"];
  const params: unknown[] = [];

  const qTerms = opts.q ? foldText(opts.q).split(" ").filter(Boolean).slice(0, 6) : [];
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
  const limit = opts.limit ?? 24;
  const offset = opts.offset ?? 0;


  // Sin búsqueda por texto: paginamos en SQL y el total + la página salen en UN SOLO viaje (v34)
  if (qTerms.length === 0) {
    const [totalRows, items] = await db.allMany<[{ c: number }[], ProductCard[]]>([
      {
        sql: `SELECT COUNT(*) AS c FROM products p JOIN stores s ON s.id = p.store_id LEFT JOIN categories c ON c.id = p.category_id ${whereSql}`,
        args: params,
      },
      {
        sql: `${PRODUCT_SELECT} ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`,
        args: [...params, limit, offset],
      },
    ]);
    return { items, total: totalRows[0]?.c ?? 0 };
  }

  // Con búsqueda: filtramos en memoria con texto normalizado (sin acentos/mayúsculas)
  // para que "latex" coincida con "látex", etc. El catálogo es chico, así que es instantáneo.
  const rows = await db.all<ProductCard>(
    `${PRODUCT_SELECT} ${whereSql} ORDER BY ${order}`,
    ...params
  );
  const filtered = rows.filter((p) => {
    const hay = foldText([p.name, p.brand, p.description, p.store_name, p.category_name].filter(Boolean).join(" "));
    return qTerms.every((t) => hay.includes(t));
  });
  return { items: filtered.slice(offset, offset + limit), total: filtered.length };
}

export async function getProductBySlug(slug: string): Promise<ProductCard | undefined> {
  return (await getDb()).get<ProductCard>(`${PRODUCT_SELECT} WHERE p.slug = ?`, slug);
}

export async function getProductById(id: number): Promise<ProductCard | undefined> {
  return (await getDb()).get<ProductCard>(`${PRODUCT_SELECT} WHERE p.id = ?`, id);
}

export async function relatedProducts(p: ProductCard, limit = 4): Promise<ProductCard[]> {
  if (!p.category_id) return [];
  const db = await getDb();
  return db.all<ProductCard>(
    `${PRODUCT_SELECT} WHERE p.active = 1 AND p.category_id = ? AND p.id != ? ORDER BY p.featured DESC, RANDOM() LIMIT ?`,
    p.category_id, p.id, limit
  );
}

export async function getStoreBySlug(slug: string): Promise<StoreRow | undefined> {
  return (await getDb()).get<StoreRow>("SELECT * FROM stores WHERE slug = ?", slug);
}

export async function listStores(): Promise<(StoreRow & { product_count: number })[]> {
  const db = await getDb();
  return db.all<StoreRow & { product_count: number }>(
    `SELECT s.*, (SELECT COUNT(*) FROM products p WHERE p.store_id = s.id AND p.active = 1) AS product_count
     FROM stores s WHERE s.active = 1 ORDER BY s.name`
  );
}

export async function listStoresForUser(userId: number): Promise<StoreRow[]> {
  const db = await getDb();
  return db.all<StoreRow>("SELECT * FROM stores WHERE owner_user_id = ? ORDER BY id", userId);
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

export async function listOrdersByUser(userId: number): Promise<OrderRow[]> {
  const db = await getDb();
  return db.all<OrderRow>("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC", userId);
}

export async function getOrderWithItems(orderId: number): Promise<{ order: OrderRow; items: OrderItemRow[] } | undefined> {
  const db = await getDb();
  // v34: pedido + ítems en UN SOLO viaje a la base
  const [orders, items] = await db.allMany<[OrderRow[], OrderItemRow[]]>([
    { sql: `SELECT o.*, u.name AS user_name, u.email AS user_email FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ?`, args: [orderId] },
    { sql: `SELECT oi.*, s.name AS store_name, s.slug AS store_slug FROM order_items oi LEFT JOIN stores s ON s.id = oi.store_id WHERE oi.order_id = ?`, args: [orderId] },
  ]);
  const order = orders[0];
  if (!order) return undefined;
  return { order, items };
}

/** Quote helpers */
export type QuoteRow = { id: number; user_id: number; name: string; status: string; created_at: string };
export type QuoteItemRow = { id: number; quote_id: number; product_id: number; quantity: number; p_name: string; p_slug: string; p_price: number; p_unit: string; p_image: string | null; store_name: string | null; store_slug: string | null; store_color: string | null };

export async function listQuotesByUser(userId: number): Promise<QuoteRow[]> {
  const db = await getDb();
  return db.all<QuoteRow>("SELECT * FROM quotes WHERE user_id = ? ORDER BY id DESC", userId);
}

export async function getQuoteWithItems(quoteId: number) {
  const db = await getDb();
  const quote = await db.get<QuoteRow>("SELECT * FROM quotes WHERE id = ?", quoteId);
  if (!quote) return undefined;
  const items = await db.all<QuoteItemRow>(
    `SELECT qi.*, p.name AS p_name, p.slug AS p_slug, p.price AS p_price, p.unit AS p_unit, p.image AS p_image,
            s.name AS store_name, s.slug AS store_slug, s.color AS store_color
     FROM quote_items qi JOIN products p ON p.id = qi.product_id
     LEFT JOIN stores s ON s.id = p.store_id
     WHERE qi.quote_id = ? ORDER BY qi.id`,
    quoteId
  );
  return { quote, items };
}

export async function getDefaultQuote(userId: number): Promise<QuoteRow | undefined> {
  const db = await getDb();
  let quote = await db.get<QuoteRow>("SELECT * FROM quotes WHERE user_id = ? ORDER BY id LIMIT 1", userId);
  if (!quote) {
    const res = await db.run("INSERT INTO quotes (user_id, name, status) VALUES (?,?,?)", userId, "Mi presupuesto", "borrador");
    quote = await db.get<QuoteRow>("SELECT * FROM quotes WHERE id = ?", res.lastInsertRowid);
  }
  return quote;
}

/** Dashboard aggregates scoped by role */
export async function panelStats(role: string, storeId: number | null) {
  const db = await getDb();
  const isVendor = role === "vendor" && storeId;
  const today = new Date().toISOString().slice(0, 10);

  // v34: las 6-7 cuentas del dashboard salen en UN SOLO viaje a la base (antes, una por una)
  if (isVendor) {
    const [sales, month, orders, pending, products] = await db.allMany<
      [{ total: number }[], { total: number }[], { c: number }[], { c: number }[], { c: number; s: number; out: number; promo: number; low: number }[]]
    >([
      { sql: `SELECT COALESCE(SUM(oi.line_total),0) AS total FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.store_id = ? AND o.status != 'cancelado'`, args: [storeId] },
      { sql: `SELECT COALESCE(SUM(oi.line_total),0) AS total FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.store_id = ? AND o.status != 'cancelado' AND substr(o.created_at,1,7) = ?`, args: [storeId, today.slice(0, 7)] },
      { sql: `SELECT COUNT(DISTINCT oi.order_id) AS c FROM order_items oi WHERE oi.store_id = ?`, args: [storeId] },
      { sql: `SELECT COUNT(DISTINCT oi.order_id) AS c FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.store_id = ? AND o.status IN ('pendiente','confirmado','en_preparacion')`, args: [storeId] },
      { sql: `SELECT COUNT(*) AS c,
                     COALESCE(SUM(stock),0) AS s,
                     SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END) AS out,
                     SUM(CASE WHEN featured = 1 THEN 1 ELSE 0 END) AS promo,
                     SUM(CASE WHEN stock < 30 THEN 1 ELSE 0 END) AS low
              FROM products WHERE store_id = ? AND active = 1`, args: [storeId] },
    ]);
    return {
      salesTotal: sales[0]?.total ?? 0,
      salesMonth: month[0]?.total ?? 0,
      ordersCount: orders[0]?.c ?? 0,
      pendingOrders: pending[0]?.c ?? 0,
      productsCount: products[0]?.c ?? 0,
      stockUnits: products[0]?.s ?? 0,
      outOfStock: products[0]?.out ?? 0,
      promoCount: products[0]?.promo ?? 0,
      lowStock: products[0]?.low ?? 0,
      customersCount: 0,
      isVendor: true,
    };
  }

  const [sales, month, orders, pending, products, customers, vendors] = await db.allMany<
    [{ total: number }[], { total: number }[], { c: number }[], { c: number }[], { c: number; out: number; promo: number }[], { c: number }[], { c: number }[]]
  >([
    { sql: "SELECT COALESCE(SUM(total),0) AS total FROM orders WHERE status != 'cancelado'" },
    { sql: "SELECT COALESCE(SUM(total),0) AS total FROM orders WHERE status != 'cancelado' AND substr(created_at,1,7) = ?", args: [today.slice(0, 7)] },
    { sql: "SELECT COUNT(*) AS c FROM orders" },
    { sql: "SELECT COUNT(*) AS c FROM orders WHERE status IN ('pendiente','confirmado','en_preparacion')" },
    { sql: "SELECT COUNT(*) AS c, SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END) AS out, SUM(CASE WHEN featured = 1 THEN 1 ELSE 0 END) AS promo FROM products WHERE active = 1" },
    { sql: "SELECT COUNT(*) AS c FROM users WHERE role = 'buyer'" },
    { sql: "SELECT COUNT(*) AS c FROM stores WHERE active = 1" },
  ]);
  return {
    salesTotal: sales[0]?.total ?? 0,
    salesMonth: month[0]?.total ?? 0,
    ordersCount: orders[0]?.c ?? 0,
    pendingOrders: pending[0]?.c ?? 0,
    productsCount: products[0]?.c ?? 0,
    outOfStock: products[0]?.out ?? 0,
    promoCount: products[0]?.promo ?? 0,
    stockUnits: 0,
    lowStock: 0,
    customersCount: customers[0]?.c ?? 0,
    vendorsCount: vendors[0]?.c ?? 0,
    isVendor: false,
  };
}

export type SalesMonthPoint = { month: string; total: number; orders: number };
export type SalesDayPoint = { day: string; total: number; orders: number };

export async function salesByDayCurrentMonth(storeId: number | null): Promise<SalesDayPoint[]> {
  const db = await getDb();
  const ym = new Date().toISOString().slice(0, 7);
  if (storeId) {
    return db.all<SalesDayPoint>(
      `SELECT substr(o.created_at,1,10) AS day,
              COALESCE(SUM(oi.line_total),0) AS total,
              COUNT(DISTINCT o.id) AS orders
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.store_id = ? AND o.status != 'cancelado' AND substr(o.created_at,1,7) = ?
       GROUP BY day ORDER BY day`,
      storeId, ym
    );
  }
  return db.all<SalesDayPoint>(
    `SELECT substr(created_at,1,10) AS day,
            COALESCE(SUM(total),0) AS total,
            COUNT(*) AS orders
     FROM orders WHERE status != 'cancelado' AND substr(created_at,1,7) = ?
     GROUP BY day ORDER BY day`,
    ym
  );
}

export async function salesByMonth(storeId: number | null): Promise<SalesMonthPoint[]> {
  const db = await getDb();
  let rows: SalesMonthPoint[];
  if (storeId) {
    rows = await db.all<SalesMonthPoint>(
      `SELECT substr(o.created_at,1,7) AS month,
              COALESCE(SUM(oi.line_total),0) AS total,
              COUNT(DISTINCT o.id) AS orders
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.store_id = ? AND o.status != 'cancelado'
       GROUP BY month ORDER BY month`,
      storeId
    );
  } else {
    rows = await db.all<SalesMonthPoint>(
      `SELECT substr(created_at,1,7) AS month,
              COALESCE(SUM(total),0) AS total,
              COUNT(*) AS orders
       FROM orders WHERE status != 'cancelado' GROUP BY month ORDER BY month`
    );
  }
  return rows.slice(-8);
}

export async function topProducts(storeId: number | null, limit = 5) {
  const db = await getDb();
  if (storeId) {
    return db.all<{ name: string; qty: number; total: number }>(
      `SELECT oi.product_name AS name, SUM(oi.quantity) AS qty, SUM(oi.line_total) AS total
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.store_id = ? AND o.status != 'cancelado'
       GROUP BY oi.product_name ORDER BY total DESC LIMIT ?`,
      storeId, limit
    );
  }
  return db.all<{ name: string; qty: number; total: number }>(
    `SELECT product_name AS name, SUM(quantity) AS qty, SUM(line_total) AS total
     FROM order_items GROUP BY product_name ORDER BY total DESC LIMIT ?`,
    limit
  );
}

export async function listOrdersPanel(storeId: number | null, opts: { status?: string; limit?: number } = {}) {
  const db = await getDb();
  const limit = opts.limit ?? 100;
  if (storeId) {
    const where = opts.status ? "AND o.status = ?" : "";
    if (opts.status) {
      return db.all<OrderRow>(
        `SELECT o.*, u.name AS user_name, u.email AS user_email,
                COALESCE((SELECT SUM(oi.line_total) FROM order_items oi WHERE oi.order_id = o.id AND oi.store_id = ?),0) AS total
         FROM orders o JOIN users u ON u.id = o.user_id
         WHERE 1=1 ${where} AND EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.store_id = ?)
         ORDER BY o.created_at DESC LIMIT ?`,
        storeId, opts.status, storeId, limit
      );
    }
    return db.all<OrderRow>(
      `SELECT o.*, u.name AS user_name, u.email AS user_email,
              COALESCE((SELECT SUM(oi.line_total) FROM order_items oi WHERE oi.order_id = o.id AND oi.store_id = ?),0) AS total
       FROM orders o JOIN users u ON u.id = o.user_id
       WHERE 1=1 AND EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.store_id = ?)
       ORDER BY o.created_at DESC LIMIT ?`,
      storeId, storeId, limit
    );
  }
  const where = opts.status ? "WHERE o.status = ?" : "";
  if (opts.status) {
    return db.all<OrderRow>(
      `SELECT o.*, u.name AS user_name, u.email AS user_email FROM orders o JOIN users u ON u.id = o.user_id ${where} ORDER BY o.created_at DESC LIMIT ?`,
      opts.status, limit
    );
  }
  return db.all<OrderRow>(
    `SELECT o.*, u.name AS user_name, u.email AS user_email FROM orders o JOIN users u ON u.id = o.user_id ${where} ORDER BY o.created_at DESC LIMIT ?`,
    limit
  );
}

/** For the vendor order detail, items limited to their store */
export async function storeItemsOfOrder(orderId: number, storeId: number): Promise<OrderItemRow[]> {
  const db = await getDb();
  return db.all<OrderItemRow>("SELECT * FROM order_items WHERE order_id = ? AND store_id = ?", orderId, storeId);
}

// ===== Vidriera de herramientas v36 =====
// Busca, para cada herramienta de la vidriera, la MÁQUINA más representativa
// del catálogo. Solo acepta productos cuyo nombre EMPIECE con el término
// (así no agarra repuestos tipo "CABEZAL DESMALEZADORA"). Todo en UN viaje.
export const VIDRIERA_BUSQUEDAS: { id: string; terms: string[] }[] = [
  { id: "taladro", terms: ["taladro percutor", "taladro"] },
  { id: "amoladora", terms: ["amoladora"] },
  { id: "mezcladora", terms: ["mezcladora", "mezclador"] },
  { id: "compresor", terms: ["compresor"] },
  { id: "hidrolavadora", terms: ["hidrolavadora"] },
  { id: "desmalezadora", terms: ["desmalezadora", "motoguadana"] },
  { id: "sierra", terms: ["sierra circular"] },
];

export type VidrieraHit = {
  id: number;
  slug: string;
  name: string;
  price: number;
  unit: string;
  image: string | null;
  store_name: string;
};

export async function getVidrieraCatalogo(): Promise<Record<string, VidrieraHit | null>> {
  const db = await getDb();
  const out: Record<string, VidrieraHit | null> = {};
  const queries = VIDRIERA_BUSQUEDAS.map(({ terms }) => {
    // prefijo: "taladro%" / "taladro percutor%"
    const ors: string[] = [];
    const args: unknown[] = [];
    for (const t of terms) {
      ors.push("lower(p.name) LIKE ?");
      args.push(`${t}%`);
    }
    return {
      sql: `${PRODUCT_SELECT} WHERE p.active = 1 AND s.active = 1 AND (${ors.join(" OR ")})
            ORDER BY (CASE WHEN lower(p.name) LIKE ? THEN 0 ELSE 1 END), p.featured DESC, p.price DESC LIMIT 1`,
      args: [...args, `${terms[0]}%`],
    };
  });
  const results = await db.allMany<(VidrieraHit[] | undefined)[]>(queries);
  VIDRIERA_BUSQUEDAS.forEach((q, i) => {
    const r = (results[i] ?? [])[0];
    out[q.id] = r ?? null;
  });
  return out;
}
