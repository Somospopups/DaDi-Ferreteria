import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { staffUser } from "@/lib/guards";
import { getDb, type Db } from "@/lib/db";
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
async function resolveStore(
  db: Db,
  session: { role: string; uid: number },
  storeIdRaw: number | null,
  storeNameRaw: string
): Promise<{ store?: StoreHit; error?: { msg: string; status: number } }> {
  type Row = { id: number; name: string; owner_user_id: number | null };
  let st: Row | undefined;
  if (storeIdRaw) st = await db.get("SELECT id, name, owner_user_id FROM stores WHERE id = ?", storeIdRaw) as Row | undefined;
  if (!st && storeNameRaw) st = await db.get("SELECT id, name, owner_user_id FROM stores WHERE lower(name) = lower(?)", storeNameRaw) as Row | undefined;

  if (st) {
    if (session.role === "vendor" && st.owner_user_id !== session.uid) {
      return { error: { msg: "No podés importar sobre esa tienda.", status: 403 } };
    }
    return { store: { id: st.id, name: st.name, created: false } };
  }

  // no existe en esta instancia
  if (session.role === "vendor") {
    // el vendedor solo puede importar a SUS tiendas: si la guardada no está, usamos la suya
    const own = await db.get("SELECT id, name FROM stores WHERE owner_user_id = ? ORDER BY id LIMIT 1", session.uid) as { id: number; name: string } | undefined;
    if (own) return { store: { id: own.id, name: own.name, created: false } };
    return { error: { msg: "Tu usuario no tiene una tienda asignada.", status: 400 } };
  }

  const name = storeNameRaw.trim();
  if (name.length < 2) return {};
  let slug = slugify(name) || `proveedor-${Date.now().toString(36)}`;
  if (await db.get("SELECT 1 FROM stores WHERE slug = ?", slug)) slug = `${slug}-${Date.now().toString(36)}`;
  const res = await db.run("INSERT INTO stores (name, slug, type, active, color) VALUES (?, ?, 'distribuidor', 1, ?)", name, slug, "#166534");
  revalidatePath("/admin", "layout");
  return { store: { id: Number(res.lastInsertRowid), name, created: true } };
}

