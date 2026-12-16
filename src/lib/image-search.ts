import path from "path";
import fs from "fs";
import crypto from "crypto";
import { getDb } from "./db";
import { foldText } from "./format";

export const IMAGE_SEARCH_MODEL = "Xenova/clip-vit-base-patch32";
export const IMAGE_SEARCH_KIND_IMAGE = "image" as const;
export const IMAGE_SEARCH_KIND_TEXT = "text" as const;

type EmbedKind = typeof IMAGE_SEARCH_KIND_IMAGE | typeof IMAGE_SEARCH_KIND_TEXT;

type ClipModule = typeof import("@huggingface/transformers");

type ClipRuntime = {
  RawImage: ClipModule["RawImage"];
  tokenizer: (texts: string[], options?: Record<string, unknown>) => Promise<unknown>;
  processor: (image: unknown) => Promise<unknown>;
  textModel: (inputs: unknown) => Promise<Record<string, unknown>>;
  visionModel: (inputs: unknown) => Promise<Record<string, unknown>>;
};

declare global {
  // eslint-disable-next-line no-var
  var __dadiClip: Promise<ClipRuntime> | undefined;
}

function getModelCacheDir() {
  const dir =
    process.env.DADI_MODELS_DIR ||
    (process.env.VERCEL ? "/tmp/dadi-models" : path.join(process.cwd(), "data", "models"));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function getClip(): Promise<ClipRuntime> {
  if (!globalThis.__dadiClip) {
    globalThis.__dadiClip = (async () => {
      const mod = await import("@huggingface/transformers");
      const env = (mod as unknown as { env: { cacheDir: string; allowLocalModels: boolean } }).env;
      env.cacheDir = getModelCacheDir();
      env.allowLocalModels = true;
      // Evitamos fetch remoto inesperado salvo descarga del modelo (que se cachea).
      // Si el modelo ya está en cache, no hay red.
      const model = IMAGE_SEARCH_MODEL;
      const m = mod as unknown as {
        AutoTokenizer: { from_pretrained: (model: string) => Promise<ClipRuntime["tokenizer"]> };
        AutoProcessor: { from_pretrained: (model: string) => Promise<ClipRuntime["processor"]> };
        CLIPTextModelWithProjection: { from_pretrained: (model: string, opts?: Record<string, unknown>) => Promise<ClipRuntime["textModel"]> };
        CLIPVisionModelWithProjection: { from_pretrained: (model: string, opts?: Record<string, unknown>) => Promise<ClipRuntime["visionModel"]> };
        RawImage: ClipModule["RawImage"];
      };
      const [tokenizer, processor, textModel, visionModel] = await Promise.all([
        m.AutoTokenizer.from_pretrained(model),
        m.AutoProcessor.from_pretrained(model),
        m.CLIPTextModelWithProjection.from_pretrained(model, { dtype: "q8" }),
        m.CLIPVisionModelWithProjection.from_pretrained(model, { dtype: "q8" }),
      ]);
      return { RawImage: m.RawImage, tokenizer, processor, textModel, visionModel };
    })().catch((err) => {
      // Permite reintentar si falló la carga/descarga.
      globalThis.__dadiClip = undefined;
      throw err;
    });
  }
  return globalThis.__dadiClip;
}

function toFloat32(value: unknown): Float32Array {
  // transformers.js devuelve Tensor con .data (TypedArray) y .dims
  const v = value as { data?: unknown } | null;
  const data = (v && typeof v === "object" && "data" in v ? v.data : value) as unknown;
  if (data instanceof Float32Array) return new Float32Array(data);
  if (ArrayBuffer.isView(data)) return Float32Array.from(data as unknown as ArrayLike<number>);
  if (Array.isArray(data)) return Float32Array.from(data.flat(2));
  throw new Error("Embedding inválido");
}

function l2normalize(vec: Float32Array): Float32Array {
  let sum = 0;
  for (let i = 0; i < vec.length; i++) sum += vec[i] * vec[i];
  const norm = Math.sqrt(sum) || 1;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
  return out;
}

export function vecToBlob(vec: Float32Array): Buffer {
  const normalized = l2normalize(vec);
  return Buffer.from(normalized.buffer, normalized.byteOffset, normalized.byteLength);
}

export function blobToVec(blob: Buffer | Uint8Array): Float32Array {
  const b = Buffer.isBuffer(blob) ? blob : Buffer.from(blob);
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  return new Float32Array(ab);
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return dot; // ya normalizados (L2)
}

export async function embedImageFromBuffer(buffer: Buffer): Promise<Float32Array> {
  const clip = await getClip();
  const bytes = new Uint8Array(buffer);
  const blob = new Blob([bytes]);
  const image = await clip.RawImage.fromBlob(blob);
  const inputs = await clip.processor(image);
  const out = await clip.visionModel(inputs);
  const emb = out?.image_embeds ?? out?.pooler_output ?? out?.last_hidden_state;
  return l2normalize(toFloat32(emb));
}

export async function embedText(text: string): Promise<Float32Array> {
  const clip = await getClip();
  const inputs = await clip.tokenizer([text], { padding: true, truncation: true });
  const out = await clip.textModel(inputs);
  const emb = out?.text_embeds ?? out?.pooler_output ?? out?.last_hidden_state;
  return l2normalize(toFloat32(emb));
}

export function imageHash(buffer: Buffer): string {
  return crypto.createHash("sha1").update(buffer).digest("hex");
}

export function productText(p: { name: string; brand?: string | null; description?: string | null; category_name?: string | null; store_name?: string | null }) {
  return [p.name, p.brand, p.category_name, p.description, p.store_name].filter(Boolean).join(". ");
}

export async function hasEmbeddings(model = IMAGE_SEARCH_MODEL): Promise<boolean> {
  try {
    const db = await getDb();
    const row = await db.get<{ ok: number }>("SELECT 1 AS ok FROM product_embeddings WHERE model = ? LIMIT 1", model);
    return !!row?.ok;
  } catch {
    return false;
  }
}

type EmbRow = { product_id: number; kind: EmbedKind; dim: number; vector: Buffer | Uint8Array | ArrayBuffer; image_hash: string | null };

export async function loadEmbeddings(model = IMAGE_SEARCH_MODEL): Promise<{ image: Map<number, Float32Array>; text: Map<number, Float32Array> }> {
  const db = await getDb();
  const rows = await db.all<EmbRow>("SELECT product_id, kind, dim, vector, image_hash FROM product_embeddings WHERE model = ?", model);
  const image = new Map<number, Float32Array>();
  const text = new Map<number, Float32Array>();
  for (const r of rows) {
    const raw = r.vector instanceof ArrayBuffer ? Buffer.from(r.vector) : Buffer.from(r.vector as Uint8Array);
    const vec = blobToVec(raw);
    if (r.kind === "image") image.set(r.product_id, vec);
    else text.set(r.product_id, vec);
  }
  return { image, text };
}

export async function upsertEmbedding(opts: { productId: number; kind: EmbedKind; vector: Float32Array; imageHash?: string | null; model?: string }) {
  const model = opts.model ?? IMAGE_SEARCH_MODEL;
  const blob = vecToBlob(opts.vector);
  const db = await getDb();
  await db.run(
    `INSERT INTO product_embeddings (product_id, kind, model, dim, vector, image_hash, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(product_id, kind, model) DO UPDATE SET
       dim=excluded.dim, vector=excluded.vector, image_hash=excluded.image_hash, updated_at=datetime('now')`,
    opts.productId, opts.kind, model, opts.vector.length, blob, opts.imageHash ?? null
  );
}

// Etiquetas curadas de ferretería/sanitarios para dar "semántica" (fase 1) a costo $0.
export const CURATED_TERMS: { label: string; text: string }[] = [
  { label: "fuelle corrugado mochila inodoro", text: "fuelle corrugado de goma para mochila de inodoro deposito sanitario" },
  { label: "mochila inodoro deposito", text: "mochila de inodoro deposito para baño sanitario" },
  { label: "valvula descarga inodoro", text: "valvula de descarga para mochila de inodoro" },
  { label: "flotante mochila", text: "flotante valvula de carga para mochila de inodoro" },
  { label: "asiento tapa inodoro", text: "tapa asiento de inodoro baño" },
  { label: "flexible agua canilla", text: "flexible de agua para canilla griferia conexion" },
  { label: "canilla griferia", text: "canilla griferia llave de agua baño cocina" },
  { label: "sifon desague", text: "sifon desague para pileta baño cocina" },
  { label: "codo caño pvc", text: "codo para caño pvc sanitario plomeria 90 grados" },
  { label: "tee caño pvc", text: "tee conexion para caño pvc plomeria" },
  { label: "union cupla caño", text: "union cupla para caño plomeria rosca" },
  { label: "llave paso", text: "llave de paso agua gas" },
  { label: "cinta teflon", text: "cinta teflon sellador roscas plomeria" },
  { label: "cemento adhesivo pvc", text: "cemento adhesivo para caños pvc plomeria" },
  { label: "abrazadera clamp", text: "abrazadera metalica para manguera caño" },
  { label: "manguera", text: "manguera de agua jardin riego" },
  { label: "tornillo tarugo", text: "tornillo con tarugo fijacion pared" },
  { label: "bulon tuerca", text: "bulon con tuerca arandela metal" },
  { label: "disco corte amoladora", text: "disco de corte para amoladora metal" },
  { label: "pintura latex rodillo", text: "pintura latex rodillo para pared" },
  { label: "cable electrico", text: "cable electrico unipolar" },
  { label: "enchufe toma interruptor", text: "enchufe toma corriente interruptor luz electricidad" },
  { label: "lampara led", text: "lampara led foco luz" },
  { label: "candado cerradura", text: "candado cerradura seguridad puerta" },
  { label: "bisagra", text: "bisagra para puerta mueble" },
];

let _curatedVecs: Promise<{ label: string; vec: Float32Array }[]> | undefined;

export async function getCuratedVectors() {
  if (!_curatedVecs) {
    _curatedVecs = Promise.all(
      CURATED_TERMS.map(async (t) => ({ label: t.label, vec: await embedText(t.text) }))
    ).catch((e) => {
      _curatedVecs = undefined;
      throw e;
    });
  }
  return _curatedVecs;
}

export function scoreLabelBoost(labels: string[], product: { name: string; brand?: string | null; description?: string | null; category_name?: string | null }) {
  if (!labels.length) return 0;
  const hay = foldText([product.name, product.brand, product.category_name, product.description].filter(Boolean).join(" "));
  let score = 0;
  for (const label of labels) {
    const terms = foldText(label).split(" ").filter((t) => t.length >= 3);
    let hits = 0;
    for (const t of terms) if (hay.includes(t)) hits++;
    if (terms.length > 0) score = Math.max(score, hits / terms.length);
  }
  return score; // 0..1
}
