import type Database from "better-sqlite3";

export function migrate(db: Database.Database) {
  db.exec(`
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

    CREATE TABLE IF NOT EXISTS credit_note_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      credit_note_id INTEGER NOT NULL REFERENCES credit_notes(id) ON DELETE CASCADE,
      remito_number TEXT,
      description TEXT,
      amount REAL NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_credit_note_items_cn ON credit_note_items(credit_note_id);

    CREATE TABLE IF NOT EXISTS invoice_counters (
      key TEXT PRIMARY KEY,
      value INTEGER NOT NULL DEFAULT 0
    );
  `);

  // Columnas agregadas después (migración suave para bases ya creadas)
  const ensureColumn = (table: string, column: string, ddl: string): boolean => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
      return true;
    }
    return false;
  };
  ensureColumn("users", "address", "TEXT");
  ensureColumn("users", "city", "TEXT");
  ensureColumn("users", "province", "TEXT");
  ensureColumn("users", "zip", "TEXT");
  ensureColumn("users", "cuit", "TEXT");

  // v9: cobros, monto de remitos y facturas agrupadas
  if (ensureColumn("orders", "paid", "INTEGER NOT NULL DEFAULT 0")) {
    // Bases anteriores a la v9: los pedidos ya cargados se toman como cobrados
    db.exec("UPDATE orders SET paid = 1");
  }
  ensureColumn("delivery_notes", "amount", "REAL");
  ensureColumn("delivery_notes", "invoice_id", "INTEGER REFERENCES invoices(id) ON DELETE SET NULL");

  // v10: factura electrónica (CAE) + condición IVA del cliente
  ensureColumn("users", "iva_cond", "INTEGER");
  ensureColumn("invoices", "estado", "TEXT NOT NULL DEFAULT 'interna'");
  ensureColumn("invoices", "cae", "TEXT");
  ensureColumn("invoices", "cae_vto", "TEXT");
  ensureColumn("invoices", "cbte_tipo", "INTEGER");
  ensureColumn("invoices", "cbte_nro", "INTEGER");
  ensureColumn("invoices", "pto_vta", "INTEGER");
  ensureColumn("invoices", "qr_url", "TEXT");
  ensureColumn("invoices", "neto", "REAL");
  ensureColumn("invoices", "iva", "REAL");
  ensureColumn("invoices", "transp_iva", "REAL");
  ensureColumn("invoices", "transp_otros", "REAL");

  // v11: anulación con NC electrónica + link público para compartir
  ensureColumn("invoices", "anulada_por", "INTEGER");
  ensureColumn("invoices", "share_token", "TEXT");

  // v11: campos de nota de crédito electrónica
  ensureColumn("credit_notes", "cae", "TEXT");
  ensureColumn("credit_notes", "cae_vto", "TEXT");
  ensureColumn("credit_notes", "cbte_tipo", "INTEGER");
  ensureColumn("credit_notes", "cbte_nro", "INTEGER");
  ensureColumn("credit_notes", "pto_vta", "INTEGER");
  ensureColumn("credit_notes", "qr_url", "TEXT");
  ensureColumn("credit_notes", "factura_id", "INTEGER");
  ensureColumn("credit_notes", "neto", "REAL");
  ensureColumn("credit_notes", "iva", "REAL");
  ensureColumn("credit_notes", "transp_iva", "REAL");
  ensureColumn("credit_notes", "transp_otros", "REAL");
  ensureColumn("credit_notes", "share_token", "TEXT");

  // v22: importador de listas de precios (datos del proveedor por artículo + perfiles de importación)
  ensureColumn("products", "sku", "TEXT");
  ensureColumn("products", "supplier_code", "TEXT");
  ensureColumn("products", "cost", "REAL");
  ensureColumn("products", "margin", "REAL");
  ensureColumn("products", "iva", "REAL");
  ensureColumn("products", "discounts", "TEXT");

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_products_store_sku
      ON products(store_id, sku) WHERE sku IS NOT NULL AND sku <> '';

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
  `);
  ensureColumn("import_profiles", "cols", "INTEGER");
  ensureColumn("import_profiles", "hdr_sig", "TEXT");
}
