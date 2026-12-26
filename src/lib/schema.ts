import type { Db } from "./db";

/**
 * Esquema de la base (v24: asíncrono sobre libSQL/Turso).
 * Se ejecuta una vez por instancia: crea lo que falte y agrega columnas nuevas
 * a bases viejas. Agrupado en pocas peticiones para no demorar el arranque.
 */

const TABLES = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'buyer' CHECK (role IN ('buyer','vendor','admin')),
    phone TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS stores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL DEFAULT 'distribuidor' CHECK (type IN ('fabricante','distribuidor')),
    description TEXT,
    city TEXT,
    province TEXT,
    phone TEXT,
    rating REAL NOT NULL DEFAULT 4.5,
    color TEXT NOT NULL DEFAULT '#15814b',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    parent_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
    icon TEXT
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    brand TEXT,
    description TEXT,
    price REAL NOT NULL DEFAULT 0,
    unit TEXT NOT NULL DEFAULT 'unidad',
    stock INTEGER NOT NULL DEFAULT 0,
    image TEXT,
    featured INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_products_store ON products(store_id);
  CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'pendiente',
    subtotal REAL NOT NULL DEFAULT 0,
    shipping REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL DEFAULT 0,
    payment_method TEXT,
    delivery_method TEXT,
    address TEXT,
    city TEXT,
    province TEXT,
    zip TEXT,
    phone TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    store_id INTEGER REFERENCES stores(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    unit TEXT,
    image TEXT,
    unit_price REAL NOT NULL,
    quantity INTEGER NOT NULL,
    line_total REAL NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
  CREATE INDEX IF NOT EXISTS idx_order_items_store ON order_items(store_id);

  CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'borrador',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS quote_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 1,
    UNIQUE (quote_id, product_id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS expense_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expense_date TEXT NOT NULL,
    concept TEXT NOT NULL,
    category TEXT NOT NULL,
    amount REAL NOT NULL CHECK (amount > 0),
    payment_method TEXT NOT NULL,
    vendor_name TEXT,
    area TEXT,
    fiscal_type TEXT,
    fiscal_number TEXT,
    vendor_cuit TEXT,
    notes TEXT,
    receipt_name TEXT,
    receipt_mime TEXT,
    receipt_data TEXT,
    invoice_json TEXT,
    status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente','aprobado','rechazado','reintegrado')),
    admin_note TEXT,
    reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TEXT,
    reimbursed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_expense_reports_user ON expense_reports(user_id);
  CREATE INDEX IF NOT EXISTS idx_expense_reports_status ON expense_reports(status);
  CREATE INDEX IF NOT EXISTS idx_expense_reports_date ON expense_reports(expense_date);

  CREATE TABLE IF NOT EXISTS customer_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_customer_notes_user ON customer_notes(user_id);

  CREATE TABLE IF NOT EXISTS credit_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    number TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    reason TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_credit_notes_user ON credit_notes(user_id);

  CREATE TABLE IF NOT EXISTS delivery_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    number TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'pendiente',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_delivery_notes_user ON delivery_notes(user_id);

  CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    number TEXT NOT NULL,
    total REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_invoices_user ON invoices(user_id);

  CREATE TABLE IF NOT EXISTS invoice_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    delivery_note_id INTEGER,
    remito_number TEXT,
    description TEXT,
    amount REAL NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);

  -- (v35) restaurada: el PR de búsqueda por imagen la había borrado por error
  -- y las notas de crédito la siguen usando (INSERT/SELECT en actions/customers.ts y comprobante.ts)
  CREATE TABLE IF NOT EXISTS credit_note_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    credit_note_id INTEGER NOT NULL REFERENCES credit_notes(id) ON DELETE CASCADE,
    remito_number TEXT,
    description TEXT,
    amount REAL NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_credit_note_items_cn ON credit_note_items(credit_note_id);

    -- Suscripciones (recupero de carrito y avisos) (v26)
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id);

    -- Panel visible por miembro del equipo (v23)
    CREATE TABLE IF NOT EXISTS user_sections (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      section TEXT NOT NULL,
      PRIMARY KEY (user_id, section)
    );
    CREATE INDEX IF NOT EXISTS idx_user_sections_user ON user_sections(user_id);

    -- Búsqueda por imagen (embeddings locales, costo $0)
    CREATE TABLE IF NOT EXISTS product_embeddings (
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('image','text')),
      model TEXT NOT NULL,
      dim INTEGER NOT NULL,
      vector BLOB NOT NULL,
      image_hash TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (product_id, kind, model)
    );
    CREATE INDEX IF NOT EXISTS idx_product_embeddings_model ON product_embeddings(model, kind);

  CREATE TABLE IF NOT EXISTS invoice_counters (
    key TEXT PRIMARY KEY,
    value INTEGER NOT NULL DEFAULT 0
  );
