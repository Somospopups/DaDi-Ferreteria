import Link from "next/link";
import { AlertTriangle, ArrowRight, Clock } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { panelStats, salesByMonth, salesByDayCurrentMonth, topProducts, listOrdersPanel } from "@/lib/queries";
import { fmtARS } from "@/lib/format";
import { getDb } from "@/lib/db";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import RecentOrdersTable from "@/components/admin/RecentOrdersTable";
import DashboardKpiCards, { type KpiCardDef } from "@/components/admin/DashboardKpiCards";
import SalesMonthChart from "@/components/admin/SalesMonthChart";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard — Admin" };

const MONTH_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export default async function AdminDashboard() {
  const session = await requirePanelUser();
  const isVendor = session.role === "vendor";
  const storeScopeId = session.storeId ?? null;
  // Dueño/admin: vista global. Vendedor: solo su propia operación (sus ventas/tienda).
  const statsScopeId = session.owner ? null : storeScopeId;
  // v34: todas las lecturas del dashboard salen JUNTAS (un solo viaje a la base)
  const [stats, months, monthDays, top, recentOrders, store] = await Promise.all([
    panelStats(session.role, statsScopeId),
    salesByMonth(statsScopeId),
    salesByDayCurrentMonth(statsScopeId),
    topProducts(statsScopeId, 5),
    listOrdersPanel(statsScopeId, { limit: 6 }),
    (async () => {
      if (!storeScopeId) return null;
      const db = await getDb();
      return (await db.get("SELECT * FROM stores WHERE id = ?", storeScopeId)) as { name: string; city: string | null; type: string } | undefined ?? null;
    })(),
  ]);

  // Single-store: productos/clientes se normalizan para todos. Las ventas se diferencian por rol.
  const productStats = await (async () => {
    const db = await getDb();
    return (await db.get(
      "SELECT COUNT(*) AS c, SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END) AS out, SUM(CASE WHEN featured = 1 THEN 1 ELSE 0 END) AS promo FROM products WHERE active = 1"
    )) as { c: number; out: number; promo: number } | undefined;
  })();
  const productsCount = productStats?.c ?? stats.productsCount;
  const outOfStock = productStats?.out ?? stats.outOfStock;
  const promoCount = productStats?.promo ?? stats.promoCount;

  const maxMonth = Math.max(1, ...months.map((m) => m.total));
  const maxTop = Math.max(1, ...top.map((t) => t.total));

  const monthLabel = (ym: string) => {
    const mi = Number(ym.slice(5, 7)) - 1;
    return `${MONTH_SHORT[mi] ?? ym} ${ym.slice(2, 4)}`;
  };
  const revenueSeries = months.map((m) => ({ label: monthLabel(m.month), value: m.total }));
  const ordersSeries = months.map((m) => ({ label: monthLabel(m.month), value: m.orders }));
  const dayLabel = (ymd: string) => {
    const d = Number(ymd.slice(8, 10));
    const mi = Number(ymd.slice(5, 7)) - 1;
    return `${d} ${MONTH_SHORT[mi] ?? ""}`.trim();
  };
  const monthDayMap = new Map(monthDays.map((d) => [d.day, d.total]));
  const today = new Date();
  const ym = today.toISOString().slice(0, 7);
  const daysInMonthSoFar = today.getUTCDate();
  const monthDaySeries = Array.from({ length: daysInMonthSoFar }, (_, i) => {
    const day = `${ym}-${String(i + 1).padStart(2, "0")}`;
    return { label: dayLabel(day), value: monthDayMap.get(day) ?? 0 };
  });

  const productsSub = `${outOfStock} sin stock · ${promoCount} en promo`;

  const cards: KpiCardDef[] = isVendor
    ? [
        { key: "revenue", label: "Ventas totales", value: fmtARS(stats.salesTotal), sub: "Pedidos no cancelados", icon: "dollar", color: "bg-brand-light text-brand", series: revenueSeries, seriesColor: "var(--color-brand)", format: "ars", hoverValue: false },
        { key: "month", label: "Ventas del mes", value: fmtARS(stats.salesMonth), sub: "Mes en curso · día a día", icon: "trend", color: "bg-yellow/15 text-amber", series: monthDaySeries, seriesColor: "var(--color-amber)", format: "ars" },
        { key: "orders", label: "Pedidos recibidos", value: String(stats.ordersCount), sub: `${stats.pendingOrders} en curso`, icon: "cart", color: "bg-yellow/30 text-ink", series: ordersSeries, seriesColor: "var(--color-navy)", format: "number", hoverValue: false },
        { key: "products", label: "Productos activos", value: String(productsCount), sub: productsSub, icon: "package", color: "bg-brand-light text-brand-dark" },
      ]
    : [
        { key: "revenue", label: "Ventas totales", value: fmtARS(stats.salesTotal), sub: "Pedidos no cancelados", icon: "dollar", color: "bg-brand-light text-brand", series: revenueSeries, seriesColor: "var(--color-brand)", format: "ars", hoverValue: false },
        { key: "month", label: "Ventas del mes", value: fmtARS(stats.salesMonth), sub: "Mes en curso · día a día", icon: "trend", color: "bg-yellow/15 text-amber", series: monthDaySeries, seriesColor: "var(--color-amber)", format: "ars" },
        { key: "orders", label: "Pedidos", value: String(stats.ordersCount), sub: `${stats.pendingOrders} pendientes de gestión`, icon: "cart", color: "bg-yellow/30 text-ink", series: ordersSeries, seriesColor: "var(--color-navy)", format: "number", hoverValue: false },
        { key: "products", label: "Productos activos", value: String(productsCount), sub: productsSub, icon: "package", color: "bg-brand-light text-brand-dark" },
      ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <AdminPageHeader
        title={isVendor ? `Panel de ${store?.name ?? "la tienda"}` : "Resumen del negocio"}
        description={isVendor ? "Ventas, pedidos y catálogo de la tienda." : "Vista general de ventas, pedidos y clientes de la tienda."}
      />

      {/* Stat cards */}
      <DashboardKpiCards cards={cards} />

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
        {/* Sales chart */}
        <section className="card min-w-0 p-5">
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
            <SalesMonthChart data={months} />
          )}
        </section>

        {/* Top products */}
        <section className="card min-w-0 p-5">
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

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
        {/* Recent orders */}
        <section className="card min-w-0 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <h3 className="font-bold text-gray-900">Pedidos recientes</h3>
            <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
              Ver todos <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <RecentOrdersTable rows={recentOrders} />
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
