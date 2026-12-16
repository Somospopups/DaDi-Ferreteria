import { createClient, type Client, type InValue, type Row, type ResultSet } from "@libsql/client";
import path from "path";
import fs from "fs";
import { migrate } from "./schema";
import { seed } from "./seed";

/**
 * Base de datos (v24): SQLite alojado en Turso (libSQL) cuando hay variables de entorno;
 * si no, archivo local para desarrollo y pruebas.
 *
 * En Vercel el disco de la función (/tmp) es efímero y propio de cada instancia:
 * por eso la base vive en Turso (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN) y todas las
 * instancias leen y escriben la misma. Sin esas variables (local) se usa un archivo.
 *
 * La API es asíncrona: `await db.get(...)`, `await db.all(...)`, `await db.run(...)`.
 */

const TURSO_URL = process.env.TURSO_DATABASE_URL;
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN;
// Sin Turso (desarrollo/pruebas): archivo local. En Vercel sin Turso conectado se usa /tmp
// (disco efímero de la función: sirve para que la app no se caiga, pero no persiste).
const LOCAL_PATH =
  process.env.DADI_DB_PATH ||
  (process.env.VERCEL ? "/tmp/dadi.db" : path.join(process.cwd(), "data", "dadi.db"));

function makeClient(): Client {
  if (TURSO_URL) {
    return createClient({ url: TURSO_URL, authToken: TURSO_TOKEN });
  }
  fs.mkdirSync(path.dirname(LOCAL_PATH), { recursive: true });
  // En local el archivo vive en el disco del servidor: URL file: con ruta absoluta
  const url = "file:" + LOCAL_PATH.split(path.sep).join("/");
  return createClient({ url, timeout: 5000 });
}

declare global {
  var __dadiClient: Client | undefined;
  var __dadiReady: Promise<void> | undefined;
}

function client(): Client {
  if (!globalThis.__dadiClient) globalThis.__dadiClient = makeClient();
  return globalThis.__dadiClient;
}

type Args = unknown[];

function toArgs(args: Args): InValue[] {
  return args.map((a) => {
    if (a === undefined) return null;
    if (typeof a === "boolean") return a ? 1 : 0;
    return a as InValue;
  });
}

function plain(row: Row | undefined): Record<string, unknown> | undefined {
  if (!row) return undefined;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(row)) {
    const v = row[k as keyof Row] as unknown;
    out[k] = typeof v === "bigint" ? Number(v) : v;
  }
  return out;
}

export type Tx = {
  get<T = Record<string, unknown>>(sql: string, ...args: Args): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, ...args: Args): Promise<T[]>;
  run(sql: string, ...args: Args): Promise<{ changes: number; lastInsertRowid: number }>;
  batch(stmts: { sql: string; args?: Args }[]): Promise<void>;
};

export type Db = {
  /** Devuelve la primera fila (o undefined). `await db.get(...)` */
  get<T = Record<string, unknown>>(sql: string, ...args: Args): Promise<T | undefined>;
  /** Devuelve todas las filas. `await db.all(...)` */
  all<T = Record<string, unknown>>(sql: string, ...args: Args): Promise<T[]>;
  /**
   * v34: VARIAS lecturas en UN SOLO viaje a la base (importante con Turso, donde cada
   * consulta es un ida y vuelta por internet). Devuelve los resultados en el mismo orden.
   * `const [a, b, c] = await db.allMany([["SELECT ...", 1], ["SELECT ...", 2]])`
   */
  allMany<T extends unknown[] = unknown[]>(queries: { sql: string; args?: Args }[]): Promise<{ [K in keyof T]: T[K] }>;
  /** Ejecuta una sentencia que cambia datos. `await db.run(...)` */
  run(sql: string, ...args: Args): Promise<{ changes: number; lastInsertRowid: number }>;
  /** Varias sentencias sin parámetros (DDL). */
  exec(sql: string): Promise<void>;
  /** Ejecuta una transacción interactiva: `await db.tx(async (t) => {...})` */
  tx<T>(fn: (t: Tx) => Promise<T>): Promise<T>;
  /** Ejecuta un lote de sentencias dentro de una transacción (batch atómico de Turso). */
  batch(stmts: { sql: string; args?: Args }[]): Promise<void>;
};

function wrapTx(tx: Awaited<ReturnType<Client["transaction"]>>): Tx {
  return {
    async get<T>(sql: string, ...args: Args) {
      const rs = await tx.execute({ sql, args: toArgs(args) });
      return plain(rs.rows[0]) as T | undefined;
    },
    async all<T>(sql: string, ...args: Args) {
      const rs = await tx.execute({ sql, args: toArgs(args) });
      return rs.rows.map((r) => plain(r)) as T[];
    },
    async run(sql: string, ...args: Args) {
      const rs = await tx.execute({ sql, args: toArgs(args) });
      return { changes: rs.rowsAffected, lastInsertRowid: Number(rs.lastInsertRowid ?? 0) };
    },
    async batch(stmts) {
      await tx.batch(stmts.map((s) => ({ sql: s.sql, args: toArgs(s.args ?? []) })));
    },
  };
}

