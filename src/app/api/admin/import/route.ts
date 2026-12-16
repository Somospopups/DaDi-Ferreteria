import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { parsePriceFile } from "@/lib/import/parse";
import { runPreview, runCommit, type ImportSpec } from "@/lib/import/engine";
import { slugify } from "@/lib/format";
import { normLabel } from "@/lib/import/compute";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type ProfileRow = {
  id: number;
  store_id: number;
  name: string;
  sheet_name: string | null;
  header_row: number;
  mapping: string;
  options: string;
  cols: number | null;
  hdr_sig: string | null;
  last_import_at: string | null;
  last_import_file: string | null;
  last_import_stats: string | null;
};

function parseSpec(raw: unknown): ImportSpec {
  if (typeof raw !== "string" || !raw.trim()) return { auto: true };
  try {
    const s = JSON.parse(raw) as ImportSpec;
    return s && typeof s === "object" ? s : { auto: true };
  } catch {
    return { auto: true };
  }
}

/** ¿Este perfil sirvió para esta hoja? (misma firma de columnas o, si no hay datos, mismo nombre de hoja) */
function profileMatches(p: ProfileRow, sheetName: string, cols: number, hdrSig: string): boolean {
  if (p.cols != null) {
    if (p.cols !== cols) return false;
    if ((p.hdr_sig ?? "") !== hdrSig) return false;
    return true;
  }
  // perfiles viejos sin firma: solo por nombre de hoja
  return !!p.sheet_name && p.sheet_name === sheetName;
}

type StoreHit = { id: number; name: string; created: boolean };

/**
 * Busca la tienda por id; si no está (en Vercel cada instancia tiene su propia base),
 * la busca por nombre y, si es admin y tampoco existe, la vuelve a crear sola.
 */
