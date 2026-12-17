import Link from "next/link";
import { ArrowRight, Calculator, Store, ShieldCheck, Truck, MapPin } from "lucide-react";
import { getVidrieraCatalogo, listCategories, listProducts } from "@/lib/queries";
import { getAllFeatures } from "@/lib/settings";
import { CategoryIcon } from "@/components/icons";
import ProductCard from "@/components/store/ProductCard";
import VidrieraHero from "@/components/store/VidrieraHero";
import Mostrador, { type MostradorItem } from "@/components/store/Mostrador";

export const dynamic = "force-dynamic";

const CREAM = "#FAF8F3";
const LINE = "#E8E5DF";
const OLIVE = "#4A5240";
const INK = "#1F201E";
const SOFT = "#6E6C65";

const CALCULATORS = [
  {
    title: "Pared portante Steel Framing",
    desc: "Perfiles, placas, aislante y tornillería por m².",
    href: "/productos?cat=construccion-en-seco",
  },
  {
    title: "Tabique interior con placa de yeso",
    desc: "Montantes, soleras, placas y masilla por m².",
    href: "/productos?cat=construccion-en-seco",
  },
  {
    title: "Pintado de superficies con látex",
    desc: "Litros de pintura, rodillos y cinta por m².",
    href: "/productos?cat=pinturas-latex",
  },
  {
    title: "Impermeabilización de cubiertas",
    desc: "Membrana, imprimación y refuerzos por m².",
    href: "/productos?cat=membranas-e-impermeabilizantes",
  },
];

