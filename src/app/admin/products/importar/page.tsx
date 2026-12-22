import { redirect } from "next/navigation";
import { requirePanelUser } from "@/lib/auth";
import { can, homeFor } from "@/lib/panel";
import { getDb } from "@/lib/db";
import ImportClient from "@/components/admin/ImportClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Importar lista de precios — Admin" };

export default async function ImportarPage() {
  const session = await requirePanelUser();
  if (!can(session, "productos")) redirect(homeFor(session));
  const db = await getDb();
  const isVendor = session.role === "vendor";

  // Single-store MVP: una única tienda por cliente/marca (ignora legacy multitienda).
  const canonical = (await db.get("SELECT id, name FROM stores WHERE active = 1 ORDER BY id LIMIT 1") as { id: number; name: string } | undefined);
  const stores = canonical ? [canonical] : [];
  const singleStore = stores.length === 1;
  const scopeStoreId = canonical?.id ?? (isVendor ? session.storeId : null);

  // Single-store: conteo global del catálogo compartido.
  const importCount = ((await db.get("SELECT COUNT(*) AS c FROM products WHERE sku IS NOT NULL AND sku <> ''") as { c: number }).c);

  return <ImportClient stores={stores} isAdmin={!isVendor} importCount={importCount} />;
}
