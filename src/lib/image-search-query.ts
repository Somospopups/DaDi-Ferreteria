import path from "path";
import fs from "fs";
import { getDb } from "./db";
import { foldText } from "./format";
import {
  IMAGE_SEARCH_MODEL,
  cosineSimilarity,
  embedImageFromBuffer,
  embedText,
  getCuratedVectors,
  hasEmbeddings,
  imageHash,
  loadEmbeddings,
  productText,
  scoreLabelBoost,
  upsertEmbedding,
} from "./image-search";

export type ImageSearchResult = {
  id: number;
  slug: string;
  name: string;
  brand: string | null;
  description: string | null;
  price: number;
  unit: string;
  image: string | null;
  store_name: string;
  store_slug: string;
  store_color: string;
  category_name: string | null;
  score: number;
};

type ProductRow = {
  id: number;
  slug: string;
  name: string;
  brand: string | null;
  description: string | null;
  price: number;
  unit: string;
  image: string | null;
  store_name: string;
  store_slug: string;
  store_color: string;
  category_name: string | null;
};

const PRODUCT_SELECT = `
  SELECT p.id, p.slug, p.name, p.brand, p.description, p.price, p.unit, p.image,
         s.name AS store_name, s.slug AS store_slug, s.color AS store_color,
         c.name AS category_name
  FROM products p
  JOIN stores s ON s.id = p.store_id
  LEFT JOIN categories c ON c.id = p.category_id
  WHERE p.active = 1 AND s.active = 1
`;

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

declare global {
  // eslint-disable-next-line no-var
  var __dadiImageIndex: Promise<void> | undefined;
}

async function ensureImageIndex(products: ProductRow[], model = IMAGE_SEARCH_MODEL) {
  if (await hasEmbeddings(model)) return;
  if (!globalThis.__dadiImageIndex) {
    globalThis.__dadiImageIndex = (async () => {
      // Indexado automático la primera vez (costo $0, local). Se guarda en SQLite.
      for (const p of products) {
        try {
          const tVec = await embedText(productText(p));
          await upsertEmbedding({ productId: p.id, kind: "text", vector: tVec, model });
        } catch {
          // seguimos con el resto
        }
        const imgPath = publicImagePathToFs(p.image);
        if (!imgPath) continue;
        try {
          const buf = fs.readFileSync(imgPath);
          const hash = imageHash(buf);
          const iVec = await embedImageFromBuffer(buf);
          await upsertEmbedding({ productId: p.id, kind: "image", vector: iVec, imageHash: hash, model });
        } catch {
          // imagen local inválida: ignorar
        }
      }
    })().catch((e) => {
      globalThis.__dadiImageIndex = undefined;
      throw e;
    });
  }
  await globalThis.__dadiImageIndex;
}

