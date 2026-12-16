import { requirePanel } from "@/lib/auth";
import { getDb } from "@/lib/db";
import ImportClient from "@/components/admin/ImportClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Importar lista de precios — Admin" };

export default async function ImportarPage() {
  const session = await requirePanel();
  const db = getDb();
  const isVendor = session.role === "vendor";

  const stores = isVendor
    ? (db.prepare("SELECT id, name FROM stores WHERE owner_user_id = ? ORDER BY name").all(session.uid) as { id: number; name: string }[])
    : (db.prepare("SELECT id, name FROM stores ORDER BY name").all() as { id: number; name: string }[]);

  const importCount = isVendor
    ? ((db.prepare(
        "SELECT COUNT(*) AS c FROM products WHERE sku IS NOT NULL AND sku <> '' AND store_id IN (SELECT id FROM stores WHERE owner_user_id = ?)"
      ).get(session.uid) as { c: number }).c)
    : ((db.prepare("SELECT COUNT(*) AS c FROM products WHERE sku IS NOT NULL AND sku <> ''").get() as { c: number }).c);

  return <ImportClient stores={stores} isAdmin={!isVendor} importCount={importCount} />;
}
