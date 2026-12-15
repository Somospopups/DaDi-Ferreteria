import Link from "next/link";
import { CreditCard, Landmark, Banknote, Truck, ShieldCheck } from "lucide-react";
import Header from "./Header";
import { getDb } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { listCategories } from "@/lib/queries";

export default async function StoreChrome({ children }: { children: React.ReactNode }) {
  const session = await getSession();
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
      <Header categories={categories} session={session} quoteCount={quoteCount} />
      <main className="flex-1">{children}</main>

      {/* Payment strip */}
      <section className="border-t border-gray-100 bg-brand-soft">
        <div className="container-x grid grid-cols-2 gap-4 py-6 text-center text-xs font-semibold text-gray-600 sm:grid-cols-4">
          <div className="flex flex-col items-center gap-1.5">
            <CreditCard className="h-6 w-6 text-brand" /> Tarjetas de crédito y débito
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <Landmark className="h-6 w-6 text-brand" /> Transferencia o depósito bancario
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <Banknote className="h-6 w-6 text-brand" /> Efectivo
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <Truck className="h-6 w-6 text-brand" /> Envíos a todo el país
          </div>
        </div>
      </section>

      <footer className="bg-navy text-white">
        <div className="container-x grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-2xl font-black tracking-tight">
              X<span className="text-emerald-300">CONS</span>
            </p>
            <p className="mt-2 max-w-xs text-sm text-blue-100">
              Ecosistema de comercio electrónico de fabricantes y distribuidores de materiales para la construcción.
            </p>
            <p className="mt-4 flex items-center gap-2 text-xs text-blue-200">
              <ShieldCheck className="h-4 w-4" /> Compra protegida · Ley 24.240
            </p>
          </div>
          <div>
            <p className="mb-3 text-sm font-bold uppercase tracking-wider text-blue-200">Ecosistema</p>
            <ul className="space-y-2 text-sm text-blue-100">
              <li><Link href="/productos" className="hover:text-white">Productos</Link></li>
              <li><Link href="/tiendas" className="hover:text-white">Tiendas oficiales</Link></li>
              <li><Link href="/presupuestos" className="hover:text-white">Mis presupuestos</Link></li>
              <li><Link href="/vender" className="hover:text-white">Vendé en XCONS</Link></li>
              <li><Link href="/login" className="hover:text-white">Acceso vendedores</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-bold uppercase tracking-wider text-blue-200">Ayuda</p>
            <ul className="space-y-2 text-sm text-blue-100">
              <li><span className="cursor-default">¿Cómo comprar?</span></li>
              <li><span className="cursor-default">Envíos y entregas</span></li>
              <li><span className="cursor-default">Cambios y devoluciones</span></li>
              <li><span className="cursor-default">Botón de arrepentimiento</span></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-bold uppercase tracking-wider text-blue-200">Contacto</p>
            <ul className="space-y-2 text-sm text-blue-100">
              <li>Av. Colón 1250, Córdoba, Argentina</li>
              <li>hola@xcons.com.ar</li>
              <li>Lun a Vie 8 a 17 h · Sáb 8 a 12 h</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="container-x flex flex-col items-center justify-between gap-2 py-4 text-xs text-blue-200 sm:flex-row">
            <span>© {new Date().getFullYear()} Ecosistema Digital SAS · Demo educativa inspirada en xcons.com.ar</span>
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
