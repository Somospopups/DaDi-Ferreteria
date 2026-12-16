import Link from "next/link";
import { ArrowRight, Calculator, Store, ShieldCheck, Truck, MapPin } from "lucide-react";
import { listCategories, listProducts } from "@/lib/queries";
import { getAllFeatures } from "@/lib/settings";
import { CategoryIcon } from "@/components/icons";
import ProductCard from "@/components/store/ProductCard";
import ConstruccionHero from "@/components/store/ConstruccionHero";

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
  const categories = await listCategories();
  const features = await getAllFeatures();
  const featured = (await listProducts({ featured: true, limit: 8 })).items;
  const newest = (await listProducts({ sort: "nuevos", limit: 8 })).items;
  const totalProducts = (await listProducts({ limit: 1 })).total;

  // Texto del hero según lo que esté encendido en el Super Admin
  const subHero = features.compras_online
    ? features.envio_domicilio && features.retiro_local
      ? "Cemento, ladrillos, hierro, pinturas, herramientas e implementos agrícolas. Hacé tu pedido online y elegí envío a domicilio o retiro en el local."
      : features.envio_domicilio
        ? "Cemento, ladrillos, hierro, pinturas, herramientas e implementos agrícolas. Hacé tu pedido online con envío a domicilio."
        : features.retiro_local
          ? "Cemento, ladrillos, hierro, pinturas, herramientas e implementos agrícolas. Hacé tu pedido online y retiralo en el local."
          : "Cemento, ladrillos, hierro, pinturas, herramientas e implementos agrícolas. Hacé tu pedido online."
    : "Cemento, ladrillos, hierro, pinturas, herramientas e implementos agrícolas. Consultanos por WhatsApp o vení al local: las compras online están pausadas por el momento.";
  const entregaHero = features.retiro_local || features.envio_domicilio
    ? features.envio_domicilio && features.retiro_local
      ? "Envío a domicilio o retiro en local"
      : features.envio_domicilio
        ? "Envío a domicilio"
        : "Retiro en el local"
    : null;

  return (
    <>
      {/* Hero "construcción" a todo el ancho (v35) */}
      <ConstruccionHero
        sub={subHero}
        totalProductos={totalProducts}
        presupuestos={!!features.presupuestos}
        entrega={entregaHero}
      />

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
