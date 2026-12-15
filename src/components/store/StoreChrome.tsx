import Link from "next/link";
import { CreditCard, Landmark, Banknote, Truck, ShieldCheck, Phone, MapPin, Clock } from "lucide-react";
import Header from "./Header";
import { getDb } from "@/lib/db";
import { getAllFeatures } from "@/lib/settings";
import { getSession } from "@/lib/auth";
import { listCategories } from "@/lib/queries";

export default async function StoreChrome({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const features = getAllFeatures();
  const categories = listCategories();
  let quoteCount = 0;
  if (session) {
    const row = getDb()
      .prepare(
        `SELECT COUNT(*) AS c FROM quote_items qi JOIN quotes q ON q.id = qi.quote_id
         WHERE q.user_id = ? AND q.id = (SELECT id FROM quotes WHERE user_id = ? ORDER BY id LIMIT 1)`
      )
      .get(session.uid, session.uid) as { c: number };
    quoteCount = row.c;
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Header categories={categories} session={session} quoteCount={quoteCount} features={features} />
      <main className="flex-1">{children}</main>

      {/* Payment strip */}
      <section className="border-t border-gray-100 bg-bone">
        <div className="container-x grid grid-cols-2 gap-4 py-6 text-center text-xs font-semibold text-gray-600 sm:grid-cols-4">
          <div className="flex flex-col items-center gap-1.5">
            <CreditCard className="h-6 w-6 text-amber" /> Tarjetas de crédito y débito
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <Landmark className="h-6 w-6 text-amber" /> Transferencia o depósito bancario
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <Banknote className="h-6 w-6 text-amber" /> Efectivo
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <Truck className="h-6 w-6 text-amber" /> Envíos a Mattaldi y la zona
          </div>
        </div>
      </section>

      <footer className="bg-navy text-white">
        <div className="container-x grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/brand/dadi-logo.png" alt="DA-DI Ferretería" className="h-14 w-auto" />
            <p className="mt-3 max-w-xs text-sm text-gray-300">
              Ferretería y materiales para la construcción e implementos agrícolas. Mattaldi, Córdoba.
            </p>
            <p className="mt-4 flex items-center gap-2 text-xs text-gray-400">
              <ShieldCheck className="h-4 w-4 text-brand" /> Compra protegida · Ley 24.240
            </p>
          </div>
          <div>
            <p className="mb-3 text-sm font-bold uppercase tracking-wider text-yellow">Secciones</p>
            <ul className="space-y-2 text-sm text-gray-300">
              <li><Link href="/productos" className="hover:text-white">Productos</Link></li>
              <li><Link href="/tiendas" className="hover:text-white">Tiendas oficiales</Link></li>
              {features.presupuestos && (
                <li><Link href="/presupuestos" className="hover:text-white">Mis presupuestos</Link></li>
              )}
              {features.vender_en_dadi && (
                <li><Link href="/vender" className="hover:text-white">Vendé en DA-DI</Link></li>
              )}
              <li><Link href="/login" className="hover:text-white">Acceso vendedores</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-bold uppercase tracking-wider text-yellow">Ayuda</p>
            <ul className="space-y-2 text-sm text-gray-300">
              <li><span className="cursor-default">¿Cómo comprar?</span></li>
              <li><span className="cursor-default">Envíos y entregas</span></li>
              <li><span className="cursor-default">Cambios y devoluciones</span></li>
              <li><span className="cursor-default">Botón de arrepentimiento</span></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-bold uppercase tracking-wider text-yellow">Contacto</p>
            <ul className="space-y-2 text-sm text-gray-300">
              <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-yellow" /> San Juan 441, Mattaldi, Córdoba</li>
              <li className="flex items-start gap-2"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-yellow" /> (03583) 481-603 · WhatsApp 3583 404-907</li>
              <li className="flex items-start gap-2"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-yellow" /> Lun a Vie 8 a 12 y 15 a 19 h</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="container-x flex flex-col items-center justify-between gap-2 py-4 text-xs text-gray-400 sm:flex-row">
            <span>© {new Date().getFullYear()} DA-DI Ferretería S.A. · Mattaldi, Córdoba</span>
            <span className="flex gap-4">
              <span>Términos y condiciones</span>
              <span>Tu privacidad</span>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