/** Wrapper sobre el cliente ya abierto (sin esperar la inicialización). */
function makeDb(getC: () => Client): Db {
  return {
    async get<T>(sql: string, ...args: Args) {
      const rs = await getC().execute({ sql, args: toArgs(args) });
      return plain(rs.rows[0]) as T | undefined;
    },
    async all<T>(sql: string, ...args: Args) {
      const rs = await getC().execute({ sql, args: toArgs(args) });
      return rs.rows.map((r) => plain(r)) as T[];
    },
    async allMany(queries) {
      if (queries.length === 0) return [] as never;
      if (queries.length === 1) {
        const q = queries[0];
        const rs = await getC().execute({ sql: q.sql, args: toArgs(q.args ?? []) });
        return [rs.rows.map((r) => plain(r))] as never;
      }
      // client.batch: todas las sentencias salen juntas (un request, no N)
      const rss = await getC().batch(queries.map((q) => ({ sql: q.sql, args: toArgs(q.args ?? []) })));
      return rss.map((rs) => rs.rows.map((r) => plain(r))) as never;
    },
    async run(sql: string, ...args: Args) {
      const rs = await getC().execute({ sql, args: toArgs(args) });
      return { changes: rs.rowsAffected, lastInsertRowid: Number(rs.lastInsertRowid ?? 0) };
    },
    async exec(sql: string) {
      await getC().executeMultiple(sql);
    },
    async tx<T>(fn: (t: Tx) => Promise<T>) {
      const tx = await getC().transaction("write");
      try {
        const out = await fn(wrapTx(tx));
        await tx.commit();
        return out;
      } catch (e) {
        try {
          await tx.rollback();
        } catch {
          /* la transacción ya pudo haberse cerrado */
        }
        throw e;
      } finally {
        tx.close();
      }
    },
    async batch(stmts) {
      const c = getC();
      // Lote atómico (todo o nada): en tandas de 400 para no exceder el tamaño de una petición.
      const CHUNK = 400;
      if (stmts.length <= CHUNK) {
        await c.batch(stmts.map((s) => ({ sql: s.sql, args: toArgs(s.args ?? []) })), "write");
        return;
      }
      const tx = await c.transaction("write");
      try {
        for (let i = 0; i < stmts.length; i += CHUNK) {
          const part = stmts.slice(i, i + CHUNK).map((s) => ({ sql: s.sql, args: toArgs(s.args ?? []) }));
          await tx.batch(part);
        }
        await tx.commit();
      } catch (e) {
        try {
          await tx.rollback();
        } catch {
          /* ya cerrada */
        }
        throw e;
      } finally {
        tx.close();
      }
    },
  };
}

const rawDb = makeDb(() => client());

/**
 * v34: versión del esquema. Si la base ya está en esta versión, NO se repite la
 * migración en cada arranque en frío (antes eran ~10 consultas encadenadas antes de
 * poder responder la primera pantalla).
 */
const SCHEMA_VERSION = "34";

/** Crea tablas/columnas y siembra los datos de demo si la base está vacía. Una vez por instancia. */
async function init(): Promise<void> {
  const c = client();
  // Una sola sonda: ¿existe la tabla users y en qué versión está el esquema?
  let exists = false;
  let version: string | null = null;
  try {
    const r = await c.execute(
      "SELECT (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'users') AS has_users, (SELECT value FROM settings WHERE key = '_schema_version') AS v"
    );
    const row = r.rows[0] as { has_users?: number; v?: string | null } | undefined;
    exists = Number(row?.has_users ?? 0) > 0;
    version = row?.v ?? null;
  } catch {
    // la tabla settings todavía no existe (base muy vieja o nueva): hay que migrar
  }
  if (exists && version === SCHEMA_VERSION) return; // ya migrada: cero trabajo

  await migrate(rawDb);
  if (!exists) {
    await seed(rawDb);
  } else {
    const count = await c.execute("SELECT COUNT(*) AS c FROM users");
    if (Number(count.rows[0]?.c ?? 0) === 0) await seed(rawDb);
  }
  try {
    await rawDb.run(
      "INSERT INTO settings (key, value, updated_at) VALUES ('_schema_version', ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
      SCHEMA_VERSION
    );
  } catch {
    /* si settings no existe todavía, se marcará en el próximo arranque */
  }
}

async function ready(): Promise<void> {
  if (!globalThis.__dadiReady) {
    // si falla, permitir reintentar en la próxima petición
    globalThis.__dadiReady = init().catch((e) => {
      globalThis.__dadiReady = undefined;
      throw e;
    });
  }
  return globalThis.__dadiReady;
}

/** Acceso a la base. Uso: `const db = await getDb(); await db.get(...)` */
export async function getDb(): Promise<Db> {
  await ready();
  return rawDb;
}

/** Cliente libSQL crudo (para migración/semilla/utilidades internas) */
export async function getRawClient(): Promise<Client> {
  await ready();
  return client();
}

export type { ResultSet, Client };