export async function searchProductsByImage(buffer: Buffer, opts?: { limit?: number }) {
  const limit = opts?.limit ?? 10;
  const model = IMAGE_SEARCH_MODEL;

  const db = await getDb();
  const products = await db.all<ProductRow>(PRODUCT_SELECT);
  if (products.length === 0) {
    return { items: [] as ImageSearchResult[], labels: [] as string[], usedEmbeddings: false, bestScore: 0 };
  }

  // Embedding de la foto consultada (1 sola inferencia).
  let queryVec: Float32Array;
  try {
    queryVec = await embedImageFromBuffer(buffer);
  } catch {
    throw new Error("No pude analizar la imagen. Probá con otra foto (bien enfocada y de cerca).");
  }

  // Fase 1 semántica: etiquetas curadas (texto) comparadas con la imagen (CLIP multimodal) + boost por texto.
  let labelScores: { label: string; score: number }[] = [];
  try {
    const curated = await getCuratedVectors();
    labelScores = curated
      .map((c) => ({ label: c.label, score: cosineSimilarity(queryVec, c.vec) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  } catch {
    // si falla, seguimos solo con visual/texto-producto
  }
  // Umbral conservador: CLIP suele dar ~0.20-0.24 aun sin match real; evitamos "detectados" falsos.
  const topLabelScore = labelScores[0]?.score ?? 0;
  const topLabels = labelScores
    .filter((l) => l.score >= 0.255 && l.score >= topLabelScore - 0.015)
    .slice(0, 2)
    .map((l) => l.label);

  // Asegurar índice local (primera vez). Se persiste en SQLite para que las siguientes sean rápidas.
  try {
    await ensureImageIndex(products, model);
  } catch {
    // seguimos con fallback por etiquetas
  }

  // Fase 2: similitud visual contra embeddings precomputados del catálogo.
  let imageEmb = new Map<number, Float32Array>();
  let textEmb = new Map<number, Float32Array>();
  let usedEmbeddings = false;
  try {
    if (await hasEmbeddings(model)) {
      const loaded = await loadEmbeddings(model);
      imageEmb = loaded.image;
      textEmb = loaded.text;
      usedEmbeddings = imageEmb.size > 0 || textEmb.size > 0;
    }
  } catch {
    usedEmbeddings = false;
  }

  const scored = products.map((p) => {
    const imgVec = imageEmb.get(p.id);
    const txtVec = textEmb.get(p.id);
    const visual = imgVec ? cosineSimilarity(queryVec, imgVec) : 0; // -1..1
    const semantic = txtVec ? cosineSimilarity(queryVec, txtVec) : 0; // imagen↔texto
    const labelBoost = scoreLabelBoost(topLabels, p);

    // Normalizaciones a 0..1 (calibradas para CLIP ViT-B/32)
    // Visual imagen-imagen: ~0.55+ muy parecido, ~0.30-0.45 posible, <0.25 ruido.
    const visualN = clamp01((visual - 0.22) / 0.38);
    // Semántica imagen-texto: ~0.28+ relevante, <0.22 ruido.
    const semanticN = clamp01((semantic - 0.20) / 0.13);
    const labelN = clamp01(labelBoost);

    // Pesos híbridos (fase 2 + fase 1). Si falta visual, sube peso semántico/label.
    let score = 0;
    if (imgVec && txtVec) score = visualN * 0.62 + semanticN * 0.25 + labelN * 0.13;
    else if (imgVec) score = visualN * 0.82 + labelN * 0.18;
    else if (txtVec) score = semanticN * 0.75 + labelN * 0.25;
    else score = labelN * 0.5; // último recurso

    // Bonus pequeño por coincidencia directa de tokens de labels confiables en nombre.
    const hay = foldText([p.name, p.brand, p.description, p.category_name].filter(Boolean).join(" "));
    let direct = 0;
    for (const l of topLabels) for (const t of foldText(l).split(" ")) if (t.length >= 4 && hay.includes(t)) direct += 0.015;
    score = clamp01(score + Math.min(0.09, direct));

    return { ...p, score };
  });

  scored.sort((a, b) => b.score - a.score || a.price - b.price);

  // Filtrar ruido: si el mejor score es muy bajo, devolver pocos y marcar baja confianza.
  const best = scored[0]?.score ?? 0;
  const minScore = best >= 0.62 ? 0.30 : best >= 0.45 ? 0.24 : 0.16;
  const maxItems = best >= 0.62 ? limit : best >= 0.45 ? Math.min(limit, 6) : Math.min(limit, 4);
  const items = scored.filter((p) => p.score >= minScore).slice(0, maxItems);
  // Sin etiquetas semánticas confiables, exigimos más evidencia para considerarlo "alto".
  const confidence: "high" | "medium" | "low" =
    best >= 0.72 && topLabels.length > 0 ? "high"
    : best >= 0.78 ? "high"
    : best >= 0.58 || (best >= 0.50 && topLabels.length > 0) ? "medium"
    : "low";

  return { items, labels: topLabels, usedEmbeddings, bestScore: best, confidence };
}

export function publicImagePathToFs(image: string | null | undefined): string | null {
  if (!image) return null;
  if (image.startsWith("http://") || image.startsWith("https://")) return null;
  const rel = image.replace(/^\/+/, "");
  const full = path.join(process.cwd(), "public", rel);
  if (!fs.existsSync(full)) return null;
  return full;
}
