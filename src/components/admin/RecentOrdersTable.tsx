"use client";

import Link from "next/link";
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
  created_at: string;
  total: number;
  status: string;
};

const columns: TableColumn<Row>[] = [
  {
    name: "Pedido",
    selector: (r) => r.id,
    cell: (r) => (
      <Link href={`/admin/orders/${r.id}`} className="cursor-pointer font-bold text-navy hover:underline">
        #{r.id}
      </Link>
    ),
    sortable: true,
    width: "100px",
  },
  {
    name: "Cliente",
    selector: (r) => r.user_name ?? "—",
    cell: (r) => <span className="block truncate font-medium text-gray-800">{r.user_name ?? "—"}</span>,
    sortable: true,
    grow: 2,
    minWidth: "180px",
  },
  {
    name: "Fecha",
    selector: (r) => r.created_at,
    cell: (r) => <span className="whitespace-nowrap text-gray-500">{fmtDate(r.created_at)}</span>,
    sortable: true,
    width: "140px",
  },
  {
    name: "Total",
    selector: (r) => r.total,
    cell: (r) => <span className="whitespace-nowrap font-semibold text-gray-800">{fmtARS(r.total)}</span>,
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
];

export default function RecentOrdersTable({ rows }: { rows: Row[] }) {
  return <AdminDataTable columns={columns} data={rows} pagination={false} emptyText="Sin pedidos." />;
}
