import Link from "next/link";
import { ArrowRight, Calculator, Store, ShieldCheck, TrendingUp, Star, Package, Truck } from "lucide-react";
import { listCategories, listProducts, listStores } from "@/lib/queries";
import { CategoryIcon } from "@/components/icons";
import ProductCard from "@/components/store/ProductCard";

export const dynamic = "force-dynamic";

const CALCULATORS = [
  {
    title: "Pared portante Steel Framing",
    desc: "Perfiles, placas, aislante y tornillería por m².",
    href: "/productos?cat=construccion-en-seco",
    emoji: "🏗️",
  },
  {
    title: "Tabique interior con placa de yeso",
    desc: "Montantes, soleras, placas y masilla por m².",
    href: "/productos?cat=construccion-en-seco",
    emoji: "🧱",
  },
  {
    title: "Pintado de superficies con látex",
    desc: "Litros de pintura, rodillos y cinta por m².",
    href: "/productos?cat=pinturas-latex",
    emoji: "🎨",
  },
  {
    title: "Impermeabilización de cubiertas",
    desc: "Membrana, imprimación y refuerzos por m².",
    href: "/productos?cat=membranas-e-impermeabilizantes",
    emoji: "💧",
  },
];

export default async function HomePage() {
  const categories = listCategories();
  const featured = listProducts({ featured: true, limit: 8 }).items;
  const newest = listProducts({ sort: "nuevos", limit: 8 }).items;
  const stores = listStores().slice(0, 6);
  const totalProducts = listProducts({ limit: 1 }).total;

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-navy">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/hero.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-r from-navy via-navy/80 to-navy/30" />
        <div className="container-x relative grid gap-8 py-16 lg:grid-cols-2 lg:py-24">
          <div className="max-w-xl text-white">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-200">
              <TrendingUp className="h-3.5 w-3.5" /> Ecosistema de materiales para la construcción
            </span>
            <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight sm:text-5xl">
              Toda la construcción, <span className="text-emerald-300">en un solo lugar.</span>
            </h1>
            <p className="mt-4 text-base text-blue-100 sm:text-lg">
              Agrupamos fabricantes y distribuidores líderes con stock y respaldo. Cotizá, armá tu presupuesto y comprá
              con entrega en obra.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/productos" className="btn bg-emerald-400 px-6 py-3 text-base text-navy-dark hover:bg-emerald-300">
                Comprar materiales <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/presupuestos" className="btn border border-white/30 bg-white/10 px-6 py-3 text-base text-white hover:bg-white/20">
                <Calculator className="h-4 w-4" /> Cotizar mi obra
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-blue-100">
              <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-300" /> Compra protegida</span>
              <span className="flex items-center gap-1.5"><Truck className="h-4 w-4 text-emerald-300" /> Entrega en obra</span>
              <span className="flex items-center gap-1.5"><Package className="h-4 w-4 text-emerald-300" /> +{totalProducts} productos</span>
            </div>
          </div>

          <div className="hidden items-center justify-center lg:flex">
            <div className="grid w-full max-w-md grid-cols-2 gap-3">
              {[
                { k: "Fabricantes y distribuidores", v: stores.length + "+", d: "tiendas oficiales verificadas" },
                { k: "Productos publicados", v: totalProducts + "", d: "en 9 rubros de obra" },
                { k: "Cálculo de materiales", v: "por m²", d: "presupuestá en segundos" },
                { k: "Medios de pago", v: "4", d: "tarjetas, transferencia, efectivo" },
              ].map((s) => (
                <div key={s.k} className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-200">{s.k}</p>
                  <p className="mt-1 text-2xl font-black text-white">{s.v}</p>
                  <p className="text-xs text-blue-100">{s.d}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="container-x py-12">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">Comprá por rubro</h2>
            <p className="text-sm text-gray-500">Encontrá todos los materiales de tu obra organizados por categoría.</p>
          </div>
          <Link href="/productos" className="hidden items-center gap-1 text-sm font-semibold text-brand hover:underline sm:flex">
            Ver todos <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/productos?cat=${c.slug}`}
              className="card group flex flex-col items-start gap-3 p-4 transition hover:border-brand hover:shadow-md"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand-light text-brand transition group-hover:bg-brand group-hover:text-white">
                <CategoryIcon name={c.icon} className="h-5 w-5" />
              </span>
              <span className="text-sm font-bold leading-snug text-gray-800 group-hover:text-brand">{c.name}</span>
              <span className="text-xs text-gray-400">{c.children.length} subcategorías</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured */}
      <section className="bg-brand-soft/60 py-12">
        <div className="container-x">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">Destacados de la semana</h2>
              <p className="text-sm text-gray-500">Los materiales más elegidos por constructores y corralones.</p>
            </div>
            <Link href="/productos" className="hidden items-center gap-1 text-sm font-semibold text-brand hover:underline sm:flex">
              Ver catálogo completo <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {featured.slice(0, 8).map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        </div>
      </section>

      {/* Calculators */}
      <section className="container-x py-12">
        <div className="mb-6">
          <span className="text-xs font-bold uppercase tracking-widest text-brand">Cálculo de materiales</span>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-gray-900">Calculá y cotizá tu proyecto</h2>
          <p className="text-sm text-gray-500">Ingresá las dimensiones de tu obra y armá el presupuesto con los productos del catálogo.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CALCULATORS.map((c) => (
            <Link key={c.title} href={c.href} className="card group relative overflow-hidden p-5 transition hover:border-brand hover:shadow-md">
              <span className="text-3xl">{c.emoji}</span>
              <p className="mt-3 text-xs font-bold uppercase tracking-wider text-brand">Cálculo de materiales</p>
              <h3 className="mt-1 text-base font-bold leading-snug text-gray-900 group-hover:text-brand">{c.title}</h3>
              <p className="mt-1 text-[13px] text-gray-500">{c.desc}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand">
                Ver productos <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Info trio */}
      <section className="bg-navy py-12 text-white">
        <div className="container-x grid gap-8 md:grid-cols-3">
          <div>
            <Store className="h-8 w-8 text-emerald-300" />
            <h3 className="mt-3 text-lg font-bold">Agrupamos fabricantes y distribuidores</h3>
            <p className="mt-1 text-sm text-blue-100">Encontrá toda la construcción en un solo lugar y hacé tu trabajo más simple.</p>
            <Link href="/tiendas" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-emerald-300 hover:underline">
              Conocé las tiendas <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div>
            <Calculator className="h-8 w-8 text-emerald-300" />
            <h3 className="mt-3 text-lg font-bold">Calculá y cotizá tus materiales</h3>
            <p className="mt-1 text-sm text-blue-100">Armá presupuestos con los m² de tu proyecto y compartilos con tu equipo.</p>
            <Link href="/presupuestos" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-emerald-300 hover:underline">
              Crear presupuesto <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div>
            <ShieldCheck className="h-8 w-8 text-emerald-300" />
            <h3 className="mt-3 text-lg font-bold">Sólo distribuidores líderes</h3>
            <p className="mt-1 text-sm text-blue-100">Stock y respaldo para que en tus obras no falle nada. Comprá con confianza.</p>
            <Link href="/vender" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-emerald-300 hover:underline">
              Vendé en XCONS <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Stores */}
      <section className="container-x py-12">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">Tiendas oficiales</h2>
            <p className="text-sm text-gray-500">Fabricantes y distribuidores con tienda propia dentro del ecosistema.</p>
          </div>
          <Link href="/tiendas" className="hidden items-center gap-1 text-sm font-semibold text-brand hover:underline sm:flex">
            Todas las tiendas <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stores.map((s) => (
            <Link key={s.id} href={`/tiendas/${s.slug}`} className="card flex items-start gap-4 p-4 transition hover:border-brand hover:shadow-md">
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-lg font-black text-white"
                style={{ background: s.color }}
              >
                {s.name.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-bold text-gray-900">{s.name}</p>
                  <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-500">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {s.rating.toFixed(1)}
                  </span>
                </div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                  {s.type === "fabricante" ? "Fabricante" : "Distribuidor"} · {s.city}
                </p>
                <p className="mt-1 line-clamp-2 text-[13px] text-gray-500">{s.description}</p>
                <p className="mt-1 text-xs font-medium text-brand">{s.product_count} productos</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Newest */}
      <section className="container-x pb-14">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">Últimos ingresos</h2>
            <p className="text-sm text-gray-500">Novedades del catálogo del ecosistema.</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {newest.slice(0, 4).map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>
      </section>
    </>
  );
}
