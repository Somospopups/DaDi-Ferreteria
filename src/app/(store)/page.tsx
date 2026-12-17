import { getVidrieraCatalogo, listCategories, listProducts } from "@/lib/queries";
import { getAllFeatures } from "@/lib/settings";
import VidrieraVanguardia, {
  type DestacadoV,
  type MaquinaV,
  type RubroV,
} from "@/components/store/VidrieraVanguardia";
import { MAQUINAS, tieneRecorte } from "@/components/store/vidriera-data";

export const dynamic = "force-dynamic";

/**
 * VIDRIERA VANGUARDIA (v42) — la home.
 *
 * Solo capa visual: los datos salen de las mismas funciones de lectura de
 * siempre (listProducts / listCategories / getVidrieraCatalogo). No se toca
 * base de datos, API, admin, carrito ni checkout.
 */
export default async function HomePage() {
  const conteo = await listProducts({ limit: 1 });

  const [categories, features, featured, pool, vidrieraCatalogo] = await Promise.all([
    listCategories(),
    getAllFeatures(),
    listProducts({ featured: true, limit: 24 }),
    // los productos con foto del catálogo están entre los primeros cargados,
    // así que miramos el final del listado para encontrarlos
    listProducts({ limit: 120, offset: Math.max(0, conteo.total - 120) }),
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

  // En la vidriera mostramos los productos cuya foto tiene recorte (fondo
  // transparente): así el producto flota en la ficha y no se ve el recuadro
  // ni el fondo del estudio. Primero los destacados y después el resto del
  // catálogo, hasta completar la grilla.
  const fotosVistas = new Set<string>();
  const conRecorte = [...featured.items, ...pool.items].filter((p) => {
    if (!tieneRecorte(p.image) || fotosVistas.has(p.image as string)) return false;
    fotosVistas.add(p.image as string);
    return true;
  });
  const elegidos = (conRecorte.length >= 8 ? conRecorte : featured.items).slice(0, 11);

  const destacados: DestacadoV[] = elegidos.map((p) => ({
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
      totalProductos={conteo.total}
      comprasOnline={!!features.compras_online}
    />
  );
}