export default async function HomePage() {
  const categories = await listCategories();
  const features = await getAllFeatures();
  const featured = (await listProducts({ featured: true, limit: 8 })).items;
  const totalProducts = (await listProducts({ limit: 1 })).total;
  const vidrieraCatalogo = await getVidrieraCatalogo();
  const mostrador = (await listProducts({ limit: 12 })).items;

  const mostradorItems: MostradorItem[] = mostrador.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.price,
    unit: p.unit,
    image: p.image,
    brand: p.brand,
    stock: p.stock,
    description: p.description,
    catName: p.category_name,
    storeName: p.store_name,
  }));

  const PILLS = [
    { label: "Obra y Corralón", slug: "construccion" },
    { label: "Arreglos rápidos", slug: "tornillos-fijaciones" },
    { label: "Pintura", slug: "pinturas-y-decoracion" },
    { label: "Herramientas", slug: "herramientas-electricas" },
  ];

  return (
    <>
      {/* ============ EL MOSTRADOR (v41): la home entera es la vidriera ============ */}
      <Mostrador
        items={mostradorItems}
        total={totalProducts}
        page={1}
        pages={1}
        q=""
        cat=""
        sort=""
        intentLabel=""
        comprasOnline={!!features.compras_online}
        pills={PILLS}
        categorias={categories.map((c) => ({
          name: c.name,
          slug: c.slug,
          children: c.children.map((ch) => ({ name: ch.name, slug: ch.slug })),
        }))}
        variante="inicio"
        tituloTag="h2"
      />

      {!features.compras_online && (
        <div className="border-y" style={{ borderColor: LINE, background: "#F3EFE6" }}>
          <div className="mx-auto w-full max-w-[1280px] px-4 py-3 text-[12.5px] font-semibold lg:px-6" style={{ color: INK }}>
            Compras online pausadas por el momento. Escribinos al WhatsApp 3583 404-907 y te tomamos el pedido.
          </div>
        </div>
      )}

      {/* ============ rubros ============ */}
      <section className="border-t" style={{ borderColor: LINE, background: CREAM }}>
        <div className="mx-auto w-full max-w-[1280px] px-4 py-10 lg:px-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: SOFT }}>
                Rubros
              </p>
              <h2 className="mt-1 text-[1.35rem] font-extrabold tracking-[-0.01em]" style={{ color: INK }}>
                Comprá por rubro
              </h2>
              <p className="mt-1 text-[13px]" style={{ color: SOFT }}>
                Todo el catálogo ordenado como en el mostrador del local.
              </p>
            </div>
            <Link href="/productos" className="hidden items-center gap-1.5 text-[12.5px] font-bold hover:underline sm:flex" style={{ color: OLIVE }}>
              Ver catálogo completo <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/productos?cat=${c.slug}`}
                className="group flex items-start gap-3 rounded-xl border bg-white p-3 transition hover:shadow-[0_10px_28px_-22px_rgba(31,32,30,0.6)]"
                style={{ borderColor: LINE }}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: "#F3EFE6", color: OLIVE }}>
                  <CategoryIcon name={c.icon} className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-bold leading-snug" style={{ color: INK }}>
                    {c.name}
                  </span>
                  <span className="block text-[11px]" style={{ color: SOFT }}>
                    {c.children.length} subcategorías
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ============ herramientas (vidriera v37) ============ */}
      <section className="border-t bg-white" style={{ borderColor: LINE }}>
        <div className="mx-auto w-full max-w-[1280px] px-4 pt-8 lg:px-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: SOFT }}>
            Herramientas
          </p>
          <h2 className="mt-1 text-[1.35rem] font-extrabold tracking-[-0.01em]" style={{ color: INK }}>
            Las máquinas que más salen
          </h2>
        </div>
        <VidrieraHero catalogo={vidrieraCatalogo} comprasOnline={!!features.compras_online} totalProductos={totalProducts} />
      </section>

      {/* ============ destacados ============ */}
      {features.ofertas_destacados && (
        <section className="border-t" style={{ borderColor: LINE, background: CREAM }}>
          <div className="mx-auto w-full max-w-[1280px] px-4 py-10 lg:px-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: SOFT }}>
                  Ofertas y destacados
                </p>
                <h2 className="mt-1 text-[1.35rem] font-extrabold tracking-[-0.01em]" style={{ color: INK }}>
                  Destacados de la semana
                </h2>
                <p className="mt-1 text-[13px]" style={{ color: SOFT }}>
                  Los materiales más elegidos por constructores y corralones.
                </p>
              </div>
              <Link href="/productos" className="hidden items-center gap-1.5 text-[12.5px] font-bold hover:underline sm:flex" style={{ color: OLIVE }}>
                Ver catálogo completo <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {featured.slice(0, 8).map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ============ calculá y cotizá ============ */}
      <section className="border-t" style={{ borderColor: LINE, background: CREAM }}>
        <div className="mx-auto w-full max-w-[1280px] px-4 py-10 lg:px-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: SOFT }}>
            Cálculo de materiales
          </p>
          <h2 className="mt-1 text-[1.35rem] font-extrabold tracking-[-0.01em]" style={{ color: INK }}>
            Calculá y cotizá tu proyecto
          </h2>
          <p className="mt-1 text-[13px]" style={{ color: SOFT }}>
            Ingresá las dimensiones de tu obra y armá el presupuesto con los productos del catálogo.
          </p>
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {CALCULATORS.map((c) => (
              <Link
                key={c.title}
                href={c.href}
                className="group flex flex-col rounded-xl border bg-white p-4 transition hover:shadow-[0_10px_28px_-22px_rgba(31,32,30,0.6)]"
                style={{ borderColor: LINE }}
              >
                <h3 className="text-[13.5px] font-bold leading-snug" style={{ color: INK }}>
                  {c.title}
                </h3>
                <p className="mt-1 text-[12px]" style={{ color: SOFT }}>
                  {c.desc}
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold" style={{ color: OLIVE }}>
                  Ver productos <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ============ el local ============ */}
      <section className="border-t" style={{ borderColor: LINE, background: CREAM }}>
        <div className="mx-auto w-full max-w-[1280px] px-4 py-10 lg:px-6">
          <div className="grid items-center gap-6 rounded-2xl border bg-white p-4 sm:p-6 lg:grid-cols-[1.1fr_0.9fr]" style={{ borderColor: LINE }}>
            <div className="overflow-hidden rounded-xl border" style={{ borderColor: LINE }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/img/brand/local-mostrador.jpg" alt="Mostrador y estanterías de DA-DI Ferretería" className="aspect-[707/305] w-full object-cover" />
            </div>
            <div className="px-1 sm:px-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: SOFT }}>
                Vení al local
              </p>
              <h2 className="mt-1 text-[1.35rem] font-extrabold tracking-[-0.01em]" style={{ color: INK }}>
                Te esperamos en San Juan 441, Mattaldi
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed" style={{ color: SOFT }}>
                Pinturas, herramientas, electricidad, plomería, construcción y todo para el campo. Atendemos de lunes a viernes de 8 a 12 y de 15 a 19 h.
              </p>
              <p className="mt-3 flex items-center gap-2 text-[13px] font-semibold" style={{ color: INK }}>
                <MapPin className="h-4 w-4" style={{ color: OLIVE }} /> San Juan 441, X6272 Mattaldi, Córdoba
              </p>
              <p className="mt-1 flex items-center gap-2 text-[13px] font-semibold" style={{ color: INK }}>
                <Truck className="h-4 w-4" style={{ color: OLIVE }} /> Envíos a Mattaldi y la zona
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href="/productos"
                  className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[12.5px] font-bold text-white transition hover:bg-[#3C4335]"
                  style={{ background: OLIVE }}
                >
                  Ver productos <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/presupuestos"
                  className="inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-[12.5px] font-bold transition hover:bg-[#FAF8F3]"
                  style={{ borderColor: OLIVE, color: OLIVE }}
                >
                  <Calculator className="h-4 w-4" /> Armar presupuesto
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {[
              { icon: Store, t: "Ferretería de Mattaldi, con tienda online", d: "4,6 ★ en Google Maps. Materiales para la construcción e implementos agrícolas, ahora también a un clic." },
              { icon: Calculator, t: "Calculá y cotizá tus materiales", d: "Armá presupuestos con los m² de tu proyecto y compartilos con tu equipo." },
              { icon: ShieldCheck, t: "Compra protegida y con respaldo", d: "Stock real, atención personal y envíos a Mattaldi y la zona." },
            ].map((b) => (
              <div key={b.t} className="rounded-xl border bg-white p-4" style={{ borderColor: LINE }}>
                <b.icon className="h-5 w-5" style={{ color: OLIVE }} />
                <h3 className="mt-2 text-[13px] font-bold" style={{ color: INK }}>
                  {b.t}
                </h3>
                <p className="mt-1 text-[12px] leading-snug" style={{ color: SOFT }}>
                  {b.d}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
