import { getVidrieraCatalogo, listCategories, listProducts } from "@/lib/queries";
import { getAllFeatures } from "@/lib/settings";
import VidrieraVanguardia, {
  type DestacadoV,
  type MaquinaV,
  type RubroV,
} from "@/components/store/VidrieraVanguardia";
import { MAQUINAS } from "@/components/store/vidriera-data";

export const dynamic = "force-dynamic";

/**
 * VIDRIERA VANGUARDIA (v42) — la home.
 *
 * Solo capa visual: los datos salen de las mismas funciones de lectura de
 * siempre (listProducts / listCategories / getVidrieraCatalogo). No se toca
 * base de datos, API, admin, carrito ni checkout.
 */
export default async function HomePage() {
  const [categories, features, featured, totalProducts, vidrieraCatalogo] = await Promise.all([
    listCategories(),
    getAllFeatures(),
    listProducts({ featured: true, limit: 11 }),
    listProducts({ limit: 1 }),
    getVidrieraCatalogo(),
  ]);

  const maquinas: MaquinaV[] = MAQUINAS.map((p) => ({
    id: p.id,
    corto: p.corto,
    eyebrow: p.eyebrow,
    titulo: p.titulo,
    titulo2: p.titulo2,
    desc: p.desc,
    img: p.img,
    alt: p.alt,
    specs: p.specs,
    wa: p.wa,
    hit: vidrieraCatalogo[p.id] ?? null,
  }));

  const rubros: RubroV[] = categories.map((c) => ({
    name: c.name,
    slug: c.slug,
    subs: c.children.length,
  }));

  const destacados: DestacadoV[] = featured.items.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.price,
    unit: p.unit,
    image: p.image,
    storeName: p.store_name,
    brand: p.brand,
  }));

  return (
    <VidrieraVanguardia
      maquinas={maquinas}
      rubros={rubros}
      destacados={destacados}
      totalProductos={totalProducts.total}
      comprasOnline={!!features.compras_online}
    />
  );
}
