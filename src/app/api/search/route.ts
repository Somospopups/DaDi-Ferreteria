import { NextResponse } from "next/server";
import { listProducts } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();

  if (q.length < 2) {
    return NextResponse.json({ items: [] });
  }

  const { items } = await listProducts({ q, limit: 6 });

  return NextResponse.json({
    items: items.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      description: p.description,
      price: p.price,
      unit: p.unit,
      image: p.image,
      store_name: p.store_name,
      store_slug: p.store_slug,
      store_color: p.store_color,
      category_name: p.category_name,
    })),
  });
}
