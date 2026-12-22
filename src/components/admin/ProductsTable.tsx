"use client";

import Link from "next/link";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import AdminDataTable, { type TableColumn } from "./AdminDataTable";
import ProductRowActions from "./ProductRowActions";
import { ProductThumb } from "@/components/store/ProductThumb";
import { fmtARS } from "@/lib/format";

type Row = {
  id: number;
  name: string;
  brand: string | null;
  sku: string | null;
  price: number;
  unit: string;
  stock: number;
  image: string | null;
  active: number;
  featured: number;
  store_id: number;
  store_name: string;
  category_name: string | null;
};

type Props = {
  rows: Row[];
  total: number;
  page: number;
  perPage: number;
  sort: string;
  dir: "asc" | "desc";
  /** URL con los filtros activos, sin `page`, `perPage`, `sort` ni `dir`. */
  baseHref: string;
  showStore?: boolean;
};

function buildColumns(showStore: boolean): TableColumn<Row>[] {
  const cols: TableColumn<Row>[] = [
    {
      id: "name",
      name: "Producto",
      sortField: "name",
      selector: (p) => p.name,
      cell: (p) => (
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-gray-100">
            <ProductThumb image={p.image} name={p.name} className="h-full w-full" />
          </div>
          <div className="min-w-0">
            <p className="line-clamp-1 max-w-[300px] font-semibold text-gray-800">{p.name}</p>
            <p className="text-xs text-gray-400">
              {p.brand ?? "Sin marca"}{p.sku ? ` · Cód. ${p.sku}` : ""} · ID {p.id}
            </p>
          </div>
        </div>
      ),
      sortable: true,
      grow: 2,
    },
  ];
  if (showStore) {
    cols.push({
      id: "store",
      name: "Tienda",
      sortField: "store",
      selector: (p) => p.store_name,
      cell: (p) => <span className="block truncate text-gray-600">{p.store_name}</span>,
      sortable: true,
      minWidth: "140px",
    });
  }
  cols.push(
    {
      id: "category",
      name: "Categoría",
      sortField: "category",
      selector: (p) => p.category_name ?? "",
      cell: (p) => <span className="block truncate text-xs text-gray-500">{p.category_name ?? "—"}</span>,
      sortable: true,
      minWidth: "150px",
    },
    {
      id: "price",
      name: "Precio",
      sortField: "price",
      selector: (p) => p.price,
      cell: (p) => <span className="whitespace-nowrap font-semibold text-gray-800">{fmtARS(p.price)}</span>,
      sortable: true,
      right: true,
      width: "130px",
    },
    {
      id: "stock",
      name: "Stock",
      sortField: "stock",
      selector: (p) => p.stock,
      cell: (p) => (
        <span className={`whitespace-nowrap font-bold ${p.stock < 30 ? "text-amber-600" : "text-gray-800"}`}>
          {p.stock.toLocaleString("es-AR")}
        </span>
      ),
      sortable: true,
      right: true,
      width: "110px",
    },
    {
      id: "active",
      name: "Estado",
      sortField: "active",
      selector: (p) => (p.active ? "Activo" : "Inactivo"),
      cell: (p) =>
        p.active ? (
          <span className="inline-flex whitespace-nowrap rounded-full bg-brand-light px-2.5 py-1 text-[11px] font-bold text-brand-dark">Activo</span>
        ) : (
          <span className="inline-flex whitespace-nowrap rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-bold text-gray-500">Inactivo</span>
        ),
      sortable: true,
      center: true,
      width: "120px",
    },
    {
      name: "Acciones",
      cell: (p) => (
        <div className="flex items-center justify-end gap-1">
          <Link
            href={`/admin/products/${p.id}`}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg p-2 text-gray-500 transition hover:bg-brand-light hover:text-brand"
            title="Editar"
          >
            <Pencil className="h-4 w-4" />
          </Link>
          <ProductRowActions id={p.id} active={Boolean(p.active)} name={p.name} />
        </div>
      ),
      right: true,
      ignoreRowClick: true,
      width: "120px",
    }
  );
  return cols;
}

export default function ProductsTable({ rows, total, page, perPage, sort, dir, baseHref, showStore = true }: Props) {
  const columns = buildColumns(showStore);
  const router = useRouter();
  const lastSortHref = useRef<string | null>(null);

  const hrefFor = (nextPage: number, nextPerPage: number) => {
    const u = new URL(baseHref, window.location.origin);
    if (nextPerPage === 100) u.searchParams.delete("perPage");
    else u.searchParams.set("perPage", String(nextPerPage));
    if (nextPage > 1) u.searchParams.set("page", String(nextPage));
    else u.searchParams.delete("page");
    return `${u.pathname}${u.search}`;
  };

  const push = (href: string) => {
    if (href === `${window.location.pathname}${window.location.search}`) return;
    router.push(href);
  };

  return (
    <AdminDataTable
      columns={columns}
      data={rows}
      defaultSortFieldId={sort}
      defaultSortAsc={dir === "asc"}
      sortServer
      onSort={(column, direction) => {
        const field = String(column.sortField ?? column.id ?? "");
        if (!field) return;
        const u = new URL(baseHref, window.location.origin);
        u.searchParams.set("sort", field);
        u.searchParams.set("dir", String(direction) === "asc" ? "asc" : "desc");
        u.searchParams.delete("page");
        const href = `${u.pathname}${u.search}`;
        if (lastSortHref.current === href) return;
        lastSortHref.current = href;
        push(href);
      }}
      pagination
      paginationServer
      paginationTotalRows={total}
      paginationPage={page}
      paginationPerPage={perPage}
      paginationRowsPerPageOptions={[25, 50, 100]}
      onChangePage={(nextPage) => {
        // El mount dispara onChangePage con la página actual; no navegar en ese caso.
        if (nextPage === page) return;
        push(hrefFor(nextPage, perPage));
      }}
      onChangeRowsPerPage={(nextPerPage) => {
        // El mount dispara onChangeRowsPerPage con el tamaño actual; no navegar en ese caso.
        if (nextPerPage === perPage) return;
        push(hrefFor(1, nextPerPage));
      }}
      emptyText="No hay productos con estos filtros."
    />
  );
}
