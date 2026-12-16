import Link from "next/link";
import { Package } from "lucide-react";
import { fmtARS } from "@/lib/format";
import AddToCartButton from "./AddToCartButton";
import { ProductThumb } from "./ProductThumb";
export { ProductThumb };
import { isFeatureOn } from "@/lib/settings";

export type ProductCardData = {
  id: number;
  slug: string;
  name: string;
  price: number;
  unit: string;
  image: string | null;
  brand?: string | null;
  stock?: number;
  store_name: string;
  store_slug: string;
  store_color: string;
};

export default async function ProductCard({ p }: { p: ProductCardData }) {
  const canBuy = await isFeatureOn("compras_online");
  return (
    <div className="group card flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:border-yellow/60 hover:shadow-md">
      <div className="banda-dadi h-1 w-full opacity-0 transition group-hover:opacity-100" />
      <Link href={`/productos/${p.slug}`} className="relative block aspect-square overflow-hidden bg-gray-50">
        <ProductThumb image={p.image} name={p.name} className="h-full w-full transition duration-300 group-hover:scale-105" />
        {p.brand && (
          <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-navy shadow-sm">
            {p.brand}
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-3">
        <Link href={`/productos?store=${p.store_slug}`} className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400 hover:text-amber">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.store_color }} />
          {p.store_name}
        </Link>
        <Link href={`/productos/${p.slug}`} className="mt-1 line-clamp-2 min-h-[2.5rem] text-[13.5px] font-medium leading-snug text-gray-800 hover:text-amber">
          {p.name}
        </Link>
        <div className="mt-2 flex items-end justify-between gap-2">
          <div>
            <p className="text-[17px] font-extrabold leading-none text-gray-900">{fmtARS(p.price)}</p>
            <p className="mt-0.5 text-[11px] text-gray-400">por {p.unit}</p>
          </div>
          {canBuy ? (
            <AddToCartButton
              compact
              item={{
                productId: p.id,
                slug: p.slug,
                name: p.name,
                price: p.price,
                unit: p.unit,
                image: p.image,
                storeName: p.store_name,
              }}
            />
          ) : (
            <Link
              href={`/productos/${p.slug}`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-400"
              aria-label="Ver producto"
              title="Compras online pausadas"
            >
              <Package className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
