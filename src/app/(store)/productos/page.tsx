import Link from "next/link";
import { ChevronRight, SlidersHorizontal } from "lucide-react";
import { listCategories, listProducts, listStores } from "@/lib/queries";
import ProductCard from "@/components/store/ProductCard";
import { CategoryIcon } from "@/components/icons";
import { fmtNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

type SP = Promise<{ q?: string; cat?: string; store?: string; sort?: string; page?: string }>;

const SORTS: { v: string; label: string }[] = [
  { v: "", label: "Relevancia" },
  { v: "precio_asc", label: "Menor precio" },
  { v: "precio_desc", label: "Mayor precio" },
  { v: "nombre", label: "Nombre A-Z" },
  { v: "nuevos", label: "Más nuevos" },
];

const PAGE_SIZE = 24;

export default async function ProductosPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const cat = sp.cat ?? "";
  const store = sp.store ?? "";
  const sort = sp.sort ?? "";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const categories = listCategories();
  const stores = listStores();
  const { items, total } = listProducts({ q, category: cat || undefined, store: store || undefined, sort, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Find active category info
  let activeCat: { name: string; parent?: string } | null = null;
  for (const c of categories) {
    if (c.slug === cat) activeCat = { name: c.name };
    for (const s of c.children) if (s.slug === cat) activeCat = { name: s.name, parent: c.name };
  }
  const activeStore = stores.find((s) => s.slug === store);

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q: q || undefined, cat: cat || undefined, store: store || undefined, sort: sort || undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/productos?${s}` : "/productos";
  };

  return (
    <div className="container-x py-8">
      {/* Breadcrumb */}
      <nav className="mb-4 flex items-center gap-1 text-xs text-gray-500">
        <Link href="/" className="hover:text-brand">Inicio</Link>
        <ChevronRight className="h-3 w-3" />
        <Link href="/productos" className="hover:text-brand">Productos</Link>
        {activeCat && (
          <>
            <ChevronRight className="h-3 w-3" />
            <span className="font-semibold text-gray-800">{activeCat.name}</span>
          </>
        )}
        {activeStore && (
          <>
            <ChevronRight className="h-3 w-3" />
            <span className="font-semibold text-gray-800">{activeStore.name}</span>
          </>
        )}
      </nav>

      <div className="grid gap-8 lg:grid-cols-[270px_1fr]">
        {/* Sidebar filters */}
        <aside className="space-y-6">
          <div className="card p-4">
            <p className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900">
              <SlidersHorizontal className="h-4 w-4 text-brand" /> Categorías
            </p>
            <div className="space-y-1 text-sm">
              <Link href={qs({ cat: undefined, page: undefined })} className={`block rounded-md px-2 py-1.5 ${!cat ? "bg-brand-light font-bold text-brand" : "text-gray-600 hover:bg-gray-50"}`}>
                Todas las categorías
              </Link>
              {categories.map((c) => (
                <div key={c.id}>
                  <Link
                    href={qs({ cat: c.slug, page: undefined })}
                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 font-semibold ${cat === c.slug ? "bg-brand-light text-brand" : "text-navy hover:bg-gray-50"}`}
                  >
                    <CategoryIcon name={c.icon} className="h-4 w-4 text-brand" /> {c.name}
                  </Link>
                  <div className="ml-4 border-l border-gray-100 pl-2">
                    {c.children.map((s) => (
                      <Link
                        key={s.id}
                        href={qs({ cat: s.slug, page: undefined })}
                        className={`block rounded-md px-2 py-1 text-[12.5px] ${cat === s.slug ? "bg-brand-light font-semibold text-brand" : "text-gray-500 hover:text-brand"}`}
                      >
                        {s.name}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-4">
            <p className="mb-3 text-sm font-bold text-gray-900">Tiendas</p>
            <div className="space-y-1 text-sm">
              <Link href={qs({ store: undefined, page: undefined })} className={`block rounded-md px-2 py-1.5 ${!store ? "bg-brand-light font-bold text-brand" : "text-gray-600 hover:bg-gray-50"}`}>
                Todas las tiendas
              </Link>
              {stores.map((s) => (
                <Link
                  key={s.id}
                  href={qs({ store: s.slug, page: undefined })}
                  className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${store === s.slug ? "bg-brand-light font-semibold text-brand" : "text-gray-600 hover:bg-gray-50"}`}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                  <span className="truncate">{s.name}</span>
                  <span className="ml-auto text-[11px] text-gray-400">{s.product_count}</span>
                </Link>
              ))}
            </div>
          </div>
        </aside>

        {/* Results */}
        <div>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-gray-900">
                {q ? `Resultados para “${q}”` : activeCat ? activeCat.name : activeStore ? activeStore.name : "Todos los productos"}
              </h1>
              <p className="text-sm text-gray-500">
                {fmtNumber(total)} {total === 1 ? "producto" : "productos"}
                {activeCat?.parent && !q ? ` en ${activeCat.parent}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-500">Ordenar:</span>
              <div className="flex flex-wrap gap-1">
                {SORTS.map((s) => (
                  <Link
                    key={s.v}
                    href={qs({ sort: s.v || undefined, page: undefined })}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${sort === s.v ? "bg-brand text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
                  >
                    {s.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="card flex flex-col items-center justify-center gap-2 p-16 text-center">
              <p className="text-lg font-bold text-gray-800">No encontramos productos</p>
              <p className="max-w-sm text-sm text-gray-500">
                Probá con otras palabras o quitá algunos filtros para ampliar la búsqueda dentro del catálogo.
              </p>
              <Link href="/productos" className="btn-primary mt-2">Ver todo el catálogo</Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
                {items.map((p) => (
                  <ProductCard key={p.id} p={p} />
                ))}
              </div>

              {pages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-1">
                  {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                    <Link
                      key={n}
                      href={qs({ page: n > 1 ? String(n) : undefined })}
                      className={`flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm font-semibold ${
                        n === page ? "bg-brand text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}
                    >
                      {n}
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