`;

const IMPORT_PROFILES = `
  CREATE TABLE IF NOT EXISTS import_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    sheet_name TEXT,
    header_row INTEGER NOT NULL DEFAULT -1,
    mapping TEXT NOT NULL DEFAULT '{}',
    options TEXT NOT NULL DEFAULT '{}',
    last_import_at TEXT,
    last_import_file TEXT,
    last_import_stats TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(store_id, name)
  );
`;

/**
 * v25: listas importadas. Cada importación queda registrada como un "lote"
 * (batch) y los productos que creó apuntan a él con products.import_batch_id:
 * así se puede borrar una lista y que se vayan los artículos que trajo.
 */
const IMPORT_BATCHES = `
  CREATE TABLE IF NOT EXISTS import_batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    profile_id INTEGER,
    file_name TEXT,
    profile_name TEXT,
    created_count INTEGER NOT NULL DEFAULT 0,
    updated_count INTEGER NOT NULL DEFAULT 0,
    deactivated_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_import_batches_store ON import_batches(store_id);
`;

/**
 * v34: índices que faltaban y que hacen las pantallas mucho más rápidas
 * (pedidos por cliente y por fecha, listados de productos activos, etc.).
 * Todos con IF NOT EXISTS: no rompen si ya están y no cuestan nada repetirlos.
 */
const PERF_INDEXES = `
  CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
  CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
  CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
  CREATE INDEX IF NOT EXISTS idx_products_active ON products(active);
  CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
  CREATE INDEX IF NOT EXISTS idx_invoice_items_delivery ON invoice_items(delivery_note_id);
  CREATE INDEX IF NOT EXISTS idx_invoice_items_remito ON invoice_items(remito_number);
  CREATE INDEX IF NOT EXISTS idx_quotes_user ON quotes(user_id);
  CREATE INDEX IF NOT EXISTS idx_quote_items_quote ON quote_items(quote_id);
  CREATE INDEX IF NOT EXISTS idx_delivery_notes_order ON delivery_notes(order_id);
`;

/**
 * v22: código de artículo único por tienda (para el reimport).
 * Va DESPUÉS de agregar la columna `sku` (en bases nuevas la columna no está en TABLES).
 */
const SKU_INDEX = `
  CREATE UNIQUE INDEX IF NOT EXISTS idx_products_store_sku
    ON products(store_id, sku) WHERE sku IS NOT NULL AND sku <> '';
