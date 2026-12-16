import Link from "next/link";
import { DollarSign, ShoppingCart, Package, Users, TrendingUp, AlertTriangle, ArrowRight, Clock } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { panelStats, salesByMonth, topProducts, listOrdersPanel } from "@/lib/queries";
import { fmtARS, fmtDate, ORDER_STATUS_LABEL, ORDER_STATUS_STYLE, type OrderStatus } from "@/lib/format";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard — Admin" };

const MONTH_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export default async function AdminDashboard() {
  const session = await requirePanelUser();
  const isVendor = session.role === "vendor";
  // v34: todas las lecturas del dashboard salen JUNTAS (un solo viaje a la base)
  const [stats, months, top, recentOrders, store] = await Promise.all([
    panelStats(session.role, session.storeId),
    salesByMonth(isVendor ? session.storeId : null),
    topProducts(isVendor ? session.storeId : null, 5),
    listOrdersPanel(isVendor ? session.storeId : null, { limit: 6 }),
    (async () => {
      if (!(isVendor && session.storeId)) return null;
      const db = await getDb();
      return (await db.get("SELECT * FROM stores WHERE id = ?", session.storeId)) as { name: string; city: string | null; type: string } | undefined ?? null;
    })(),
  ]);

  const maxMonth = Math.max(1, ...months.map((m) => m.total));
  const maxTop = Math.max(1, ...top.map((t) => t.total));

  const cards = isVendor
    ? [
        { label: "Ventas totales", value: fmtARS(stats.salesTotal), sub: "Pedidos no cancelados", icon: DollarSign, color: "bg-brand-light text-brand" },
        { label: "Ventas del mes", value: fmtARS(stats.salesMonth), sub: "Mes en curso", icon: TrendingUp, color: "bg-yellow/15 text-amber" },
        { label: "Pedidos recibidos", value: String(stats.ordersCount), sub: `${stats.pendingOrders} en curso`, icon: ShoppingCart, color: "bg-yellow/30 text-ink" },
        { label: "Productos publicados", value: String(stats.productsCount), sub: `${stats.stockUnits.toLocaleString("es-AR")} unidades en stock`, icon: Package, color: "bg-brand-light text-brand-dark" },
      ]
    : [
        { label: "Ventas totales", value: fmtARS(stats.salesTotal), sub: "Todos los vendedores", icon: DollarSign, color: "bg-brand-light text-brand" },
        { label: "Ventas del mes", value: fmtARS(stats.salesMonth), sub: "Mes en curso", icon: TrendingUp, color: "bg-yellow/15 text-amber" },
        { label: "Pedidos", value: String(stats.ordersCount), sub: `${stats.pendingOrders} pendientes de gestión`, icon: ShoppingCart, color: "bg-yellow/30 text-ink" },
        { label: "Compradores", value: String(stats.customersCount), sub: `${stats.vendorsCount ?? 0} vendedores activos`, icon: Users, color: "bg-brand-light text-brand-dark" },
      ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">
            {isVendor ? `Panel de ${store?.name ?? "mi tienda"}` : "Resumen del ecosistema"}
          </h2>
          <p className="text-sm text-gray-500">
            {isVendor
              ? `Tienda oficial · ${store?.city ?? "Argentina"}`
              : "Vista general de ventas, pedidos y vendedores de la plataforma."}
          </p>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-gray-400">{c.label}</p>
                <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-gray-900">{c.value}</p>
                <p className="mt-0.5 text-xs text-gray-500">{c.sub}</p>
              </div>
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.color}`}>
                <c.icon className="h-5 w-5" />
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        {/* Sales chart */}
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-gray-900">Ventas por mes</h3>
              <p className="text-xs text-gray-500">Últimos {months.length} meses · pedidos no cancelados</p>
            </div>
            <span className="rounded-lg bg-brand-light px-2.5 py-1 text-xs font-bold text-brand">ARS</span>
          </div>
          {months.length === 0 ? (
            <p className="py-14 text-center text-sm text-gray-400">Sin ventas registradas.</p>
          ) : (
            <div className="flex items-end gap-3">
              {months.map((m) => {
                const mi = Number(m.month.slice(5, 7)) - 1;
                const h = Math.max(6, Math.round((m.total / maxMonth) * 180));
                return (
                  <div key={m.month} className="group flex flex-1 flex-col items-center justify-end gap-1.5">
                    <span className="text-[10px] font-bold text-gray-500">{fmtARS(m.total)}</span>
                    <div className="flex w-full max-w-14 items-end justify-center" style={{ height: 180 }}>
                      <div className="w-full rounded-t-lg bg-yellow transition group-hover:bg-yellow-dark" style={{ height: h }} />
                    </div>
                    <span className="text-[11px] font-semibold text-gray-500">{MONTH_SHORT[mi]}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Top products */}
        <section className="card p-5">
          <h3 className="mb-4 font-bold text-gray-900">Productos más vendidos</h3>
          {top.length === 0 ? (
            <p className="py-14 text-center text-sm text-gray-400">Sin datos todavía.</p>
          ) : (
            <ol className="space-y-3">
              {top.map((t, i) => (
                <li key={t.name} className="flex items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-bold text-gray-600">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-800">{t.name}</p>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full bg-yellow" style={{ width: `${(t.total / maxTop) * 100}%` }} />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-extrabold text-gray-900">{fmtARS(t.total)}</p>
                    <p className="text-[11px] text-gray-400">{t.qty} u.</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        {/* Recent orders */}
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <h3 className="font-bold text-gray-900">Pedidos recientes</h3>
            <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
              Ver todos <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto thin-scroll">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-y border-gray-100 bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-5 py-2.5">Pedido</th>
                  <th className="px-5 py-2.5">Cliente</th>
                  <th className="px-5 py-2.5">Fecha</th>
                  <th className="px-5 py-2.5">Total</th>
                  <th className="px-5 py-2.5">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {recentOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-gray-50/60">
                    <td className="px-5 py-3">
                      <Link href={`/admin/orders/${o.id}`} className="font-bold text-navy hover:underline">#{o.id}</Link>
                    </td>
                    <td className="px-5 py-3 text-gray-700">{o.user_name}</td>
                    <td className="px-5 py-3 text-gray-500">{fmtDate(o.created_at)}</td>
                    <td className="px-5 py-3 font-semibold">{fmtARS(o.total)}</td>
                    <td className="px-5 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${ORDER_STATUS_STYLE[o.status as OrderStatus] ?? "bg-gray-100 text-gray-600"}`}>
                        {ORDER_STATUS_LABEL[o.status as OrderStatus] ?? o.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {recentOrders.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-sm text-gray-400">Sin pedidos.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Alerts / shortcuts */}
        <section className="space-y-4">
          {isVendor ? (
            <div className="card p-5">
              <h3 className="mb-3 flex items-center gap-2 font-bold text-gray-900"><AlertTriangle className="h-5 w-5 text-amber-500" /> Alertas de stock</h3>
              <p className="text-sm text-gray-600">
                Tenés <b className="text-amber-600">{stats.lowStock}</b> productos con stock menor a 30 unidades.
              </p>
              <Link href="/admin/products?low=1" className="btn-outline mt-3 w-full">Revisar inventario</Link>
            </div>
          ) : (
            <div className="card p-5">
              <h3 className="mb-3 flex items-center gap-2 font-bold text-gray-900"><Clock className="h-5 w-5 text-amber" /> Bandeja de pedidos</h3>
              <p className="text-sm text-gray-600">
                Hay <b className="text-amber">{stats.pendingOrders}</b> pedidos pendientes o en preparación.
              </p>
              <Link href="/admin/orders?status=pendiente" className="btn-outline mt-3 w-full">Ver pedidos pendientes</Link>
            </div>
          )}
          <div className="card p-5">
            <h3 className="mb-3 font-bold text-gray-900">Accesos rápidos</h3>
            <div className="grid grid-cols-2 gap-2 text-sm">
              {(session.owner || session.perms.includes("productos")) && (
                <Link href="/admin/products/new" className="rounded-lg border border-gray-200 px-3 py-2.5 font-semibold text-gray-700 hover:border-brand hover:text-brand">+ Nuevo producto</Link>
              )}
              {(session.owner || session.perms.includes("pedidos")) && (
                <Link href="/admin/orders" className="rounded-lg border border-gray-200 px-3 py-2.5 font-semibold text-gray-700 hover:border-brand hover:text-brand">Pedidos</Link>
              )}
              {(session.owner || session.perms.includes("clientes")) && (
                <Link href="/admin/clientes" className="rounded-lg border border-gray-200 px-3 py-2.5 font-semibold text-gray-700 hover:border-brand hover:text-brand">Clientes</Link>
              )}
              {session.owner && (
                <Link href="/admin/customers" className="rounded-lg border border-gray-200 px-3 py-2.5 font-semibold text-gray-700 hover:border-brand hover:text-brand">Equipo</Link>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
