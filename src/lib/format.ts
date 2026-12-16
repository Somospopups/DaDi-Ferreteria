export const fmtARS = (n: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  })
    .format(n ?? 0)
    .replace(/\u00A0/g, " ");

export const fmtNumber = (n: number) =>
  new Intl.NumberFormat("es-AR").format(n ?? 0);

export function fmtDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d =
    typeof value === "string"
      ? new Date(value.includes("T") ? value : value.replace(" ", "T") + "Z")
      : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(d);
}

export function fmtDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d =
    typeof value === "string"
      ? new Date(value.includes("T") ? value : value.replace(" ", "T") + "Z")
      : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(d);
}

/** Normaliza texto para b��squedas: min��sculas y sin acentos (latex == lǭtex). */
export function foldText(input: string | null | undefined): string {
  return String(input ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "")
    .slice(0, 80);
}

export const ORDER_STATUSES = [
  "pendiente",
  "confirmado",
  "en_preparacion",
  "enviado",
  "entregado",
  "cancelado",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pendiente: "Pendiente",
  confirmado: "Confirmado",
  en_preparacion: "En preparación",
  enviado: "Enviado",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

export const ORDER_STATUS_STYLE: Record<OrderStatus, string> = {
  pendiente: "bg-amber-100 text-amber-800",
  confirmado: "bg-sky-100 text-sky-800",
  en_preparacion: "bg-indigo-100 text-indigo-800",
  enviado: "bg-violet-100 text-violet-800",
  entregado: "bg-emerald-100 text-emerald-800",
  cancelado: "bg-rose-100 text-rose-700",
};

export const UNITS = [
  "unidad",
  "bolsa",
  "m²",
  "m³",
  "metro",
  "kg",
  "rollo",
  "caja",
  "pallet",
  "servicio",
] as const;

export const PAYMENT_METHODS = [
  "Mercado Pago",
  "Transferencia bancaria",
  "Tarjeta de crédito",
  "Efectivo",
] as const;

export const ROLE_LABEL: Record<string, string> = {
  admin: "Administrador",
  vendor: "Vendedor",
  buyer: "Comprador",
};

export const STORE_TYPE_LABEL: Record<string, string> = {
  fabricante: "Fabricante",
  distribuidor: "Distribuidor",
};

export const FREE_SHIPPING_FROM = 800000;
export const SHIPPING_COST = 35000;

export function shippingFor(subtotal: number, delivery: string): number {
  if (delivery !== "envio") return 0;
  if (subtotal >= FREE_SHIPPING_FROM) return 0;
  return SHIPPING_COST;
}
