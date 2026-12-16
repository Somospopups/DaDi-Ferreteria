import { cache } from "react";
import { getDb } from "./db";

/**
 * Interruptores del Super Admin.
 * Cada función de la tienda se puede prender o apagar desde /admin/control.
 * Si no existe la fila en la tabla `settings`, se usa el valor por defecto (true).
 */
export type FeatureKey =
  | "compras_online"
  | "envio_domicilio"
  | "retiro_local"
  | "pago_mercado_pago"
  | "pago_transferencia"
  | "pago_tarjeta"
  | "pago_efectivo"
  | "presupuestos"
  | "registro_clientes"
  | "vender_en_dadi"
  | "ofertas_destacados";

export const FEATURES: { key: FeatureKey; label: string; desc: string; group: string; danger?: boolean }[] = [
  {
    key: "compras_online",
    label: "Compras online",
    desc: "Interruptor general: si se apaga, la tienda queda en modo catálogo (se puede mirar, pero no comprar online).",
    group: "General",
    danger: true,
  },
  {
    key: "envio_domicilio",
    label: "Envío a domicilio",
    desc: "Muestra la opción de envío en el checkout y los carteles de envío. Si se apaga, solo queda el retiro en el local.",
    group: "Entrega",
  },
  {
    key: "retiro_local",
    label: "Retiro en el local",
    desc: "Permite retirar pedidos en San Juan 441, Mattaldi (gratis).",
    group: "Entrega",
  },
  {
    key: "pago_mercado_pago",
    label: "Pago con Mercado Pago",
    desc: "Tarjetas, débito y cuotas (a coordinar al confirmar el pedido).",
    group: "Medios de pago",
  },
  {
    key: "pago_transferencia",
    label: "Transferencia bancaria",
    desc: "Te enviamos los datos al confirmar el pedido.",
    group: "Medios de pago",
  },
  {
    key: "pago_tarjeta",
    label: "Tarjeta de crédito",
    desc: "Hasta 3 cuotas sin interés con bancos seleccionados.",
    group: "Medios de pago",
  },
  {
    key: "pago_efectivo",
    label: "Efectivo",
    desc: "Al retirar en tienda o contra entrega.",
    group: "Medios de pago",
  },
  {
    key: "presupuestos",
    label: "Presupuestos",
    desc: "Botón \"Agregar a presupuesto\" y la sección Mis presupuestos.",
    group: "Funciones de la tienda",
  },
  {
    key: "registro_clientes",
    label: "Registro de clientes",
    desc: "Permite que se creen cuentas nuevas desde la tienda.",
    group: "Funciones de la tienda",
  },
  {
    key: "vender_en_dadi",
    label: "Sección \"Vendé en DA-DI\"",
    desc: "La página para fabricantes y distribuidores que quieren vender en el marketplace.",
    group: "Funciones de la tienda",
  },
  {
    key: "ofertas_destacados",
    label: "Ofertas y destacados",
    desc: "La vidriera \"Destacados de la semana\" en la portada.",
    group: "Funciones de la tienda",
  },
];

export const FEATURE_KEYS = FEATURES.map((f) => f.key) as FeatureKey[];

const DEFAULTS: Record<FeatureKey, boolean> = Object.fromEntries(
  FEATURE_KEYS.map((k) => [k, true])
) as Record<FeatureKey, boolean>;

/**
 * v34: se lee UNA vez por request (React cache). Antes la tienda consultaba la base
 * una vez por cada tarjeta de producto (48+ viajes a Turso por página).
 */
export const getAllFeatures = cache(async function getAllFeatures(): Promise<Record<FeatureKey, boolean>> {
  const out = { ...DEFAULTS };
  try {
    const db = await getDb();
    const rows = await db.all<{ key: string; value: string }>("SELECT key, value FROM settings");
    for (const r of rows) {
      if ((FEATURE_KEYS as string[]).includes(r.key)) {
        out[r.key as FeatureKey] = r.value === "1";
      }
    }
  } catch {
    // si la tabla todavía no existe, devolvemos los defaults
  }
  return out;
});

/** ¿Está encendida esta función? v34: sale de getAllFeatures (cacheada por request). */
export async function isFeatureOn(key: FeatureKey): Promise<boolean> {
  const all = await getAllFeatures();
  return all[key];
}

/** Prender / apagar un interruptor */
export async function setFeature(key: FeatureKey, on: boolean) {
  const db = await getDb();
  await db.run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    key, on ? "1" : "0"
  );
}

/** Conexión con ARCA: API key del proveedor (padrón) + certificado para facturar por web services */
export type ArcaConfig = {
  apiKey: string;
  representada: string;
  env: "produccion" | "homologacion";
  /** CUIT de DA-DI que factura (titular del certificado) */
  cuit: string;
  cert: string;
  key: string;
  /** Punto de venta de facturación electrónica (RECE / web services) */
  ptoVta: string;
  /** Condición frente al IVA de DA-DI como emisora: 1 = Responsable Inscripto, 6 = Monotributista */
  emisorCond: "1" | "6";
};

export const getArcaConfig = cache(async function getArcaConfig(): Promise<ArcaConfig> {
  const out: ArcaConfig = { apiKey: "", representada: "", env: "produccion", cuit: "", cert: "", key: "", ptoVta: "", emisorCond: "1" };
  try {
    const db = await getDb();
    const rows = await db.all<{ key: string; value: string }>("SELECT key, value FROM settings WHERE key LIKE 'arca_%'");
    for (const r of rows) {
      if (r.key === "arca_api_key") out.apiKey = r.value;
      if (r.key === "arca_representada") out.representada = r.value;
      if (r.key === "arca_env") out.env = r.value === "homologacion" ? "homologacion" : "produccion";
      if (r.key === "arca_cuit") out.cuit = r.value;
      if (r.key === "arca_cert") out.cert = r.value;
      if (r.key === "arca_key") out.key = r.value;
      if (r.key === "arca_pto_vta") out.ptoVta = r.value;
      if (r.key === "arca_emisor_cond") out.emisorCond = r.value === "6" ? "6" : "1";
    }
  } catch {
    // tabla settings aún no creada
  }
  return out;
});

export async function setSetting(key: string, value: string) {
  const db = await getDb();
  await db.run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    key, value
  );
}

/** Medios de pago habilitados (para el checkout) */
export async function enabledPayments(): Promise<string[]> {
  const f = await getAllFeatures();
  const out: string[] = [];
  if (f.pago_mercado_pago) out.push("Mercado Pago");
  if (f.pago_transferencia) out.push("Transferencia bancaria");
  if (f.pago_tarjeta) out.push("Tarjeta de crédito");
  if (f.pago_efectivo) out.push("Efectivo");
  return out;
}