`;

/** Columnas agregadas después de la versión inicial (migración suave). */
const EXTRA_COLUMNS: [table: string, column: string, ddl: string][] = [
  // v45: planilla de la factura (detalle de ítems + cuadre) en la rendición de gastos
  ["expense_reports", "invoice_json", "TEXT"],
  ["users", "address", "TEXT"],
  ["users", "city", "TEXT"],
  ["users", "province", "TEXT"],
  ["users", "zip", "TEXT"],
  ["users", "cuit", "TEXT"],
  // v9: cobros, monto de remitos y facturas agrupadas
  ["orders", "paid", "INTEGER NOT NULL DEFAULT 0"],
  ["delivery_notes", "amount", "REAL"],
  ["delivery_notes", "invoice_id", "INTEGER REFERENCES invoices(id) ON DELETE SET NULL"],
  // v10: factura electrónica (CAE) + condición IVA del cliente
  ["users", "iva_cond", "INTEGER"],
  ["invoices", "estado", "TEXT NOT NULL DEFAULT 'interna'"],
  ["invoices", "cae", "TEXT"],
  ["invoices", "cae_vto", "TEXT"],
  ["invoices", "cbte_tipo", "INTEGER"],
  ["invoices", "cbte_nro", "INTEGER"],
  ["invoices", "pto_vta", "INTEGER"],
  ["invoices", "qr_url", "TEXT"],
  ["invoices", "neto", "REAL"],
  ["invoices", "iva", "REAL"],
  ["invoices", "transp_iva", "REAL"],
  ["invoices", "transp_otros", "REAL"],
  // v11: anulación con NC electrónica + link público para compartir
  ["invoices", "anulada_por", "INTEGER"],
  ["invoices", "share_token", "TEXT"],
  // v11: campos de nota de crédito electrónica
  ["credit_notes", "cae", "TEXT"],
  ["credit_notes", "cae_vto", "TEXT"],
  ["credit_notes", "cbte_tipo", "INTEGER"],
  ["credit_notes", "cbte_nro", "INTEGER"],
  ["credit_notes", "pto_vta", "INTEGER"],
  ["credit_notes", "qr_url", "TEXT"],
  ["credit_notes", "factura_id", "INTEGER"],
  ["credit_notes", "neto", "REAL"],
  ["credit_notes", "iva", "REAL"],
  ["credit_notes", "transp_iva", "REAL"],
  ["credit_notes", "transp_otros", "REAL"],
  ["credit_notes", "share_token", "TEXT"],
  // v22: importador de listas de precios
  ["products", "sku", "TEXT"],
  ["products", "supplier_code", "TEXT"],
  ["products", "cost", "REAL"],
  ["products", "margin", "REAL"],
  ["products", "iva", "REAL"],
  ["products", "discounts", "TEXT"],
  ["import_profiles", "cols", "INTEGER"],
  ["import_profiles", "hdr_sig", "TEXT"],
  // v25: qué lista importada creó cada producto (para borrar una lista con sus artículos)
  ["products", "import_batch_id", "INTEGER"],
  // v28: perfil dueño (acceso total) + tipo de usuario del panel + funciones personalizadas
  ["users", "is_owner", "INTEGER NOT NULL DEFAULT 0"],
  ["users", "staff_kind", "TEXT"],
  ["users", "perms", "TEXT"],
  // checkout sin registro: perfil buyer creado al comprar, convertible después
  ["users", "is_guest", "INTEGER NOT NULL DEFAULT 0"],
];

export async function migrate(db: Db) {
  // 1) Tablas base (todas con IF NOT EXISTS: no rompen si ya están)
  await db.exec(TABLES);
  await db.exec(IMPORT_PROFILES);
  await db.exec(IMPORT_BATCHES);

  // 2) Columnas que falten en bases creadas con versiones anteriores
  let cols: { tbl: string; col: string }[] = [];
  try {
    cols = await db.all<{ tbl: string; col: string }>(
      `SELECT m.name AS tbl, p.name AS col
       FROM sqlite_master m JOIN pragma_table_info(m.name) p
       WHERE m.type = 'table'`
    );
  } catch {
    cols = [];
    for (const t of ["users", "orders", "delivery_notes", "invoices", "credit_notes", "products", "import_profiles"]) {
      try {
        const info = await db.all<{ name: string }>(`PRAGMA table_info(${t})`);
        for (const c of info) cols.push({ tbl: t, col: c.name });
      } catch {
        /* tabla inexistente */
      }
    }
  }
  const has = (tbl: string, col: string) => cols.some((c) => c.tbl === tbl && c.col === col);

  const alters: string[] = [];
  for (const [table, column, ddl] of EXTRA_COLUMNS) {
    if (!has(table, column)) alters.push(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
  }
  if (alters.length) {
    // bases anteriores a la v9: los pedidos ya cargados se toman como cobrados
    if (!has("orders", "paid")) alters.push("UPDATE orders SET paid = 1");
    await db.exec(alters.join(";\n"));
  }

  // 3) Índice único de código de artículo (necesita la columna sku ya creada)
  await db.exec(SKU_INDEX);

  // 3b) v28: si todavía no hay ningún DUEÑO, el administrador más antiguo pasa a serlo
  //     (así la cuenta que ya usabas conserva el acceso total). Los demás admin
  //     quedan como "administrativo"; los vendor, como "vendedor".
  try {
    const owner = await db.get("SELECT id FROM users WHERE is_owner = 1 LIMIT 1");
    if (!owner) {
      const firstAdmin = await db.get("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1") as
        | { id: number }
        | undefined;
      if (firstAdmin) {
        await db.run("UPDATE users SET is_owner = 1, staff_kind = 'administrativo' WHERE id = ?", firstAdmin.id);
      }
    }
    await db.run("UPDATE users SET staff_kind = 'vendedor' WHERE role = 'vendor' AND (staff_kind IS NULL OR staff_kind = '')");
    await db.run("UPDATE users SET staff_kind = 'administrativo' WHERE role = 'admin' AND (staff_kind IS NULL OR staff_kind = '')");
  } catch {
    /* base nueva: todavía no hay usuarios */
  }

  // 4) v25: los artículos importados antes de que existieran los lotes se agrupan
  //    por proveedor en una lista "Importaciones anteriores" (para poder borrarla también).
  let orphans: { store_id: number; c: number }[] = [];
  try {
    orphans = await db.all<{ store_id: number; c: number }>(
      "SELECT store_id, COUNT(*) AS c FROM products WHERE import_batch_id IS NULL AND sku IS NOT NULL AND sku <> '' GROUP BY store_id"
    );
  } catch { orphans = []; }
  for (const o of orphans) {
    if (o.c <= 0) continue;
    const done = await db.get("SELECT 1 AS x FROM import_batches WHERE store_id = ? AND file_name = '__legacy__'", o.store_id);
    if (done) continue;
    const res = await db.run(
      "INSERT INTO import_batches (store_id, profile_id, file_name, profile_name, created_count, created_at) VALUES (?, NULL, '__legacy__', 'Importaciones anteriores', ?, datetime('now'))",
      o.store_id, o.c
    );
    await db.run(
      "UPDATE products SET import_batch_id = ? WHERE store_id = ? AND import_batch_id IS NULL AND sku IS NOT NULL AND sku <> ''",
      Number(res.lastInsertRowid), o.store_id
    );
  }

  // 5) v34: índices de rendimiento (un solo viaje)
  try {
    await db.exec(PERF_INDEXES);
  } catch {
    /* si una tabla todavía no existe (base nueva), se creará en el próximo arranque */
  }
}
