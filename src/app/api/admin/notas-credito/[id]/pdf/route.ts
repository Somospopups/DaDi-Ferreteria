import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { getComprobanteNotaCredito } from "@/lib/comprobante";
import { buildComprobanteA4, buildComprobanteTicket80 } from "@/lib/pdf-doc";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role !== "admin") return new Response("No autorizado", { status: 401 });
  const { id } = await params;

  const c = await getComprobanteNotaCredito(Number(id));
  if (!c) return new Response("No encontrada", { status: 404 });

  const ticket = req.nextUrl.searchParams.get("formato") === "ticket";
  const buf = ticket ? await buildComprobanteTicket80(c) : await buildComprobanteA4(c);
  const filename = `${c.codigo}${c.letra ? "-" + c.letra : ""}${ticket ? "-ticket" : ""}.pdf`;
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
