import Link from "next/link";
import { Star, MapPin, Phone } from "lucide-react";
import { listStores } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tiendas oficiales" };

export default function TiendasPage() {
  const stores = listStores();
  return (
    <div className="container-x py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">Tiendas oficiales</h1>
        <p className="mt-1 text-sm text-gray-500">
          Fabricantes y distribuidores que venden a través del ecosistema XCONS con stock y respaldo.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stores.map((s) => (
          <Link key={s.id} href={`/tiendas/${s.slug}`} className="card group flex flex-col overflow-hidden transition hover:border-brand hover:shadow-md">
            <div className="flex items-center gap-4 p-5" style={{ background: `${s.color}10` }}>
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-xl font-black text-white" style={{ background: s.color }}>
                {s.name.slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-lg font-bold text-gray-900 group-hover:text-brand">{s.name}</p>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {s.type === "fabricante" ? "Fabricante" : "Distribuidor"}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-500">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <span className="font-semibold text-gray-700">{s.rating.toFixed(1)}</span>
                </p>
              </div>
            </div>
            <div className="flex flex-1 flex-col p-5 pt-3">
              <p className="line-clamp-3 flex-1 text-sm text-gray-600">{s.description}</p>
              <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3 text-xs text-gray-500">
                <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {s.city}, {s.province}</span>
                <span className="font-semibold text-brand">{s.product_count} productos</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
