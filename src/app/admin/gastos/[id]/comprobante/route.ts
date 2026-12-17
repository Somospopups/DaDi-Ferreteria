import { getSession } from "@/lib/auth";
import { can, loadPanelUser } from "@/lib/panel";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return new Response("No autorizado", { status: 401 });
  const user = await loadPanelUser(session);
  if (!user || !can(user, "gastos")) return new Response("No autorizado", { status: 403 });

  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) return new Response("Comprobante no encontrado", { status: 404 });
  const db = await getDb();
  const row = await db.get<{ user_id: number; receipt_name: string | null; receipt_mime: string | null; receipt_data: string | null }>(
    "SELECT user_id, receipt_name, receipt_mime, receipt_data FROM expense_reports WHERE id = ?", id
  );
  if (!row || (!user.owner && row.user_id !== user.uid)) return new Response("Comprobante no encontrado", { status: 404 });
  if (!row.receipt_data || !row.receipt_mime || !["application/pdf", "image/jpeg", "image/png"].includes(row.receipt_mime)) {
    return new Response("Comprobante no encontrado", { status: 404 });
  }

  const bytes = new Uint8Array(Buffer.from(row.receipt_data, "base64"));
  const filename = encodeURIComponent(row.receipt_name || `comprobante-${id}`);
  return new Response(bytes, {
    headers: {
      "Content-Type": row.receipt_mime,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `inline; filename*=UTF-8''${filename}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
