"use client";

import Link from "next/link";
import { ArrowRight, Store, Truck } from "lucide-react";
import AdminDataTable, { type TableColumn } from "./AdminDataTable";
import {
  fmtARS,
  fmtDate,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
  type OrderStatus,
} from "@/lib/format";

type Row = {
  id: number;
  user_name?: string;
  user_email?: string;
  created_at: string;
  delivery_method: string | null;
  city: string | null;
  payment_method: string | null;
  total: number;
  status: string;
};

const deliveryLabel = (r: Row) =>
  r.delivery_method === "envio" ? r.city ?? "Envío" : "Retiro";

const columns: TableColumn<Row>[] = [
  {
    name: "Pedido",
    selector: (r) => r.id,
    cell: (r) => <span className="font-bold text-navy">#{r.id}</span>,
    sortable: true,
    width: "95px",
  },
  {
    name: "Cliente",
    selector: (r) => r.user_name ?? "",
    cell: (r) => (
      <div className="min-w-0">
        <p className="truncate font-semibold text-gray-800">{r.user_name ?? "—"}</p>
        <p className="truncate text-xs text-gray-400">{r.user_email ?? "—"}</p>
      </div>
    ),
    sortable: true,
    grow: 2,
    minWidth: "220px",
  },
  {
    name: "Fecha",
    selector: (r) => r.created_at,
    cell: (r) => <span className="whitespace-nowrap text-gray-500">{fmtDate(r.created_at)}</span>,
    sortable: true,
    width: "150px",
  },
  {
    name: "Entrega",
    selector: deliveryLabel,
    cell: (r) => (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-gray-600">
        {r.delivery_method === "envio" ? (
          <Truck className="h-3.5 w-3.5 shrink-0 text-gray-400" />
        ) : (
          <Store className="h-3.5 w-3.5 shrink-0 text-gray-400" />
        )}
        <span className="truncate">{deliveryLabel(r)}</span>
      </span>
    ),
    sortable: true,
    minWidth: "140px",
  },
  {
    name: "Pago",
    selector: (r) => r.payment_method ?? "—",
    cell: (r) => <span className="whitespace-nowrap text-xs text-gray-500">{r.payment_method ?? "—"}</span>,
    sortable: true,
    width: "130px",
  },
  {
    name: "Total",
    selector: (r) => r.total,
    cell: (r) => <span className="whitespace-nowrap font-extrabold text-gray-800">{fmtARS(r.total)}</span>,
    sortable: true,
    right: true,
    width: "140px",
  },
  {
    name: "Estado",
    selector: (r) => ORDER_STATUS_LABEL[r.status as OrderStatus] ?? r.status,
    cell: (r) => (
      <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${ORDER_STATUS_STYLE[r.status as OrderStatus] ?? "bg-gray-100 text-gray-600"}`}>
        {ORDER_STATUS_LABEL[r.status as OrderStatus] ?? r.status}
      </span>
    ),
    sortable: true,
    width: "150px",
  },
  {
    name: "Acciones",
    cell: (r) => (
      <Link
        href={`/admin/orders/${r.id}`}
        className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-xs font-bold text-brand hover:underline"
      >
        Gestionar <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    ),
    right: true,
    ignoreRowClick: true,
    width: "130px",
  },
];

export default function OrdersTable({ rows }: { rows: Row[] }) {
  return (
    <AdminDataTable
      columns={columns}
      data={rows}
      defaultSortFieldId={3}
      defaultSortAsc={false}
      emptyText="No hay pedidos con este filtro."
    />
  );
}