export async function POST(req: Request) {
  // v28: importar listas es parte de la función "productos" (el dueño siempre puede)
  const session = await staffUser();
  if (!session || !(session.owner || session.perms.includes("productos"))) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const db = await getDb();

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
    // crear proveedores nuevos: solo quien no está limitado a tiendas propias (dueño / administrativo / caja)
    if (session.role !== "admin") return NextResponse.json({ error: "Solo el administrador puede crear proveedores." }, { status: 403 });
    const name = String(form.get("name") ?? "").trim();
    if (name.length < 2) return NextResponse.json({ error: "Poné un nombre para el proveedor." }, { status: 400 });
    const exists = await db.get("SELECT id FROM stores WHERE lower(name) = lower(?)", name) as { id: number } | undefined;
    if (exists) return NextResponse.json({ store: { id: exists.id, name } });
    let slug = slugify(name) || `proveedor-${Date.now().toString(36)}`;
    if (await db.get("SELECT 1 FROM stores WHERE slug = ?", slug)) slug = `${slug}-${Date.now().toString(36)}`;
    const res = await db.run("INSERT INTO stores (name, slug, type, active, color) VALUES (?, ?, 'distribuidor', 1, ?)", name, slug, "#166534");
    const id = Number(res.lastInsertRowid);
    revalidatePath("/admin", "layout");
    return NextResponse.json({ store: { id, name } });
  }

  // ---- v25: listas importadas (agrupadas por nombre de lista/proveedor) ----
  if (action === "list-batches") {
    const listName = "COALESCE(NULLIF(b.profile_name, ''), NULLIF(b.file_name, ''), 'Lista')";
    const where = session.role === "vendor" ? "WHERE b.deleted_at IS NULL AND s.owner_user_id = ?" : "WHERE b.deleted_at IS NULL";
    const args = session.role === "vendor" ? [session.uid] : [];
    const groups = (await db.all(
      `SELECT b.store_id, ${listName} AS list_name, s.name AS store_name, MAX(b.created_at) AS last_at,
              COUNT(*) AS imports, SUM(b.created_count) AS created_sum, SUM(b.updated_count) AS updated_sum
         FROM import_batches b JOIN stores s ON s.id = b.store_id
         ${where}
        GROUP BY b.store_id, list_name
        ORDER BY last_at DESC LIMIT 60`, ...args)) as { store_id: number; list_name: string; store_name: string; last_at: string; imports: number; created_sum: number; updated_sum: number }[];
    const alive = (await db.all(
      `SELECT b.store_id, ${listName} AS list_name, COUNT(p.id) AS alive
         FROM import_batches b JOIN products p ON p.import_batch_id = b.id JOIN stores s ON s.id = b.store_id
         ${where}
        GROUP BY b.store_id, list_name`, ...args)) as { store_id: number; list_name: string; alive: number }[];
    const aliveMap = new Map(alive.map((a) => [`${a.store_id}|${a.list_name}`, a.alive]));
    const batches = groups.map((g) => ({
      key: `${g.store_id}|${g.list_name}`,
      store_id: g.store_id,
      list_name: g.list_name,
      store_name: g.store_name,
      last_at: g.last_at,
      imports: g.imports,
      alive: aliveMap.get(`${g.store_id}|${g.list_name}`) ?? 0,
    }));
    return NextResponse.json({ batches });
  }

  // ---- v25: borrar una lista importada y los artículos que trajo ----
  if (action === "delete-batch") {
    const batchStoreId = Number(form.get("storeId") ?? 0);
    const listName = String(form.get("listName") ?? "");
    if (!batchStoreId || !listName) return NextResponse.json({ error: "Falta la lista a borrar." }, { status: 400 });
    const st = await db.get("SELECT id, name, owner_user_id FROM stores WHERE id = ?", batchStoreId) as { id: number; name: string; owner_user_id: number | null } | undefined;
    if (!st) return NextResponse.json({ error: "El proveedor de esa lista no existe." }, { status: 404 });
    if (session.role === "vendor" && st.owner_user_id !== session.uid) {
      return NextResponse.json({ error: "No autorizado." }, { status: 403 });
    }
    const nameExpr = "COALESCE(NULLIF(profile_name, ''), NULLIF(file_name, ''), 'Lista')";
    const batches = (await db.all(
      `SELECT id FROM import_batches WHERE store_id = ? AND deleted_at IS NULL AND ${nameExpr} = ?`, batchStoreId, listName
    )) as { id: number }[];
    if (!batches.length) return NextResponse.json({ error: "La lista no existe o ya fue borrada." }, { status: 404 });
    const batchIds = batches.map((b) => b.id);
    const phB = batchIds.map(() => "?").join(",");
    // qué productos borra: los creados por esta lista (los que solo actualizó precios NO se tocan)
    const ids = (await db.all(`SELECT id FROM products WHERE import_batch_id IN (${phB})`, ...batchIds) as { id: number }[]).map((r) => r.id);
    let removedQuoteItems = 0;
    if (ids.length) {
      const phI = ids.map(() => "?").join(",");
      const qi = await db.get(`SELECT COUNT(*) AS c FROM quote_items WHERE product_id IN (${phI})`, ...ids) as { c: number };
      removedQuoteItems = Number(qi?.c ?? 0);
    }
    await db.tx(async (t) => {
      for (let i = 0; i < ids.length; i += 400) {
        const chunk = ids.slice(i, i + 400);
        const ph = chunk.map(() => "?").join(",");
        // los pedidos históricos conservan su detalle (order_items.product_id queda en NULL)
        await t.run(`UPDATE order_items SET product_id = NULL WHERE product_id IN (${ph})`, ...chunk);
        await t.run(`DELETE FROM quote_items WHERE product_id IN (${ph})`, ...chunk);
        await t.run(`DELETE FROM products WHERE id IN (${ph})`, ...chunk);
      }
      await t.run(`UPDATE import_batches SET deleted_at = datetime('now') WHERE id IN (${phB})`, ...batchIds);
    });
    revalidatePath("/admin/products");
    revalidatePath("/productos");
    revalidatePath("/");
    revalidatePath("/admin", "layout");
    return NextResponse.json({ ok: true, removed: ids.length, removedQuoteItems, label: listName, storeName: st.name });
  }

  // ---- permisos sobre la tienda: admin → cualquiera; vendedor → solo las propias ----
  // (si la tienda "no existe" en esta instancia se busca por nombre y se recrea sola)
  const resolved = await resolveStore(db, session, storeIdRaw, storeNameRaw);
  if (resolved.error) return NextResponse.json({ error: resolved.error.msg }, { status: resolved.error.status });
  const store = resolved.store ?? null;
  const storeId = store?.id ?? null;

  // ---- guardar el formato del proveedor (perfil) sin importar ----
  if (action === "save-profile") {
    if (!storeId) return NextResponse.json({ error: "Elegí el proveedor primero, o escribí su nombre en el paso 1." }, { status: 400 });
    const name = String(form.get("profileName") ?? "").trim() || "Formato principal";
    const sheetName = spec.sheetName ?? "";
    const existing = await db.get("SELECT id FROM import_profiles WHERE store_id = ? AND lower(name) = lower(?)", storeId, name) as { id: number } | undefined;
    const cols = spec.cols ?? null;
    const hdrSig = spec.hdrSig ?? "";
    if (existing) {
      await db.run("UPDATE import_profiles SET sheet_name = ?, header_row = ?, mapping = ?, options = ?, cols = ?, hdr_sig = ?, updated_at = datetime('now') WHERE id = ?", sheetName, spec.headerRow ?? -1, JSON.stringify(spec.mapping ?? {}), JSON.stringify(spec.options ?? {}), cols, hdrSig, existing.id);
      return NextResponse.json({ ok: true, profileId: existing.id, name });
    }
    const res = await db.run("INSERT INTO import_profiles (store_id, name, sheet_name, header_row, mapping, options, cols, hdr_sig) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", storeId, name, sheetName, spec.headerRow ?? -1, JSON.stringify(spec.mapping ?? {}), JSON.stringify(spec.options ?? {}), cols, hdrSig);
    return NextResponse.json({ ok: true, profileId: Number(res.lastInsertRowid), name });
  }

  // ---- delete-profile ----
  if (action === "delete-profile") {
    const id = Number(form.get("profileId") ?? 0);
    const prof = await db.get("SELECT store_id FROM import_profiles WHERE id = ?", id) as { store_id: number } | undefined;
    if (!prof) return NextResponse.json({ error: "El formato no existe." }, { status: 404 });
    if (session.role === "vendor") {
      const own = await db.get("SELECT 1 FROM stores WHERE id = ? AND owner_user_id = ?", prof.store_id, session.uid);
      if (!own) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
    }
    await db.run("DELETE FROM import_profiles WHERE id = ?", id);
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
      const profiles = await db.all("SELECT * FROM import_profiles WHERE store_id = ? ORDER BY last_import_at IS NULL, last_import_at DESC, id DESC", storeId) as ProfileRow[];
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
      ? (await db.all("SELECT id, name, sheet_name, last_import_at, last_import_file, last_import_stats FROM import_profiles WHERE store_id = ? ORDER BY id DESC", storeId) as Omit<ProfileRow, "mapping" | "options" | "header_row" | "store_id" | "cols" | "hdr_sig">[])
      : [];
    return NextResponse.json({ preview, usedProfile, profiles, store });
  }

  // ---- commit (importar de verdad) ----
  if (action === "commit") {
    if (!storeId) return NextResponse.json({ error: "Elegí el proveedor/tienda destino, o escribí su nombre en el paso 1." }, { status: 400 });
    let result;
    try {
      result = await runCommit(db, storeId, parsed, spec);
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
      const allProfiles = await db.all("SELECT * FROM import_profiles WHERE store_id = ?", storeId) as ProfileRow[];
      const existing =
        allProfiles.find((p) => p.name.toLowerCase() === name.toLowerCase()) ??
        allProfiles.find((p) => p.cols === colsNow && (p.hdr_sig ?? "") === sigNow && colsNow != null) ??
        allProfiles.find((p) => !!p.sheet_name && p.sheet_name === sheetName && p.cols == null);
      const nowIso = new Date().toISOString();
      let profileId: number;
      if (existing) {
        await db.run(`UPDATE import_profiles SET name = ?, sheet_name = ?, header_row = ?, mapping = ?, options = ?, cols = ?, hdr_sig = ?,
             last_import_at = ?, last_import_file = ?, last_import_stats = ?, updated_at = datetime('now') WHERE id = ?`, name, sheetName, spec.headerRow ?? -1, JSON.stringify(spec.mapping ?? {}), JSON.stringify(spec.options ?? {}), colsNow, sigNow, nowIso, parsed.fileName, statsJson, existing.id);
        profileId = existing.id;
      } else {
        const ins = await db.run(`INSERT INTO import_profiles (store_id, name, sheet_name, header_row, mapping, options, cols, hdr_sig, last_import_at, last_import_file, last_import_stats)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, storeId, name, sheetName, spec.headerRow ?? -1, JSON.stringify(spec.mapping ?? {}), JSON.stringify(spec.options ?? {}), colsNow, sigNow, nowIso, parsed.fileName, statsJson);
        profileId = Number(ins.lastInsertRowid);
      }
      await db.run("UPDATE import_batches SET profile_id = ?, profile_name = ? WHERE id = ?", profileId, name, result.batchId);
    } else {
      await db.run("UPDATE import_batches SET profile_name = ? WHERE id = ?", parsed.fileName.replace(/\.[^.]+$/, "").slice(0, 80), result.batchId);
    }
    revalidatePath("/admin/products");
    revalidatePath("/productos");
    revalidatePath("/");
    const storeName = (await db.get("SELECT name FROM stores WHERE id = ?", storeId) as { name: string } | undefined)?.name ?? store?.name ?? "";
    return NextResponse.json({ result, storeName, store });
  }

  return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
}

// GET: no se usa (mantiene el handler mínimo)
export function GET() {
  return NextResponse.json({ error: "Método no permitido." }, { status: 405 });
}
