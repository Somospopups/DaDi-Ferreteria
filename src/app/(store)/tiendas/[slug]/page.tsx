import Link from "next/link";
import { notFound } from "next/navigation";
import { Star, MapPin, Phone, MessageCircle, ChevronRight } from "lucide-react";
import { getStoreBySlug, listProducts } from "@/lib/queries";
import ProductCard from "@/components/store/ProductCard";

export const dynamic = "force-dynamic";

export default async function StorePublicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const store = getStoreBySlug(slug);
  if (!store || !store.active) notFound();
  const { items, total } = listProducts({ store: slug, limit: 48 });

  return (
    <div>
      {/* Store header */}
      <section className="text-white" style={{ background: `linear-gradient(120deg, ${store.color}, ${store.color}cc)` }}>
        <div className="container-x py-10">
          <nav className="mb-5 flex items-center gap-1 text-xs text-white/80">
            <Link href="/" className="hover:text-white">Inicio</Link>
            <ChevronRight className="h-3 w-3" />
            <Link href="/tiendas" className="hover:text-white">Tiendas</Link>
            <ChevronRight className="h-3 w-3" />
            <span className="font-semibold text-white">{store.name}</span>
          </nav>
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white text-3xl font-black" style={{ color: store.color }}>
              {store.name.slice(0, 1)}
            </span>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-3xl font-extrabold tracking-tight">{store.name}</h1>
                <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider">
                  {store.type === "fabricante" ? "Fabricante" : "Distribuidor"}
                </span>
                <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider">Tienda oficial</span>
              </div>
              <p className="mt-2 max-w-2xl text-sm text-white/90">{store.description}</p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/90">
                <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" /> {store.city}, {store.province}</span>
                <span className="flex items-center gap-1.5"><Star className="h-4 w-4 fill-amber-300 text-amber-300" /> {store.rating.toFixed(1)} calificación</span>
                <span className="flex items-center gap-1.5"><Phone className="h-4 w-4" /> +{store.phone}</span>
                <span className="flex items-center gap-1.5 font-semibold">{total} productos</span>
              </div>
            </div>
            <a
              href={`https://wa.me/${store.phone}`}
              target="_blank"
              rel="noreferrer"
              className="btn shrink-0 bg-white px-5 py-3 text-base hover:bg-white/90"
              style={{ color: store.color }}
            >
              <MessageCircle className="h-5 w-5" /> Escribinos
            </a>
          </div>
        </div>
      </section>

      <div className="container-x py-8">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-extrabold tracking-tight text-gray-900">Productos de la tienda</h2>
          <Link href={`/productos?store=${store.slug}`} className="text-sm font-semibold text-brand hover:underline">Ver en el catálogo general</Link>
        </div>
        {items.length === 0 ? (
          <div className="card p-12 text-center text-sm text-gray-500">Esta tienda todavía no publicó productos.</div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {items.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
