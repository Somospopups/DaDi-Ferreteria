import { notFound, redirect } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { can, homeFor } from "@/lib/panel";
import { getDb } from "@/lib/db";
import ProductForm from "@/components/admin/ProductForm";

export const dynamic = "force-dynamic";

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ creado?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const session = await requirePanelUser();
  if (!can(session, "productos")) redirect(homeFor(session));
  const db = await getDb();
  const isVendor = session.role === "vendor";

  const product = await db.get("SELECT * FROM products WHERE id = ?", Number(id)) as
    | {
        id: number; name: string; brand: string | null; description: string | null; price: number; unit: string;
        stock: number; image: string | null; category_id: number | null; store_id: number; featured: number; active: number;
        sku?: string | null; supplier_code?: string | null; cost?: number | null; margin?: number | null; iva?: number | null; discounts?: string | null;
      }
    | undefined;
  if (!product) notFound();

  // Single-store MVP: una única tienda por cliente/marca (ignora legacy multitienda).
  const canonical = (await db.get("SELECT id, name FROM stores WHERE active = 1 ORDER BY id LIMIT 1") as { id: number; name: string } | undefined);
  const stores = canonical ? [canonical] : [];
  const singleStore = stores.length === 1;
  const allowedStoreIds = new Set(stores.map((s) => s.id));

  // En single-store todos los usuarios del panel (con permiso) operan la misma tienda.
  // En multi-store (compatibilidad) el vendedor solo edita productos de sus tiendas.
  if (isVendor && !singleStore && !allowedStoreIds.has(product.store_id)) {
    redirect("/admin/products");
  }

  const categories = await db.all(`SELECT c.id, c.name, p.name AS parentName FROM categories c LEFT JOIN categories p ON p.id = c.parent_id ORDER BY COALESCE(c.parent_id, c.id), c.parent_id IS NOT NULL, c.name`) as { id: number; name: string; parentName?: string }[];

  return (
    <div>
      {sp.creado === "1" && (
        <div className="mx-auto mb-4 flex max-w-4xl items-start gap-2 rounded-lg bg-brand-light p-3 text-sm font-semibold text-brand-dark">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Producto publicado. Ya está visible en la tienda pública.
        </div>
      )}
      <ProductForm product={product} categories={categories} stores={stores} lockedStore={isVendor || singleStore} />
    </div>
  );
}
