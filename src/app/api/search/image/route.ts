import { NextResponse } from "next/server";
import { searchProductsByImage } from "@/lib/image-search-query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("image");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Subí una foto para buscar." }, { status: 400 });
    }
    if (!file.type.startsWith("image/")) {
      return NextResponse.json({ error: "El archivo debe ser una imagen." }, { status: 400 });
    }
    // Límite 6MB (el cliente además la comprime).
    if (file.size > 6 * 1024 * 1024) {
      return NextResponse.json({ error: "La imagen es muy grande (máx. 6 MB)." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await searchProductsByImage(buffer, { limit: 10 });

    return NextResponse.json({
      items: result.items,
      labels: result.labels,
      usedEmbeddings: result.usedEmbeddings,
      bestScore: result.bestScore,
      confidence: result.confidence,
    });
  } catch (err) {
    console.error("image search error", err);
    const message = err instanceof Error ? err.message : "No se pudo buscar por imagen.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
