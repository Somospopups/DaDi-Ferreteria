/**
 * v28 — Constantes compartidas del panel (seguras para cliente y servidor).
 * Sin acceso a base de datos: se pueden importar desde componentes "use client".
 */
import type { SessionPayload } from "./session";

export type StaffKind = "administrativo" | "caja" | "vendedor";

export type FuncKey = "productos" | "pedidos" | "clientes" | "facturacion" | "gastos";

export const FUNCS: { key: FuncKey; label: string; desc: string }[] = [
  { key: "productos", label: "Productos", desc: "Catálogo, precios, stock, tiendas/proveedores e importar listas" },
  { key: "pedidos", label: "Pedidos", desc: "Ver los pedidos y cambiar su estado" },
  { key: "clientes", label: "Clientes", desc: "Fichas de clientes, remitos, notas de crédito y anotaciones" },
  { key: "facturacion", label: "Facturación", desc: "Facturas ARCA, facturas internas, PDFs y notas de crédito" },
  { key: "gastos", label: "Rendición de gastos", desc: "Cargar gastos propios y consultar su estado" },
];

export const FUNC_KEYS: FuncKey[] = FUNCS.map((f) => f.key);

export const KIND_LABEL: Record<StaffKind, string> = {
  administrativo: "Administrativo",
  caja: "Caja",
  vendedor: "Vendedor",
};

export const KIND_DESC: Record<StaffKind, string> = {
  administrativo: "Maneja todo el panel: productos, pedidos, clientes y facturación.",
  caja: "Cobra y factura: pedidos, clientes y facturación (sin productos).",
  vendedor: "Vende en mostrador y online: productos, pedidos, clientes y facturación.",
};

/** Funciones predeterminadas de cada tipo de usuario del panel. */
export const PRESETS: Record<StaffKind, FuncKey[]> = {
  administrativo: ["productos", "pedidos", "clientes", "facturacion"],
  caja: ["pedidos", "clientes", "facturacion"],
  vendedor: ["productos", "pedidos", "clientes", "facturacion"],
};

export function isStaffKind(v: unknown): v is StaffKind {
  return v === "administrativo" || v === "caja" || v === "vendedor";
}

/** Lee el JSON de permisos guardado (o null si nunca se personalizó). */
export function parsePerms(raw: unknown): FuncKey[] | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return null;
    const out = arr.filter((k): k is FuncKey => typeof k === "string" && (FUNC_KEYS as string[]).includes(k));
    return Array.from(new Set(out));
  } catch {
    return null;
  }
}

export type StaffUserRow = {
  role: string;
  is_owner?: number | null;
  staff_kind?: string | null;
  perms?: string | null;
};

/** Resuelve dueño / tipo / funciones efectivas de una fila de `users`. */
export function resolveStaff(row: StaffUserRow): { owner: boolean; kind: StaffKind; perms: FuncKey[] } {
  const owner = Number(row.is_owner ?? 0) === 1;
  const kind: StaffKind = isStaffKind(row.staff_kind)
    ? row.staff_kind
    : row.role === "vendor"
      ? "vendedor"
      : "administrativo";
  const perms = owner ? [...FUNC_KEYS] : (parsePerms(row.perms) ?? [...PRESETS[kind]]);
  return { owner, kind, perms };
}

/** Usuario del panel tal como viaja a la UI (dueño + tipo + funciones). */
export type PanelUser = SessionPayload & {
  /** ¿Es el dueño? Acceso total, único que gestiona usuarios y Super Admin. */
  owner: boolean;
  /** Tipo de usuario del panel (para mostrar: Dueño / Administrativo / Caja / Vendedor). */
  kind: StaffKind;
  /** Funciones habilitadas (siempre todas para el dueño). */
  perms: FuncKey[];
};

/** Ruta del panel que corresponde a cada función (para filtrar el menú y redirigir). */
export const FUNC_PATH: Record<FuncKey, string> = {
  productos: "/admin/products",
  pedidos: "/admin/orders",
  clientes: "/admin/clientes",
  facturacion: "/admin/facturacion",
  gastos: "/admin/gastos",
};

/** Primera pantalla del panel que este usuario puede abrir (para redirigir si le falta una función). */
export function homeFor(user: { owner: boolean; perms: FuncKey[] }): string {
  if (user.owner) return "/admin";
  for (const f of FUNC_KEYS) {
    if (user.perms.includes(f)) return FUNC_PATH[f];
  }
  return "/admin";
}

/** Igual que homeFor pero tomando directo la fila de `users` (login). */
export function homeFromRow(row: StaffUserRow): string {
  const { owner, perms } = resolveStaff(row);
  return homeFor({ owner, perms });
}
