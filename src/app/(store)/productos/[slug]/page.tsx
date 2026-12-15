import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, MapPin, Truck, ShieldCheck, Store, PackageCheck } from "lucide-react";
import { getProductBySlug, relatedProducts } from "@/lib/queries";
import { fmtARS } from "@/lib/format";
import { ProductThumb } from "@/components/store/ProductCard";
import ProductCard from "@/components/store/ProductCard";
import AddToCartButton from "@/components/store/AddToCartButton";
import AddToQuoteButton from "@/components/store/AddToQuoteButton";
import { getAllFeatures } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = getProductBySlug(slug);
  if (!p || !p.active) notFound();

  const related = relatedProducts(p, 4);
  const inStock = p.stock > 0;
  const features = getAllFeatures();

  return (
    <div className="container-x py-8">
      <nav className="mb-5 flex flex-wrap items-center gap-1 text-xs text-gray-500">
        <Link href="/" className="hover:text-brand">Inicio</Link>
        <ChevronRight className="h-3 w-3" />
        <Link href="/productos" className="hover:text-brand">Productos</Link>
        {p.category_slug && (
          <>
            <ChevronRight className="h-3 w-3" />
            <Link href={`/productos?cat=${p.category_slug}`} className="hover:text-brand">{p.category_name}</Link>
          </>
        )}
        <ChevronRight className="h-3 w-3" />
        <span className="font-semibold text-gray-800">{p.brand ?? p.name}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Image */}
        <div className="card overflow-hidden">
          <div className="aspect-square bg-gray-50">
            <ProductThumb image={p.image} name={p.name} className="h-full w-full" />
          </div>
        </div>

        {/* Info */}
        <div>
          <Link href={`/productos?store=${p.store_slug}`} className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-400 hover:text-brand">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.store_color }} />
            {p.store_name}
          </Link>
          <h1 className="mt-2 text-3xl font-extrabold leading-tight tracking-tight text-gray-900">{p.name}</h1>
          <div className="mt-2 flex items-center gap-3 text-sm">
            {p.brand && <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-gray-600">{p.brand}</span>}
            <span className="flex items-center gap-1 text-gray-500">
              <MapPin className="h-4 w-4 text-brand" /> {p.store_city ?? "Argentina"}
            </span>
          </div>

          <div className="mt-5 rounded-xl border border-gray-200 bg-brand-soft/60 p-5">
            <p className="text-3xl font-black text-gray-900">{fmtARS(p.price)}</p>
            <p className="text-sm text-gray-500">Precio por {p.unit} · IVA incluido</p>
            <div className="mt-3">
              {inStock ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-light px-3 py-1 text-xs font-bold text-brand-dark">
                  <PackageCheck className="h-4 w-4" /> Stock disponible ({p.stock.toLocaleString("es-AR")} {p.unit})
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-700">Sin stock</span>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              {features.compras_online ? (
                <AddToCartButton
                  item={{
                    productId: p.id,
                    slug: p.slug,
                    name: p.name,
                    price: p.price,
                    unit: p.unit,
                    image: p.image,
                    storeName: p.store_name,
                  }}
                  className="px-6 py-3 text-base"
                />
              ) : (
                <span className="rounded-lg bg-yellow/25 px-4 py-2.5 text-sm font-bold text-ink">
                  Compras online pausadas · consultanos por WhatsApp
                </span>
              )}
              {features.presupuestos && <AddToQuoteButton productId={p.id} />}
            </div>
            <p className="mt-3 text-xs text-gray-500">
              {inStock ? "Despacho estimado: 2 a 6 días hábiles desde la confirmación del pago." : "Consultá disponibilidad con la tienda."}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <div className="flex items-start gap-2 rounded-lg border border-gray-100 p-3">
              <Truck className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
              <div>
                <p className="font-semibold text-gray-800">Envío a obra</p>
                <p className="text-xs text-gray-500">Gratis desde $800.000 en Córdoba y AMBA.</p>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-gray-100 p-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
              <div>
                <p className="font-semibold text-gray-800">Compra protegida</p>
                <p className="text-xs text-gray-500">Devolución dentro de los 10 días (Ley 24.240).</p>
              </div>
            </div>
            <div className="col-span-2 flex items-start gap-2 rounded-lg border border-gray-100 p-3">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
              <div>
                <p className="font-semibold text-gray-800">Retiro en tienda</p>
                <p className="text-xs text-gray-500">{p.store_name} · {p.store_city ?? "Córdoba"}, {p.store_city === "Córdoba" ? "Córdoba" : "Argentina"} — coordiná el retiro con el pedido abonado.</p>
              </div>
            </div>
          </div>

          {p.description && (
            <div className="mt-6">
              <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500">Descripción</h2>
              <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-gray-700">{p.description}</p>
            </div>
          )}
        </div>
      </div>

      {/* Store card */}
      <div className="card mt-10 flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-xl text-xl font-black text-white" style={{ background: p.store_color }}>
            {p.store_name.slice(0, 1)}
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Vendido por</p>
            <p className="text-lg font-bold text-gray-900">{p.store_name}</p>
            <p className="text-sm text-gray-500">{p.store_city} · Tienda oficial del ecosistema</p>
          </div>
        </div>
        <Link href={`/tiendas/${p.store_slug}`} className="btn-navy">
          <Store className="h-4 w-4" /> Ver tienda completa
        </Link>
      </div>

      {/* Related */}
      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-5 text-xl font-extrabold tracking-tight text-gray-900">Productos relacionados</h2>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {related.map((r) => (
              <ProductCard key={r.id} p={r} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