function resolveStore(
  db: ReturnType<typeof getDb>,
  session: { role: string; uid: number },
  storeIdRaw: number | null,
  storeNameRaw: string
): { store?: StoreHit; error?: { msg: string; status: number } } {
  type Row = { id: number; name: string; owner_user_id: number | null };
  let st: Row | undefined;
  if (storeIdRaw) st = db.prepare("SELECT id, name, owner_user_id FROM stores WHERE id = ?").get(storeIdRaw) as Row | undefined;
  if (!st && storeNameRaw) st = db.prepare("SELECT id, name, owner_user_id FROM stores WHERE lower(name) = lower(?)").get(storeNameRaw) as Row | undefined;

  if (st) {
    if (session.role === "vendor" && st.owner_user_id !== session.uid) {
      return { error: { msg: "No podés importar sobre esa tienda.", status: 403 } };
    }
    return { store: { id: st.id, name: st.name, created: false } };
  }

  // no existe en esta instancia
  if (session.role === "vendor") {
    // el vendedor solo puede importar a SUS tiendas: si la guardada no está, usamos la suya
    const own = db.prepare("SELECT id, name FROM stores WHERE owner_user_id = ? ORDER BY id LIMIT 1").get(session.uid) as { id: number; name: string } | undefined;
    if (own) return { store: { id: own.id, name: own.name, created: false } };
    return { error: { msg: "Tu usuario no tiene una tienda asignada.", status: 400 } };
  }

  const name = storeNameRaw.trim();
  if (name.length < 2) return {};
  let slug = slugify(name) || `proveedor-${Date.now().toString(36)}`;
  if (db.prepare("SELECT 1 FROM stores WHERE slug = ?").get(slug)) slug = `${slug}-${Date.now().toString(36)}`;
  const res = db
    .prepare("INSERT INTO stores (name, slug, type, active, color) VALUES (?, ?, 'distribuidor', 1, ?)")
    .run(name, slug, "#166534");
  revalidatePath("/admin", "layout");
  return { store: { id: Number(res.lastInsertRowid), name, created: true } };
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || (session.role !== "admin" && session.role !== "vendor")) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const db = getDb();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "No se pudo leer el archivo enviado." }, { status: 400 });
  }
  const action = String(form.get("action") ?? "preview");
  const spec = parseSpec(form.get("spec"));
  const storeIdRaw = Number(form.get("storeId") ?? 0) || null;
  const storeNameRaw = String(form.get("storeName") ?? "").trim();

  // ---- alta rápida de proveedor (tienda) ----
  if (action === "create-store") {
    if (session.role !== "admin") return NextResponse.json({ error: "Solo el administrador puede crear proveedores." }, { status: 403 });
    const name = String(form.get("name") ?? "").trim();
    if (name.length < 2) return NextResponse.json({ error: "Poné un nombre para el proveedor." }, { status: 400 });
    const exists = db.prepare("SELECT id FROM stores WHERE lower(name) = lower(?)").get(name) as { id: number } | undefined;
    if (exists) return NextResponse.json({ store: { id: exists.id, name } });
    let slug = slugify(name) || `proveedor-${Date.now().toString(36)}`;
    if (db.prepare("SELECT 1 FROM stores WHERE slug = ?").get(slug)) slug = `${slug}-${Date.now().toString(36)}`;
    const res = db
      .prepare("INSERT INTO stores (name, slug, type, active, color) VALUES (?, ?, 'distribuidor', 1, ?)")
      .run(name, slug, "#166534");
    const id = Number(res.lastInsertRowid);
    revalidatePath("/admin", "layout");
    return NextResponse.json({ store: { id, name } });
  }

  // ---- permisos sobre la tienda: admin → cualquiera; vendedor → solo las propias ----
  // (si la tienda "no existe" en esta instancia se busca por nombre y se recrea sola)
  const resolved = resolveStore(db, session, storeIdRaw, storeNameRaw);
  if (resolved.error) return NextResponse.json({ error: resolved.error.msg }, { status: resolved.error.status });
  const store = resolved.store ?? null;
  const storeId = store?.id ?? null;

  // ---- guardar el formato del proveedor (perfil) sin importar ----
  if (action === "save-profile") {
    if (!storeId) return NextResponse.json({ error: "Elegí el proveedor primero, o escribí su nombre en el paso 1." }, { status: 400 });
    const name = String(form.get("profileName") ?? "").trim() || "Formato principal";
    const sheetName = spec.sheetName ?? "";
    const existing = db.prepare("SELECT id FROM import_profiles WHERE store_id = ? AND lower(name) = lower(?)").get(storeId, name) as { id: number } | undefined;
    const cols = spec.cols ?? null;
    const hdrSig = spec.hdrSig ?? "";
    if (existing) {
      db.prepare("UPDATE import_profiles SET sheet_name = ?, header_row = ?, mapping = ?, options = ?, cols = ?, hdr_sig = ?, updated_at = datetime('now') WHERE id = ?").run(
        sheetName, spec.headerRow ?? -1, JSON.stringify(spec.mapping ?? {}), JSON.stringify(spec.options ?? {}), cols, hdrSig, existing.id
      );
      return NextResponse.json({ ok: true, profileId: existing.id, name });
    }
    const res = db.prepare(
      "INSERT INTO import_profiles (store_id, name, sheet_name, header_row, mapping, options, cols, hdr_sig) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(storeId, name, sheetName, spec.headerRow ?? -1, JSON.stringify(spec.mapping ?? {}), JSON.stringify(spec.options ?? {}), cols, hdrSig);
    return NextResponse.json({ ok: true, profileId: Number(res.lastInsertRowid), name });
  }

  // ---- delete-profile ----
  if (action === "delete-profile") {
    const id = Number(form.get("profileId") ?? 0);
    const prof = db.prepare("SELECT store_id FROM import_profiles WHERE id = ?").get(id) as { store_id: number } | undefined;
    if (!prof) return NextResponse.json({ error: "El formato no existe." }, { status: 404 });
    if (session.role === "vendor") {
      const own = db.prepare("SELECT 1 FROM stores WHERE id = ? AND owner_user_id = ?").get(prof.store_id, session.uid);
      if (!own) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
    }
    db.prepare("DELETE FROM import_profiles WHERE id = ?").run(id);
    return NextResponse.json({ ok: true });
  }

  // ---- a partir de acá hace falta el archivo ----
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "No llegó ningún archivo." }, { status: 400 });
  }
  if (file.size > 15 * 1024 * 1024) {
    return NextResponse.json({ error: "El archivo pesa más de 15 MB. Partilo en partes más chicas." }, { status: 413 });
  }
  let parsed;
  try {
    parsed = parsePriceFile(file.name, Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    return NextResponse.json({ error: "No pude leer el archivo: " + (e instanceof Error ? e.message : "formato desconocido") }, { status: 400 });
  }
  if (!parsed.sheets.length || parsed.sheets.every((s) => s.rows.length === 0)) {
    return NextResponse.json({ error: "El archivo no tiene datos." }, { status: 400 });
  }

  // ---- preview / analyze ----
  if (action === "preview") {
    // ¿hay un formato guardado para este proveedor que sirva para ESTA hoja?
    let usedProfile: { id: number; name: string } | null = null;
    let effectiveSpec: ImportSpec = { ...spec };
    const wantsAuto = spec.auto === true || (spec.mapping == null && spec.sheetIndex == null && spec.headerRow == null);
    if (wantsAuto && storeId) {
      const profiles = db.prepare(
        "SELECT * FROM import_profiles WHERE store_id = ? ORDER BY last_import_at IS NULL, last_import_at DESC, id DESC"
      ).all(storeId) as ProfileRow[];
      // Primero detectamos la hoja/encabezado de forma natural y sacamos su firma
      const base = runPreview(parsed, { auto: true });
      const sheet = parsed.sheets[base.sheetIndex];
      const sheetName = sheet?.name ?? "";
      const hit = profiles.find((p) => profileMatches(p, sheetName, base.cols, base.hdrSig));
      if (hit) {
        let mapping: unknown = {};
        let options: unknown = {};
        try { mapping = JSON.parse(hit.mapping); } catch {}
        try { options = JSON.parse(hit.options); } catch {}
        // el perfil puede indicar otra hoja (p.ej. si el archivo cambió de orden de hojas)
        const idx = hit.sheet_name ? parsed.sheets.findIndex((s) => s.name === hit.sheet_name) : base.sheetIndex;
        const targetIdx = idx >= 0 ? idx : base.sheetIndex;
        const sheetColsNow = parsed.sheets[targetIdx] ? Math.max(...parsed.sheets[targetIdx].rows.map((r) => r.length), 0) : base.cols;
        const hdrCells = hit.header_row >= 0 ? parsed.sheets[targetIdx]?.rows[hit.header_row] : undefined;
        const sigNow = { cols: sheetColsNow, hdrSig: hit.header_row >= 0 && hdrCells ? hdrCells.map((c) => normLabel(c)).filter(Boolean).join("|") : "" };
        // solo aplicar si la hoja destino de verdad coincide con la firma guardada
        if (sigNow.cols === (hit.cols ?? sigNow.cols) && sigNow.hdrSig === (hit.hdr_sig ?? sigNow.hdrSig)) {
          effectiveSpec = {
            auto: false,
            sheetIndex: targetIdx,
            sheetName,
            headerRow: hit.header_row,
            mapping: mapping as ImportSpec["mapping"],
            options: options as ImportSpec["options"],
          };
          usedProfile = { id: hit.id, name: hit.name };
        }
      }
    }
    const preview = runPreview(parsed, effectiveSpec);
    const profiles = storeId
      ? (db.prepare(
          "SELECT id, name, sheet_name, last_import_at, last_import_file, last_import_stats FROM import_profiles WHERE store_id = ? ORDER BY id DESC"
        ).all(storeId) as Omit<ProfileRow, "mapping" | "options" | "header_row" | "store_id" | "cols" | "hdr_sig">[])
      : [];
    return NextResponse.json({ preview, usedProfile, profiles, store });
  }

  // ---- commit (importar de verdad) ----
  if (action === "commit") {
    if (!storeId) return NextResponse.json({ error: "Elegí el proveedor/tienda destino, o escribí su nombre en el paso 1." }, { status: 400 });
    let result;
    try {
      result = runCommit(db, storeId, parsed, spec);
    } catch (e) {
      return NextResponse.json({ error: "Se canceló la importación por un error: " + (e instanceof Error ? e.message : "desconocido") }, { status: 500 });
    }
    // guardar/actualizar el formato usado
    const profileName = String(form.get("profileName") ?? "").trim();
    if (profileName || spec.mapping) {
      const name = profileName || `Formato ${parsed.fileName.replace(/\.[^.]+$/, "").slice(0, 60)}`;
      const sheetName = spec.sheetName ?? parsed.sheets[spec.sheetIndex ?? 0]?.name ?? "";
      const statsJson = JSON.stringify({ created: result.created, updated: result.updated, deactivated: result.deactivated, skipped: result.skipped });
      const colsNow = spec.cols ?? null;
      const sigNow = spec.hdrSig ?? "";
      const allProfiles = db.prepare("SELECT * FROM import_profiles WHERE store_id = ?").all(storeId) as ProfileRow[];
      const existing =
        allProfiles.find((p) => p.name.toLowerCase() === name.toLowerCase()) ??
        allProfiles.find((p) => p.cols === colsNow && (p.hdr_sig ?? "") === sigNow && colsNow != null) ??
        allProfiles.find((p) => !!p.sheet_name && p.sheet_name === sheetName && p.cols == null);
      const nowIso = new Date().toISOString();
      if (existing) {
        db.prepare(
          `UPDATE import_profiles SET name = ?, sheet_name = ?, header_row = ?, mapping = ?, options = ?, cols = ?, hdr_sig = ?,
             last_import_at = ?, last_import_file = ?, last_import_stats = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(name, sheetName, spec.headerRow ?? -1, JSON.stringify(spec.mapping ?? {}), JSON.stringify(spec.options ?? {}), colsNow, sigNow, nowIso, parsed.fileName, statsJson, existing.id);
      } else {
        db.prepare(
          `INSERT INTO import_profiles (store_id, name, sheet_name, header_row, mapping, options, cols, hdr_sig, last_import_at, last_import_file, last_import_stats)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(storeId, name, sheetName, spec.headerRow ?? -1, JSON.stringify(spec.mapping ?? {}), JSON.stringify(spec.options ?? {}), colsNow, sigNow, nowIso, parsed.fileName, statsJson);
      }
    }
    revalidatePath("/admin/products");
    revalidatePath("/productos");
    revalidatePath("/");
    const storeName = (db.prepare("SELECT name FROM stores WHERE id = ?").get(storeId) as { name: string } | undefined)?.name ?? store?.name ?? "";
    return NextResponse.json({ result, storeName, store });
  }

  return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
}

// GET: no se usa (mantiene el handler mínimo)
export function GET() {
  return NextResponse.json({ error: "Método no permitido." }, { status: 405 });
}
