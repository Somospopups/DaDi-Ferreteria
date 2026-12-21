---
name: react-data-table-component
description: Use when adding, replacing, or adjusting data tables in the DA-DI admin panel. Covers the installed react-data-table-component v8 package, the shared AdminDataTable wrapper, the server/client split, columns, cells, sorting, pagination, Spanish locale, and theming.
---

# React Data Table Component — convención del panel DA-DI

## Estado en el proyecto

- Paquete: `react-data-table-component@8.x` (instalado en `package.json`).
- CSS: importado una sola vez en `src/app/layout.tsx` como `react-data-table-component/css`. **No volver a importarlo** en componentes.
- Wrapper compartido: `src/components/admin/AdminDataTable.tsx`.
- Idioma: `es` de `react-data-table-component/locales` ya aplicado en el wrapper.
- Tema: `dadiTheme` + `customStyles` ya aplicados en el wrapper. No hace falta pasar `theme` ni `customStyles` desde cada tabla.

## Regla de oro: Server Component vs Client Component

Las páginas de `/admin` son **Server Components**: leen la base y pueden pasar datos planos, pero **no pueden pasar funciones** a un Client Component.

✅ Correcto:

```tsx
// app/admin/xxx/page.tsx  (Server Component)
import ProductsTable from "@/components/admin/ProductsTable";

const rows = await db.all(/* ... */);
return <ProductsTable rows={rows} />;
```

```tsx
// components/admin/ProductsTable.tsx  (Client Component)
"use client";
import AdminDataTable, { type TableColumn } from "@/components/admin/AdminDataTable";

const columns: TableColumn<Row>[] = [
  { name: "Producto", selector: (r) => r.name, sortable: true },
  { name: "Acciones", cell: (r) => <Link href={`/admin/products/${r.id}`}>Editar</Link> },
];

export default function ProductsTable({ rows }: { rows: Row[] }) {
  return <AdminDataTable columns={columns} data={rows} />;
}
```

❌ Incorrecto: definir `columns` con `cell`/`selector` en la página server y pasarlos como prop. Next.js falla porque las funciones no son serializables.

## Uso básico del wrapper

```tsx
<AdminDataTable
  columns={columns}
  data={rows}
  keyField="id"          // opcional; por defecto "id"
  emptyText="Sin pedidos."
  perPage={20}           // opcional; por defecto 10
  pagination             // por defecto true
/>
```

Para una tabla chica sin paginación:

```tsx
<AdminDataTable columns={columns} data={rows} pagination={false} />
```

## Definir columnas

- `selector`: valor para mostrar **y** ordenar. Si la columna es `sortable`, devolver un primitivo (`string | number | boolean`), no JSX.
- `cell`: renderer completo cuando necesitás JSX (links, badges, botones). Se puede combinar con `selector` para que el orden funcione.
- `name`: texto del encabezado; también acepta JSX.
- `sortable: true`: habilita orden client-side.
- `sortFunction`: comparador custom; implica `sortable`.
- `width`, `minWidth`, `maxWidth`, `grow`, `right`, `center`, `wrap`: control de layout.
- `filterable: true`: activa el filtro de columna (v8).

Ejemplo:

```tsx
const columns: TableColumn<Order>[] = [
  { name: "Pedido", selector: (r) => r.id, sortable: true, width: "90px" },
  { name: "Cliente", selector: (r) => r.customer, sortable: true, grow: 2 },
  {
    name: "Total",
    selector: (r) => r.total,           // número: ordena bien
    cell: (r) => fmtARS(r.total),       // JSX/texto formateado
    sortable: true,
    right: true,
  },
  {
    name: "Estado",
    selector: (r) => r.statusLabel,
    cell: (r) => <StatusPill status={r.status} />,
    sortable: true,
  },
  {
    name: "Acciones",
    cell: (r) => (
      <Link className="font-bold text-brand hover:underline" href={`/admin/orders/${r.id}`}>
        Ver
      </Link>
    ),
    ignoreRowClick: true,
    button: true,
  },
];
```

Si el valor ya es un número para ordenar pero querés formatearlo, usar `selector` + `cell` como arriba. `format` existe, pero `selector` + `cell` es más explícito y reutilizable.

## Paginación, orden y estado vacío

El wrapper ya setea:

- `localization={es}` → “Filas por página:”, “de”, etc.
- `paginationRowsPerPageOptions={[10, 20, 50]}`.
- `highlightOnHover` y `striped`.
- `noDataComponent` a partir de `emptyText`.

Opciones que podés pasar desde cada tabla:

```tsx
<AdminDataTable
  columns={columns}
  data={rows}
  defaultSortFieldId={2}     // id de columna (1-based)
  defaultSortAsc={false}
  paginationPerPage={25}
  paginationResetDefaultPage // útil cuando cambia un filtro externo
/>
```

Si la tabla depende de un filtro externo (select de tienda, stock bajo, etc.), filtrar `rows` antes de pasarlos a `AdminDataTable` y agregar `paginationResetDefaultPage` para volver a la página 1.

## Estilos

No modificar `createTheme` ni `customStyles` en cada tabla. Si hace falta un ajuste visual puntual:

- Usar clases Tailwind dentro de `cell` (por ejemplo `text-brand`, `text-xs`, `font-bold`).
- Para estilos condicionales por fila, pasar `conditionalRowStyles` desde la tabla client:

```tsx
const conditionalRowStyles = [
  {
    when: (r) => r.status === "pendiente",
    style: { backgroundColor: "#fffbeb" },
  },
];
```

## Tablas que NO se convierten

Estas son tablas de **documento/imprimible**, no data-grids. Se dejan con `<table>` normal:

- `src/components/admin/ComprobanteInline.tsx` (factura/nota de crédito).
- `src/components/store/PublicComprobante.tsx` (comprobante público por token).

Tampoco se migran tablas de la tienda pública (`src/app/(store)/cuenta/pedidos`, `VidrieraVanguardia`) salvo pedido explícito.

## Verificación obligatoria

Después de tocar una tabla:

```bash
npx tsc --noEmit --pretty false
```

Y en el navegador, con sesión admin:

- 390 / 768 / 1440 px sin `scrollWidth > clientWidth`.
- Ordenar, paginar y abrir un link de acción.
- Sin errores en consola.

## Referencias

- Docs: https://reactdatatable.com/docs
- GitHub: https://github.com/jbetancur/react-data-table-component
- npm: https://www.npmjs.com/package/react-data-table-component
