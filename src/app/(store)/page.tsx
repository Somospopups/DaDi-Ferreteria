import Link from "next/link";
import { ArrowRight, Calculator, Store, ShieldCheck, TrendingUp, Star, Package, Truck, MapPin } from "lucide-react";
import { listCategories, listProducts, listStores } from "@/lib/queries";
import { getAllFeatures } from "@/lib/settings";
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
  const features = getAllFeatures();
  const featured = listProducts({ featured: true, limit: 8 }).items;
  const newest = listProducts({ sort: "nuevos", limit: 8 }).items;
  const stores = listStores().slice(0, 6);
  const totalProducts = listProducts({ limit: 1 }).total;

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-navy text-white">
        <div className="container-x relative grid gap-10 py-16 lg:grid-cols-[1.15fr_0.85fr] lg:py-20">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-yellow">
              <TrendingUp className="h-3.5 w-3.5" /> Ferretería · Construcción · Campo · Mattaldi, Córdoba
            </span>
            <h1 className="mt-4 text-4xl font-black leading-[1.05] tracking-tight sm:text-5xl">
              Todo para tu obra,{" "}
              <span className="bg-gradient-to-r from-yellow via-yellow to-brand bg-clip-text text-transparent">
                en un solo lugar.
              </span>
            </h1>
            <p className="mt-4 max-w-lg text-base text-gray-300 sm:text-lg">
              Cemento, ladrillos, hierro, pinturas, herramientas e implementos agrícolas.{" "}
              {features.compras_online
                ? features.envio_domicilio && features.retiro_local
                  ? "Hacé tu pedido online y elegí envío a domicilio o retiro en el local."
                  : features.envio_domicilio
                    ? "Hacé tu pedido online con envío a domicilio."
                    : features.retiro_local
                      ? "Hacé tu pedido online y retiralo en el local."
                      : "Hacé tu pedido online."
                : "Consultanos por WhatsApp o vení al local: las compras online están pausadas por el momento."}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/productos"
                className="btn bg-yellow px-6 py-3 text-base font-extrabold text-ink hover:bg-yellow-dark"
              >
                Ver productos <ArrowRight className="h-4 w-4" />
              </Link>
              {features.presupuestos && (
                <Link
                  href="/presupuestos"
                  className="btn border border-white/25 bg-white/10 px-6 py-3 text-base font-semibold text-white hover:bg-white/20"
                >
                  <Calculator className="h-4 w-4" /> Pedí tu presupuesto
                </Link>
              )}
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-300">
              <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-brand" /> Compra protegida</span>
              {(features.envio_domicilio || features.retiro_local) && (
                <span className="flex items-center gap-1.5">
                  <Truck className="h-4 w-4 text-brand" />{" "}
                  {features.envio_domicilio && features.retiro_local
                    ? "Envío a domicilio o retiro en local"
                    : features.envio_domicilio
                      ? "Envío a domicilio"
                      : "Retiro en el local"}
                </span>
              )}
              <span className="flex items-center gap-1.5"><Package className="h-4 w-4 text-brand" /> +{totalProducts} productos</span>
            </div>
          </div>

          <div className="flex items-center justify-center">
            <figure className="w-full">
              <div className="overflow-hidden rounded-2xl border-4 border-white/90 shadow-2xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/img/brand/local-interior.jpg"
                  alt="Interior de DA-DI Ferretería en Mattaldi, Córdoba"
                  className="aspect-[710/450] w-full object-cover"
                />
              </div>
              <figcaption className="mt-3 flex items-center gap-2 text-sm text-gray-300">
                <MapPin className="h-4 w-4 shrink-0 text-yellow" />
                Nuestro local en San Juan 441, Mattaldi — atención personalizada
                <span className="ml-auto hidden whitespace-nowrap rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-yellow sm:inline">
                  Mattaldi · Córdoba
                </span>
              </figcaption>
            </figure>
          </div>
        </div>
        <div className="banda-dadi h-1.5 w-full" />
      </section>

      {!features.compras_online && (
        <div className="border-b border-yellow bg-yellow/25">
          <div className="container-x flex flex-wrap items-center gap-2 py-3 text-sm font-semibold text-ink">
            <span className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-yellow">Modo catálogo</span>
            Las compras online están pausadas por el momento. Escribinos al WhatsApp 3583 404-907 y te tomamos el pedido.
          </div>
        </div>
      )}

      {/* Categories */}
      <section className="container-x py-12">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">Comprá por rubro</h2>
            <p className="text-sm text-gray-500">Encontrá todos los materiales de tu obra organizados por categoría.</p>
          </div>
          <Link href="/productos" className="hidden items-center gap-1 text-sm font-semibold text-amber hover:underline sm:flex">
            Ver todos <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/productos?cat=${c.slug}`}
              className="card group flex flex-col items-start gap-3 p-4 transition hover:border-yellow hover:shadow-md"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-yellow/10 text-amber transition group-hover:bg-yellow group-hover:text-ink">
                <CategoryIcon name={c.icon} className="h-5 w-5" />
              </span>
              <span className="text-sm font-bold leading-snug text-gray-800 group-hover:text-amber">{c.name}</span>
              <span className="text-xs text-gray-400">{c.children.length} subcategorías</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured */}
      {features.ofertas_destacados && (
      <section className="bg-bone py-12">
        <div className="container-x">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-amber">Ofertas y destacados</span>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-gray-900">Destacados de la semana</h2>
              <p className="text-sm text-gray-500">Los materiales más elegidos por constructores y corralones.</p>
            </div>
            <Link href="/productos" className="hidden items-center gap-1 text-sm font-semibold text-amber hover:underline sm:flex">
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
      )}

      {/* Calculators */}
      <section className="container-x py-12">
        <div className="mb-6">
          <span className="text-xs font-bold uppercase tracking-widest text-amber">Cálculo de materiales</span>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-gray-900">Calculá y cotizá tu proyecto</h2>
          <p className="text-sm text-gray-500">Ingresá las dimensiones de tu obra y armá el presupuesto con los productos del catálogo.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CALCULATORS.map((c) => (
            <Link key={c.title} href={c.href} className="card group relative overflow-hidden p-5 transition hover:border-yellow hover:shadow-md">
              <span className="text-3xl">{c.emoji}</span>
              <p className="mt-3 text-xs font-bold uppercase tracking-wider text-amber">Cálculo de materiales</p>
              <h3 className="mt-1 text-base font-bold leading-snug text-gray-900 group-hover:text-amber">{c.title}</h3>
              <p className="mt-1 text-[13px] text-gray-500">{c.desc}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-amber">
                Ver productos <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Info trio */}
      <section className="relative overflow-hidden bg-navy py-14 text-white">
        <div className="container-x grid gap-8 md:grid-cols-3">
          <div>
            <Store className="h-8 w-8 text-yellow" />
            <h3 className="mt-3 text-lg font-bold">Ferretería de Mattaldi, con tienda online</h3>
            <p className="mt-1 text-sm text-gray-300">4,6 ★ en Google Maps. Materiales para la construcción e implementos agrícolas, ahora también a un clic.</p>
            <Link href="/tiendas" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-yellow hover:underline">
              Conocé las tiendas <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div>
            <Calculator className="h-8 w-8 text-yellow" />
            <h3 className="mt-3 text-lg font-bold">Calculá y cotizá tus materiales</h3>
            <p className="mt-1 text-sm text-gray-300">Armá presupuestos con los m² de tu proyecto y compartilos con tu equipo.</p>
            <Link href="/presupuestos" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-yellow hover:underline">
              Crear presupuesto <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div>
            <ShieldCheck className="h-8 w-8 text-brand" />
            <h3 className="mt-3 text-lg font-bold">Compra protegida y con respaldo</h3>
            <p className="mt-1 text-sm text-gray-300">Stock real, atención personal y envíos a Mattaldi y la zona. Comprá con confianza.</p>
            <Link href="/vender" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-yellow hover:underline">
              Vendé en DA-DI <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Foto del local */}
      <section className="container-x py-12">
        <div className="grid items-center gap-6 rounded-2xl border border-gray-200 bg-bone p-4 sm:p-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="overflow-hidden rounded-xl border border-gray-200 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/img/brand/local-mostrador.jpg"
              alt="Mostrador y estanterías de DA-DI Ferretería"
              className="aspect-[707/305] w-full object-cover"
            />
          </div>
          <div className="px-1 sm:px-3">
            <span className="text-xs font-bold uppercase tracking-widest text-amber">Vení al local</span>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-gray-900">Te esperamos en San Juan 441, Mattaldi</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-600">
              Pinturas, herramientas, electricidad, plomería, construcción y todo para el campo. Atendemos de lunes a
              viernes de 8 a 12 y de 15 a 19 h.
            </p>
            <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
              <MapPin className="h-4 w-4 text-amber" /> San Juan 441, X6272 Mattaldi, Córdoba
            </p>
            <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-gray-800">
              <Truck className="h-4 w-4 text-amber" /> Envíos a Mattaldi y la zona
            </p>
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
          <Link href="/tiendas" className="hidden items-center gap-1 text-sm font-semibold text-amber hover:underline sm:flex">
            Todas las tiendas <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stores.map((s) => (
            <Link key={s.id} href={`/tiendas/${s.slug}`} className="card flex items-start gap-4 p-4 transition hover:border-yellow hover:shadow-md">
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
                <p className="mt-1 text-xs font-medium text-amber">{s.product_count} productos</p>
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
