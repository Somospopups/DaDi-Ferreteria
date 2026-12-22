import { redirect } from "next/navigation";
import { requirePanelUser } from "@/lib/auth";
import { can, homeFor } from "@/lib/panel";
import { getDb } from "@/lib/db";
import ProductForm from "@/components/admin/ProductForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nuevo producto — Admin" };

export default async function NewProductPage() {
  const session = await requirePanelUser();
  if (!can(session, "productos")) redirect(homeFor(session));
  const db = await getDb();
  const isVendor = session.role === "vendor";

  // Single-store MVP: una única tienda por cliente/marca (ignora legacy multitienda).
  const canonical = (await db.get("SELECT id, name FROM stores WHERE active = 1 ORDER BY id LIMIT 1") as { id: number; name: string } | undefined);
  const stores = canonical ? [canonical] : [];
  const singleStore = stores.length === 1;

  const categories = await db.all(`SELECT c.id, c.name, p.name AS parentName FROM categories c LEFT JOIN categories p ON p.id = c.parent_id ORDER BY COALESCE(c.parent_id, c.id), c.parent_id IS NOT NULL, c.name`) as { id: number; name: string; parentName?: string }[];

  if (stores.length === 0) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="text-lg font-bold text-gray-800">No hay una tienda configurada</p>
        <p className="mt-1 text-sm text-gray-500">Creá la tienda del negocio para poder publicar productos.</p>
      </div>
    );
  }

  return <ProductForm categories={categories} stores={stores} lockedStore={isVendor || singleStore} />;
}
