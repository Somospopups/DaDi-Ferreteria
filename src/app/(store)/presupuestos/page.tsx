import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listQuotesByUser } from "@/lib/queries";
import { isFeatureOn } from "@/lib/settings";
import QuotesView from "@/components/store/QuotesView";
import GuestUpgradeForm from "@/components/store/GuestUpgradeForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mis presupuestos" };

export default async function PresupuestosPage() {
  if (!(await isFeatureOn("presupuestos"))) {
    return (
      <div className="container-x flex flex-col items-center py-20 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-yellow/25 text-ink">
          <ClipboardList className="h-8 w-8" />
        </span>
        <h1 className="mt-4 text-2xl font-extrabold text-gray-900">Presupuestos pausados</h1>
        <p className="mt-1 max-w-md text-sm text-gray-500">
          La herramienta de presupuestos está desactivada por el momento. Podés comprar directo desde el catálogo.
        </p>
        <Link href="/productos" className="btn-primary mt-5 px-6 py-3">Ver productos</Link>
      </div>
    );
  }
  const session = await getSession();

  if (!session || session.isGuest) {
    return (
      <div className="container-x flex flex-col items-center py-20 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-light text-brand">
          <ClipboardList className="h-8 w-8" />
        </span>
        <h1 className="mt-4 text-2xl font-extrabold text-gray-900">Mis presupuestos</h1>
        {session?.isGuest && (await isFeatureOn("registro_clientes")) ? (
          <div className="mt-6 w-full max-w-xl text-left">
            <GuestUpgradeForm name={session.name} email={session.email} />
          </div>
        ) : (
          <>
            <p className="mt-1 max-w-md text-sm text-gray-500">
              Ingresá con tu cuenta gratuita para armar presupuestos con los materiales de tu obra y solicitarlos a los vendedores.
            </p>
            <div className="mt-5 flex gap-3">
              <Link href="/cuenta/ingresar?next=/presupuestos" className="btn-primary px-6 py-3">Ingresar</Link>
              {(await isFeatureOn("registro_clientes")) && (
                <Link href="/cuenta/registro?next=/presupuestos" className="btn-outline px-6 py-3">Crear cuenta gratis</Link>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  const quotes = await listQuotesByUser(session.uid);
  const db = await getDb();
  const countStmtResult = await Promise.all(
    quotes.map(async (q) => {
      const r = await db.get<{ c: number; total: number }>(
        "SELECT COUNT(*) AS c, COALESCE(SUM(p.price * qi.quantity),0) AS total FROM quote_items qi JOIN products p ON p.id = qi.product_id WHERE qi.quote_id = ?",
        q.id
      );
      return { c: r?.c ?? 0, total: r?.total ?? 0 };
    })
  );

  return <QuotesView quotes={quotes} countStmtResult={countStmtResult} />;
}
