# Tablas del panel admin

Usamos [`react-data-table-component`](https://reactdatatable.com/docs) v8 para los data-grids del panel.

## Instalación ya realizada

```bash
npm install react-data-table-component
```

- Dependencia fijada en `package.json`.
- CSS importado una sola vez en `src/app/layout.tsx`:
  `import "react-data-table-component/css";`
- Skill de OpenCode: `.opencode/skills/react-data-table-component/SKILL.md`.
- Wrapper con tema DA-DI, locale `es` y paginación: `src/components/admin/AdminDataTable.tsx`.

## Regla importante

Las páginas de `/admin` son Server Components y leen la base. Pueden pasar **datos**, pero **no funciones** a un Client Component. Por eso las columnas (`selector`, `cell`) se definen siempre en un componente `"use client"`.

```tsx
// page.tsx (server)
import OrdersTable from "@/components/admin/OrdersTable";
const rows = await db.all(/* ... */);
return <OrdersTable rows={rows} />;
```

```tsx
// OrdersTable.tsx (client)
"use client";
import AdminDataTable, { type TableColumn } from "@/components/admin/AdminDataTable";

const columns: TableColumn<Row>[] = [
  { name: "Pedido", selector: (r) => r.id, sortable: true },
  { name: "Cliente", selector: (r) => r.cliente, sortable: true, grow: 2 },
  {
    name: "Acciones",
    cell: (r) => <a href={`/admin/orders/${r.id}`}>Ver</a>,
    button: true,
    ignoreRowClick: true,
  },
];

export default function OrdersTable({ rows }: { rows: Row[] }) {
  return <AdminDataTable columns={columns} data={rows} emptyText="Sin pedidos." />;
}
```

No pasar `columns` desde un Server Component. No volver a importar el CSS. No pasar `theme` ni `customStyles`: ya vienen en el wrapper.

## Opciones habituales

```tsx
<AdminDataTable
  columns={columns}
  data={rows}
  keyField="id"          // opcional
  emptyText="Sin resultados."
  perPage={20}           // default 10
  pagination             // default true; pagination={false} para tablas chicas
  defaultSortFieldId={2} // 1-based
  defaultSortAsc={false}
/>
```

Para filtros externos (tienda, estado, stock bajo), filtrar `rows` antes de pasarlos y usar `paginationResetDefaultPage`.

## Verificación

```bash
npx tsc --noEmit --pretty false
```

En el navegador, con sesión admin: revisar 390/768/1440 px, ordenar, paginar, abrir acciones y confirmar consola sin errores.
