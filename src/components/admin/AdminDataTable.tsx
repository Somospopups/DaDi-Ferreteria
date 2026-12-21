"use client";

import DataTable, {
  createTheme,
  type TableColumn,
  type TableProps,
  type TableStyles,
} from "react-data-table-component";
import { es } from "react-data-table-component/locales";

/**
 * Tema DA-DI para react-data-table-component v8.
 * Se registra una vez a nivel de módulo; no hace falta ThemeProvider.
 */
const dadiTheme = createTheme(
  {
    primary: "#23a915",
    text: { primary: "#131313", secondary: "#6b7280", disabled: "#9ca3af" },
    background: { default: "#ffffff", header: "#f9fafb", footer: "#ffffff" },
    context: { background: "#f2faef", text: "#1b7d0f" },
    divider: { default: "#eae5da" },
    button: {
      default: "#6b7280",
      focus: "#23a915",
      hover: "#1b7d0f",
      disabled: "#d1d5db",
    },
    selected: { default: "#e4f6df", text: "#131313" },
    highlightOnHover: { default: "#f2faef", text: "#131313" },
    striped: { default: "#faf7f2", text: "#131313" },
    spacing: { rowHeight: "52px", headerHeight: "44px", cellPaddingX: "20px" },
    typography: {
      fontFamily: "var(--font-sans)",
      fontSize: "13px",
      fontSizeHeader: "11px",
    },
    shape: { borderRadius: "6px" },
  },
  "default",
);

/** Ajustes finos por región: se mezclan encima del tema. */
const customStyles: TableStyles = {
  table: { style: { minWidth: "100%" } },
  headRow: {
    style: {
      minHeight: "44px",
      borderBottomWidth: "1px",
      borderBottomColor: "#eae5da",
    },
  },
  headCells: {
    style: {
      paddingLeft: "20px",
      paddingRight: "20px",
      color: "#6b7280",
      fontWeight: 700,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
    },
  },
  cells: {
    style: {
      paddingLeft: "20px",
      paddingRight: "20px",
      color: "#131313",
    },
  },
  rows: {
    style: { minHeight: "52px", borderBottomColor: "#eae5da" },
    highlightOnHoverStyle: { backgroundColor: "#f2faef" },
    stripedStyle: { backgroundColor: "#faf7f2" },
  },
  pagination: {
    style: {
      minHeight: "52px",
      borderTopWidth: "1px",
      borderTopColor: "#eae5da",
      color: "#6b7280",
      fontSize: "12px",
    },
    pageButtonsStyle: {
      borderRadius: "6px",
      height: "28px",
      fill: "#23a915",
      color: "#23a915",
    },
  },
  noData: {
    style: { padding: "32px 20px", color: "#9ca3af", fontSize: "13px" },
  },
};

type AdminDataTableProps<T> = Omit<
  TableProps<T>,
  | "columns"
  | "data"
  | "theme"
  | "customStyles"
  | "localization"
  | "paginationComponentOptions"
  | "noDataComponent"
> & {
  columns: TableColumn<T>[];
  data: T[];
  /** Texto cuando no hay filas. */
  emptyText?: string;
  /** Filas por página por defecto (se puede sobrescribir con paginationPerPage). */
  perPage?: number;
};

/**
 * DataTable del panel con tema, localización y paginación DA-DI.
 *
 * Importante: este archivo es cliente. Las páginas server pueden pasar datos
 * (objetos planos), pero NUNCA funciones en `columns`: las columnas se definen
 * dentro de un componente "use client" que renderiza este wrapper.
 */
export default function AdminDataTable<T>({
  columns,
  data,
  emptyText = "No hay registros para mostrar.",
  perPage = 10,
  pagination = true,
  paginationPerPage,
  ...rest
}: AdminDataTableProps<T>) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-[#eae5da] bg-white">
      <DataTable<T>
        columns={columns}
        data={data}
        theme={dadiTheme}
        customStyles={customStyles}
        localization={es}
        pagination={pagination}
        paginationPerPage={paginationPerPage ?? perPage}
        paginationRowsPerPageOptions={[10, 20, 50]}
        paginationComponentOptions={{
          rowsPerPageText: "Filas por página:",
          rangeSeparatorText: "de",
          noRowsPerPage: false,
          selectAllRowsItem: false,
        }}
        noDataComponent={
          <div className="px-5 py-8 text-center text-sm text-gray-400">
            {emptyText}
          </div>
        }
        highlightOnHover
        striped
        {...rest}
      />
    </div>
  );
}

export type { ConditionalStyles, TableColumn } from "react-data-table-component";
