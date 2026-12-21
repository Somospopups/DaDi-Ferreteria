"use client";

import { ShieldCheck } from "lucide-react";
import AdminDataTable, { type TableColumn } from "./AdminDataTable";
import StaffUserActions from "./StaffUserActions";
import { fmtDate } from "@/lib/format";
import {
  FUNCS,
  KIND_LABEL,
  type FuncKey,
  type StaffKind,
} from "@/lib/panel-shared";

export type StaffRow = {
  id: number;
  name: string;
  email: string;
  kind: StaffKind;
  perms: FuncKey[];
  owner: boolean;
  store_name: string | null;
  created_at: string;
};

const KIND_BADGE: Record<StaffKind, string> = {
  administrativo: "bg-navy/10 text-navy",
  caja: "bg-yellow/30 text-ink",
  vendedor: "bg-brand-light text-brand-dark",
};

const funcLabel = (k: FuncKey) => FUNCS.find((f) => f.key === k)?.label ?? k;

const columns: TableColumn<StaffRow>[] = [
  {
    name: "Usuario",
    selector: (r) => r.name,
    cell: (r) => (
      <div className="flex items-center gap-3">
        <span className="sr-only" data-testid={`staff-row-${r.id}`} />
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${r.owner ? "bg-navy" : r.kind === "vendedor" ? "bg-brand" : "bg-amber"}`}>
          {r.name.slice(0, 1)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-800">{r.name}</p>
          <p className="truncate text-xs text-gray-400">{r.email}</p>
        </div>
      </div>
    ),
    sortable: true,
    grow: 2,
    minWidth: "220px",
  },
  {
    name: "Tipo",
    selector: (r) => (r.owner ? "Dueño" : KIND_LABEL[r.kind]),
    cell: (r) =>
      r.owner ? (
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-navy px-2.5 py-1 text-[11px] font-bold text-yellow">
          <ShieldCheck className="h-3 w-3" /> Dueño
        </span>
      ) : (
        <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${KIND_BADGE[r.kind]}`}>
          {KIND_LABEL[r.kind]}
        </span>
      ),
    sortable: true,
    width: "150px",
  },
  {
    name: "Funciones",
    selector: (r) =>
      r.owner ? "Acceso total" : r.perms.length ? r.perms.map(funcLabel).join(", ") : "Sin funciones",
    cell: (r) => {
      if (r.owner) return <span className="text-xs font-bold text-gray-700">Acceso total</span>;
      if (r.perms.length === 0) return <span className="text-xs font-semibold text-gray-400">Sin funciones</span>;
      return (
        <div className="flex flex-wrap gap-1" data-testid={`staff-perms-${r.id}`}>
          {r.perms.map((k) => (
            <span key={k} className="rounded-md bg-gray-100 px-2 py-0.5 text-[10.5px] font-bold text-gray-600">
              {funcLabel(k)}
            </span>
          ))}
        </div>
      );
    },
    sortable: true,
    grow: 2,
  },
  {
    name: "Tienda",
    selector: (r) => r.store_name ?? "—",
    cell: (r) => <span className="block truncate text-xs text-gray-600">{r.store_name ?? "—"}</span>,
    sortable: true,
    minWidth: "140px",
  },
  {
    name: "Registro",
    selector: (r) => r.created_at,
    cell: (r) => <span className="whitespace-nowrap text-xs text-gray-500">{fmtDate(r.created_at)}</span>,
    sortable: true,
    width: "130px",
  },
  {
    name: "Acciones",
    cell: (r) => (
      <div className="flex justify-end">
        <StaffUserActions
          user={{ id: r.id, name: r.name, email: r.email, kind: r.kind, perms: r.perms, owner: r.owner }}
        />
      </div>
    ),
    right: true,
    ignoreRowClick: true,
    width: "120px",
  },
];

export default function StaffTable({ rows }: { rows: StaffRow[] }) {
  return (
    <div data-testid="staff-table">
      <AdminDataTable columns={columns} data={rows} emptyText="Todavía no hay usuarios." />
    </div>
  );
}
