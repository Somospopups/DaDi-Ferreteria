import fs from "fs";
import path from "path";
import { getDb } from "../src/lib/db";
import { foldText } from "../src/lib/format";
import {
  IMAGE_SEARCH_MODEL,
  embedImageFromBuffer,
  embedText,
  imageHash,
  productText,
  upsertEmbedding,
} from "../src/lib/image-search";

type Row = {
  id: number;
  name: string;
  brand: string | null;
  description: string | null;
  image: string | null;
  category_name: string | null;
  store_name: string | null;
};

function resolveImagePath(image: string | null): string | null {
  if (!image) return null;
  if (image.startsWith("http://") || image.startsWith("https://")) return null;
  const rel = image.replace(/^\/+/, "");
  const full = path.join(process.cwd(), "public", rel);
  return fs.existsSync(full) ? full : null;
}

async function main() {
  const db = await getDb();
  const rows = await db.all<Row>(
    `SELECT p.id, p.name, p.brand, p.description, p.image, c.name AS category_name, s.name AS store_name
     FROM products p
     JOIN stores s ON s.id = p.store_id
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.active = 1 AND s.active = 1
     ORDER BY p.id`
  );

  console.log(`[image-search] Indexando ${rows.length} productos con ${IMAGE_SEARCH_MODEL}...`);
  let imgOk = 0;
  let txtOk = 0;
  let skipped = 0;

  for (const p of rows) {
    const text = productText(p);
    try {
      const tVec = await embedText(text);
      await upsertEmbedding({ productId: p.id, kind: "text", vector: tVec, model: IMAGE_SEARCH_MODEL });
      txtOk++;
    } catch (e) {
      console.error(`  [text] id=${p.id} ${p.name}: ${(e as Error).message}`);
    }

    const imgPath = resolveImagePath(p.image);
    if (!imgPath) {
      skipped++;
      continue;
    }
    try {
      const buf = fs.readFileSync(imgPath);
      const hash = imageHash(buf);
      const existing = await db.get<{ image_hash: string | null }>("SELECT image_hash FROM product_embeddings WHERE product_id=? AND kind='image' AND model=?", p.id, IMAGE_SEARCH_MODEL);
      if (existing?.image_hash === hash) {
        imgOk++;
        continue;
      }
      const iVec = await embedImageFromBuffer(buf);
      await upsertEmbedding({ productId: p.id, kind: "image", vector: iVec, imageHash: hash, model: IMAGE_SEARCH_MODEL });
      imgOk++;
      console.log(`  [img] ${p.id} ${p.name}`);
    } catch (e) {
      console.error(`  [img] id=${p.id} ${p.name}: ${(e as Error).message}`);
    }
  }

  console.log(`[image-search] Listo. texto=${txtOk} imagen=${imgOk} sin-imagen-local=${skipped}`);
  console.log("[image-search] La búsqueda por imagen ya puede usar el índice local (costo $0 por consulta).");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
