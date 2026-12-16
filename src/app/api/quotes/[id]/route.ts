import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getQuoteWithItems } from "@/lib/queries";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { id } = await params;
  const data = await getQuoteWithItems(Number(id));
  if (!data || data.quote.user_id !== session.uid) {
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }
  return NextResponse.json({ quote: data.quote, items: data.items });
}
