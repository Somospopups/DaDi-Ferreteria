import { listCategories, listProducts, listStores } from "@/lib/queries";
import { isFeatureOn } from "@/lib/settings";
import Mostrador, { type MostradorItem, type MostradorPill } from "@/components/store/Mostrador";

export const dynamic = "force-dynamic";

type SP = Promise<{ q?: string; cat?: string; store?: string; sort?: string; page?: string }>;

const PAGE_SIZE = 24;

/**
 * El mostrador (v39) — atajos de INTENCIÓN.
 * El cliente escribe lo que quiere hacer ("pintar un cuarto", "hacer una vereda")
 * y acá lo traducimos a la categoría que ya existe. No cambia datos ni queries:
 * es solo a qué categoría apuntamos con la misma función listProducts().
 */
const INTENCIONES: { re: RegExp; cat: string; label: string }[] = [
  { re: /\b(pintar|pintura|latex|esmalte|pincel|rodillo|enduido)\b/, cat: "pinturas-y-decoracion", label: "Pintura" },
  { re: /\b(vereda|hormigon|contrapiso|losa|mezcla|cemento|cal|revoque)\b/, cat: "cementos-hormigones", label: "Obra y corralón" },
  { re: /\b(pared|ladrillo|block|mamposteria|tabique)\b/, cat: "ladrillos-ceramicos", label: "Obra y corralón" },
  { re: /\b(techo|chapa|cubierta|zinc|teja|policarbonato)\b/, cat: "chapas-y-techos", label: "Obra y corralón" },
  { re: /\b(tornillo|tarugo|repisa|colgar|arreglo|arreglar|fijacion|clavo)\b/, cat: "tornillos-fijaciones", label: "Arreglos rápidos" },
  { re: /\b(ceramico|porcelanato|piso|revestimiento|azulejo)\b/, cat: "pisos-y-revestimientos", label: "Pisos y revestimientos" },
  { re: /\b(puerta|ventana|abertura|cerradura)\b/, cat: "puertas-y-ventanas", label: "Puertas y ventanas" },
  { re: /\b(taladro|amoladora|herramienta|maquina|sierra|hidrolavadora)\b/, cat: "herramientas-electricas", label: "Herramientas" },
  { re: /\b(madera|placa|osb|fenolico|tirante)\b/, cat: "maderas-fenolicos-osb", label: "Maderas" },
  { re: /\b(aislante|lana|eps|telgopor|membrana)\b/, cat: "aislantes", label: "Aislantes" },
];

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const PILLS: MostradorPill[] = [
  { label: "Obra y Corralón", slug: "construccion" },
  { label: "Arreglos rápidos", slug: "tornillos-fijaciones" },
  { label: "Pintura", slug: "pinturas-y-decoracion" },
  { label: "Herramientas", slug: "herramientas-electricas" },
];

export default async function ProductosPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const cat = sp.cat ?? "";
  const store = sp.store ?? "";
  const sort = sp.sort ?? "";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  // Intención: si el cliente escribió una acción, apuntamos a la categoría.
  let catEfectiva = cat;
  let qEfectiva = q;
  let intentLabel = "";
  if (!cat && q) {
    const hit = INTENCIONES.find((i) => i.re.test(fold(q)));
    if (hit) {
      catEfectiva = hit.cat;
      qEfectiva = "";
      intentLabel = hit.label;
    }
  }

  const [categories, stores, comprasOnline, { items, total }] = await Promise.all([
    listCategories(),
    listStores(),
    isFeatureOn("compras_online"),
    listProducts({
      q: qEfectiva,
      category: catEfectiva || undefined,
      store: store || undefined,
      sort,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
  ]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activeStore = stores.find((s) => s.slug === store);

  const payload: MostradorItem[] = items.map((p) => ({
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

  return (
    <Mostrador
      items={payload}
      total={total}
      page={page}
      pages={pages}
      q={q}
      cat={store && !cat ? "" : catEfectiva}
      sort={sort}
      intentLabel={activeStore ? `${intentLabel} · ${activeStore.name}`.trim() : intentLabel}
      comprasOnline={comprasOnline}
      pills={PILLS}
      categorias={categories.map((c) => ({
        name: c.name,
        slug: c.slug,
        children: c.children.map((ch) => ({ name: ch.name, slug: ch.slug })),
      }))}
    />
  );
}
