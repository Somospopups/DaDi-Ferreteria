import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getComprobanteFactura, getComprobanteNotaCredito } from "@/lib/comprobante";
import { buildComprobanteA4, buildComprobanteTicket80 } from "@/lib/pdf-doc";

export const dynamic = "force-dynamic";

/** PDF público (sin login) a partir del token de compartir */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{20,64}$/.test(token)) return new Response("No encontrado", { status: 404 });
  const db = await getDb();

  let c = null as Awaited<ReturnType<typeof getComprobanteFactura>> | Awaited<ReturnType<typeof getComprobanteNotaCredito>> | null;
  const inv = await db.get("SELECT id FROM invoices WHERE share_token = ?", token) as { id: number } | undefined;
  if (inv) c = await getComprobanteFactura(inv.id);
  else {
    const cn = await db.get("SELECT id FROM credit_notes WHERE share_token = ?", token) as { id: number } | undefined;
    if (cn) c = await getComprobanteNotaCredito(cn.id);
  }
  if (!c) return new Response("No encontrado", { status: 404 });

  const ticket = req.nextUrl.searchParams.get("formato") === "ticket";
  const buf = ticket ? await buildComprobanteTicket80(c) : await buildComprobanteA4(c);
  const filename = `${c.codigo}${c.letra ? "-" + c.letra : ""}${ticket ? "-ticket" : ""}.pdf`;
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${filename}"`, "Cache-Control": "no-store" },
  });
}
