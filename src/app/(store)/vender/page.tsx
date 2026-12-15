import Link from "next/link";
import { Store, Rocket, BarChart3, Truck, CheckCircle2, ArrowRight } from "lucide-react";
import { isFeatureOn } from "@/lib/settings";

export const metadata = { title: "Vendé en DA-DI" };

const STEPS = [
  { n: 1, title: "Creá tu cuenta", desc: "Registrate como vendedor y contanos qué vendés." },
  { n: 2, title: "Armamos tu tienda", desc: "Publicás tu catálogo y tu marca dentro del ecosistema." },
  { n: 3, title: "Vendé a todo el país", desc: "Recibís pedidos y presupuestos de compradores de toda Argentina." },
  { n: 4, title: "Gestioná desde el panel", desc: "Productos, stock, pedidos y ventas en un solo lugar." },
];

export default function VenderPage() {
  if (!isFeatureOn("vender_en_dadi")) {
    return (
      <div className="container-x flex flex-col items-center py-24 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-yellow/25 text-ink">
          <Store className="h-8 w-8" />
        </span>
        <h1 className="mt-4 text-2xl font-extrabold text-gray-900">Sección pausada</h1>
        <p className="mt-1 max-w-md text-sm text-gray-500">
          Por el momento no estamos sumando vendedores nuevos. Escribinos por WhatsApp al 3583 404-907 y lo vemos.
        </p>
      </div>
    );
  }
  return (
    <div>
      <section className="bg-navy text-white">
        <div className="container-x grid gap-10 py-16 lg:grid-cols-2 lg:py-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-yellow">
              <Store className="h-3.5 w-3.5" /> Para fabricantes y distribuidores
            </span>
            <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight sm:text-5xl">
              Tené tu e-commerce de materiales <span className="text-yellow">en 60 días</span>
            </h1>
            <p className="mt-4 max-w-lg text-gray-300">
              Sumate a las empresas que ya venden en DA-DI: tu tienda propia, integrada al catálogo general
              y con compradores de todo el país.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/cuenta/registro" className="btn bg-yellow px-6 py-3 text-base font-extrabold text-ink hover:bg-yellow-dark">
                Construí tu e-commerce <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login" className="btn border border-white/30 bg-white/10 px-6 py-3 text-base text-white hover:bg-white/20">
                Ya soy vendedor
              </Link>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { icon: Rocket, title: "Tienda lista en semanas", desc: "Catálogo, carrito, checkout y panel de gestión incluidos." },
              { icon: BarChart3, title: "Panel de ventas", desc: "Seguí pedidos, stock y presupuestos en tiempo real." },
              { icon: Truck, title: "Logística a tu medida", desc: "Envío a obra, retiro en tienda o entrega coordinada." },
              { icon: Store, title: "Marca propia", desc: "Tu tienda con tu nombre, color y reputación dentro del ecosistema." },
            ].map((b) => (
              <div key={b.title} className="rounded-xl border border-white/15 bg-white/10 p-5 backdrop-blur">
                <b.icon className="h-6 w-6 text-yellow" />
                <p className="mt-2 font-bold">{b.title}</p>
                <p className="mt-1 text-sm text-gray-300">{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-x py-14">
        <h2 className="text-center text-2xl font-extrabold tracking-tight text-gray-900">¿Cómo funciona?</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} className="card p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-sm font-black text-white">{s.n}</span>
              <p className="mt-3 font-bold text-gray-900">{s.title}</p>
              <p className="mt-1 text-sm text-gray-500">{s.desc}</p>
            </div>
          ))}
        </div>
        <div className="mx-auto mt-12 max-w-2xl rounded-2xl border border-brand/20 bg-brand-soft p-8 text-center">
          <p className="text-lg font-extrabold text-gray-900">¿Querés probar el panel sin crear tu tienda?</p>
          <p className="mt-1 text-sm text-gray-600">Ingresá con la cuenta de demostración de vendedor y mirá cómo se gestiona una tienda real.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Link href="/login" className="btn-primary px-6 py-3">Probar el panel de vendedor</Link>
            <Link href="/tiendas" className="btn-outline px-6 py-3">Ver tiendas del ecosistema</Link>
          </div>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-gray-500">
            <CheckCircle2 className="h-3.5 w-3.5 text-brand" /> Demo: vendedor@dadiferreteria.com.ar / vendedor123
          </p>
        </div>
      </section>
    </div>
  );
}
