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

  const stores = isVendor
    ? (await db.all("SELECT id, name FROM stores WHERE owner_user_id = ? ORDER BY name", session.uid) as { id: number; name: string }[])
    : (await db.all("SELECT id, name FROM stores ORDER BY name") as { id: number; name: string }[]);

  const importCount = isVendor
    ? ((await db.get("SELECT COUNT(*) AS c FROM products WHERE sku IS NOT NULL AND sku <> '' AND store_id IN (SELECT id FROM stores WHERE owner_user_id = ?)", session.uid) as { c: number }).c)
    : ((await db.get("SELECT COUNT(*) AS c FROM products WHERE sku IS NOT NULL AND sku <> ''") as { c: number }).c);

  return <ImportClient stores={stores} isAdmin={!isVendor} importCount={importCount} />;
}
