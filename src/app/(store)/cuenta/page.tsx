import Link from "next/link";
import { redirect } from "next/navigation";
import { Package, ClipboardList, TrendingUp, ArrowRight, User, LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listOrdersByUser } from "@/lib/queries";
import { isFeatureOn } from "@/lib/settings";
import { fmtARS, fmtDate, ORDER_STATUS_LABEL, ORDER_STATUS_STYLE, type OrderStatus } from "@/lib/format";
import GuestUpgradeForm from "@/components/store/GuestUpgradeForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mi cuenta" };

export default async function CuentaPage() {
  const session = await requireUser("/cuenta");
  if (session.role !== "buyer") redirect("/admin");

  const db = await getDb();
  const orders = await listOrdersByUser(session.uid);
  const spent = orders.filter((o) => o.status !== "cancelado").reduce((a, o) => a + o.total, 0);
  const quotes = await db.get("SELECT COUNT(*) AS c FROM quotes WHERE user_id = ?", session.uid) as { c: number };
  const userRow = await db.get("SELECT phone, created_at FROM users WHERE id = ?", session.uid) as { phone: string | null; created_at: string };
  const lastOrders = orders.slice(0, 4);
  const showUpgrade = session.isGuest && (await isFeatureOn("registro_clientes"));

  return (
    <div className="container-x py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-brand">Mi cuenta</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-gray-900">¡Hola, {session.name.split(" ")[0]}!</h1>
          <p className="mt-1 text-sm text-gray-500">Gestioná tus compras y presupuestos del ecosistema.</p>
        </div>
        <form action="/api/logout" method="post">
          <button className="btn-outline"><LogOut className="h-4 w-4" /> Cerrar sesión</button>
        </form>
      </div>

      {showUpgrade && (
        <div className="mb-6">
          <GuestUpgradeForm name={session.name} email={session.email} />
        </div>
      )}

      <div className={`grid gap-4 ${session.isGuest ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Total comprado</p>
            <TrendingUp className="h-5 w-5 text-brand" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-gray-900">{fmtARS(spent)}</p>
          <p className="text-xs text-gray-400">En {orders.filter((o) => o.status !== "cancelado").length} pedidos</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Mis compras</p>
            <Package className="h-5 w-5 text-brand" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-gray-900">{orders.length}</p>
          <Link href="/cuenta/pedidos" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
            Ver historial <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        {!session.isGuest && (
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Presupuestos</p>
              <ClipboardList className="h-5 w-5 text-brand" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-gray-900">{quotes.c}</p>
            <Link href="/presupuestos" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
              Ver presupuestos <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        )}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900">Últimos pedidos</h2>
            <Link href="/cuenta/pedidos" className="text-sm font-semibold text-brand hover:underline">Ver todos</Link>
          </div>
          {lastOrders.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">Todavía no realizaste compras.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {lastOrders.map((o) => (
                <Link key={o.id} href={`/cuenta/pedidos/${o.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-gray-50">
                  <div>
                    <p className="text-sm font-bold text-gray-900">Pedido #{o.id}</p>
                    <p className="text-xs text-gray-500">{fmtDate(o.created_at)} · {o.delivery_method === "envio" ? "Envío a domicilio" : "Retiro en tienda"}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-extrabold">{fmtARS(o.total)}</p>
                    <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${ORDER_STATUS_STYLE[o.status as OrderStatus] ?? "bg-gray-100 text-gray-600"}`}>
                      {ORDER_STATUS_LABEL[o.status as OrderStatus] ?? o.status}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <aside className="card h-fit p-5">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-gray-900"><User className="h-5 w-5 text-brand" /> Datos personales</h2>
          <dl className="space-y-2 text-sm">
            <div><dt className="text-xs text-gray-400">Nombre</dt><dd className="font-semibold text-gray-800">{session.name}</dd></div>
            <div><dt className="text-xs text-gray-400">Correo</dt><dd className="font-semibold text-gray-800">{session.email}</dd></div>
            <div><dt className="text-xs text-gray-400">Teléfono</dt><dd className="font-semibold text-gray-800">{userRow.phone ?? "—"}</dd></div>
            <div><dt className="text-xs text-gray-400">Cliente desde</dt><dd className="font-semibold text-gray-800">{fmtDate(userRow.created_at)}</dd></div>
          </dl>
          <div className="mt-4 rounded-lg bg-brand-soft p-3 text-xs text-gray-600">
            Tu cuenta es única para todo DA-DI: compras, presupuestos y seguimiento de pedidos en un solo lugar.
          </div>
        </aside>
      </div>
    </div>
  );
}
