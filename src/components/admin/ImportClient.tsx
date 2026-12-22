"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, Loader2, RefreshCw,
  Save, Trash2, Store, Plus, ChevronDown, ChevronUp, Sparkles, History,
} from "lucide-react";
import type { ImportField, ImportItem, ImportMapping, ImportOptions } from "@/lib/import/compute";
import { fmtDateTime } from "@/lib/format";
import { ConfirmDialog } from "@/components/ui/IosDialog";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import AdminDataTable, { type TableColumn } from "./AdminDataTable";

type StoreOpt = { id: number; name: string };
type Profile = {
  id: number; name: string; sheet_name: string | null;
  last_import_at: string | null; last_import_file: string | null; last_import_stats: string | null;
};
type Preview = {
  fileName: string; kind: string;
  sheets: { name: string; total: number }[];
  sheetIndex: number; headerRow: number; detected: boolean;
  headers: string[];
  colSamples: string[][];
  mapping: ImportMapping;
  options: ImportOptions;
  cols: number;
  hdrSig: string;
  items: ImportItem[];
  stats: { total: number; ok: number; skipped: number; reasons: [string, number][] };
};
type CommitResult = { created: number; updated: number; deactivated: number; skipped: number; reasons: [string, number][]; total: number; batchId: number };
type Batch = {
  key: string; store_id: number; list_name: string; store_name: string;
  last_at: string; imports: number; alive: number;
};

const FIELD_DEFS: { key: ImportField; label: string; hint: string }[] = [
  { key: "sku", label: "Código de artículo", hint: "Es lo que identifica al producto para actualizarlo en la próxima lista" },
  { key: "name", label: "Nombre / descripción", hint: "El nombre principal del artículo" },
  { key: "name2", label: "Detalle extra (opcional)", hint: "Ej. “Detalle Artículo”: medida, color… se pega al nombre" },
  { key: "brand", label: "Marca", hint: "Si el archivo la trae (BIASSONI, ALNAT…)" },
  { key: "supplier_code", label: "Código del proveedor (opcional)", hint: "El código con el que lo conoce el proveedor" },
  { key: "cost", label: "Precio costo / precio lista", hint: "Lo que te cobra el proveedor" },
  { key: "margin", label: "Margen % (opcional)", hint: "Si el archivo trae un % de margen por artículo" },
  { key: "price", label: "Precio final ya calculado (opcional)", hint: "Si el archivo ya trae el precio de venta, se usa tal cual" },
  { key: "iva", label: "IVA % (opcional)", hint: "21 / 10,5 / 0" },
  { key: "unit", label: "Unidad de medida (opcional)", hint: "U., Kg., Mts.…" },
];

const fmtNum = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(Math.round(n));

type PreviewRow = ImportItem & { rowId: string };

const previewColumns: TableColumn<PreviewRow>[] = [
  {
    name: "Código",
    selector: (r) => r.sku,
    cell: (r) => <span className="font-mono text-[11px] text-gray-500">{r.sku || "—"}</span>,
    width: "120px",
  },
  {
    name: "Artículo",
    selector: (r) => r.name,
    cell: (r) => <span className="block truncate font-semibold text-gray-800">{r.name.slice(0, 58)}</span>,
    grow: 2,
    minWidth: "220px",
  },
  {
    name: "Marca",
    selector: (r) => r.brand ?? "",
    cell: (r) => <span className="block truncate text-gray-500">{r.brand ?? "—"}</span>,
    minWidth: "120px",
  },
  {
    name: "Costo",
    selector: (r) => r.cost ?? 0,
    cell: (r) => <span className="whitespace-nowrap tabular-nums text-gray-500">{r.cost != null ? fmtNum(r.cost) : "—"}</span>,
    right: true,
    width: "110px",
  },
  {
    name: "Margen",
    selector: (r) => r.margin ?? 0,
    cell: (r) => <span className="whitespace-nowrap tabular-nums text-gray-500">{r.margin != null ? `${r.margin}%` : "—"}</span>,
    right: true,
    width: "100px",
  },
  {
    name: "Precio final",
    selector: (r) => r.price ?? 0,
    cell: (r) => <span className="whitespace-nowrap font-bold tabular-nums text-gray-900">{r.price != null ? `$ ${fmtNum(r.price)}` : "—"}</span>,
    right: true,
    minWidth: "130px",
  },
  {
    name: "Unidad",
    selector: (r) => r.unit,
    cell: (r) => <span className="text-gray-500">{r.unit}</span>,
    width: "90px",
  },
  {
    name: "Estado",
    selector: (r) => (r.ok ? "OK" : r.reason ?? ""),
    cell: (r) =>
      r.ok ? (
        <span className="inline-flex whitespace-nowrap font-semibold text-brand-dark">OK</span>
      ) : (
        <span className="inline-flex whitespace-nowrap text-rose-600">{r.reason}</span>
      ),
    minWidth: "120px",
  },
];

const previewRowStyles = [
  {
    when: (row: PreviewRow) => !row.ok,
    style: { backgroundColor: "rgba(255, 241, 242, 0.5)" },
  },
];

export default function ImportClient({
  stores: initialStores,
  isAdmin,
  importCount: initialImportCount,
}: {
  stores: StoreOpt[];
  isAdmin: boolean;
  importCount: number;
}) {
  const [importCount, setImportCount] = useState(initialImportCount);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [deletingBatch, setDeletingBatch] = useState("");
  const [confirmBatch, setConfirmBatch] = useState<Batch | null>(null);
  const [notice, setNotice] = useState("");
  const [stores, setStores] = useState<StoreOpt[]>(initialStores);
  const singleStore = initialStores.length === 1 ? initialStores[0] : null;
  const [storeId, setStoreId] = useState<number | "">(singleStore?.id ?? "");
  const [storeLabel, setStoreLabel] = useState(singleStore?.name ?? "");
  const [newStore, setNewStore] = useState("");
  const [creating, setCreating] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<"" | "preview" | "commit" | "save">("");
  const [err, setErr] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [usedProfile, setUsedProfile] = useState<{ id: number; name: string } | null>(null);
  const [result, setResult] = useState<(CommitResult & { storeName: string }) | null>(null);

  const [sheetIndex, setSheetIndex] = useState(0);
  const [headerRow, setHeaderRow] = useState(-1);
  const [mapping, setMapping] = useState<ImportMapping>({});
  const [options, setOptions] = useState<ImportOptions>({ defaultMargin: 35, rounding: 10, initialStock: 100, deactivateMissing: false, fixedUnit: "unidad" });
  const [showAllCols, setShowAllCols] = useState(false);
  const [profileName, setProfileName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);

  // ---- memoria local de formatos (por si la base del servidor se reinicia: en Vercel vive en /tmp y es por instancia) ----
  const localKey = (name: string) => "dadi-import-v1:" + name.trim().toLowerCase();
  type LocalProfile = { cols: number | null; hdrSig: string; sheetName: string | null; headerRow: number; mapping: ImportMapping; options: ImportOptions; title: string };
  const readLocal = (name: string): LocalProfile[] => {
    try {
      const raw = window.localStorage.getItem(localKey(name));
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? (arr as LocalProfile[]) : [];
    } catch { return []; }
  };
  const writeLocal = (name: string, prof: LocalProfile) => {
    try {
      const all = readLocal(name).filter((p) => !(p.cols === prof.cols && p.hdrSig === prof.hdrSig));
      all.unshift(prof);
      window.localStorage.setItem(localKey(name), JSON.stringify(all.slice(0, 12)));
    } catch { /* sin storage: no pasa nada */ }
  };
  const localTried = useRef("");

  const reset = useCallback(() => {
    setFile(null); setPreview(null); setResult(null); setErr(""); setUsedProfile(null);
    setMapping({}); setHeaderRow(-1); setSheetIndex(0); setProfiles([]);
    if (inputRef.current) inputRef.current.value = "";
  }, []);

  const call = useCallback(async (fd: FormData) => {
    const res = await fetch("/api/admin/import", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "Falló el servidor (" + res.status + ").");
    return data;
  }, []);

  const loadBatches = useCallback(async () => {
    try {
      const fd = new FormData();
      fd.set("action", "list-batches");
      const data = await call(fd);
      setBatches(Array.isArray(data.batches) ? data.batches : []);
    } catch { /* si falla, la sección simplemente no se muestra */ }
  }, [call]);

  useEffect(() => { void loadBatches(); }, [loadBatches]);

  const applyStore = useCallback((st: { id: number; name: string } | null | undefined) => {
    if (!st) return;
    setStores((prev) => (prev.some((x) => x.id === st.id) ? prev : [...prev, st].sort((a, b) => a.name.localeCompare(b.name))));
    setStoreId((prev) => (prev === st.id ? prev : st.id));
    setStoreLabel(st.name);
    // si el servidor cambió el id (instancia nueva), que el select lo refleje
    window.setTimeout(() => {
      if (selectRef.current && [...selectRef.current.options].some((o) => o.value === String(st.id))) selectRef.current.value = String(st.id);
    }, 0);
  }, []);

  const runPreview = useCallback(async (f: File, spec?: Record<string, unknown>) => {
    setBusy("preview"); setErr(""); setResult(null);
    try {
      const fd = new FormData();
      fd.set("action", "preview");
      fd.set("file", f);
      if (storeId) fd.set("storeId", String(storeId));
      if (storeLabel) fd.set("storeName", storeLabel);
      fd.set("spec", JSON.stringify(spec ?? { auto: true }));
      const data = await call(fd);
      const p: Preview = data.preview;
      applyStore(data.store);
      setPreview(p);
      setSheetIndex(p.sheetIndex);
      setHeaderRow(p.headerRow);
      setMapping(p.mapping ?? {});
      setOptions(p.options);
      setProfiles(data.profiles ?? []);
      setUsedProfile(data.usedProfile ?? null);
      setProfileName((prev) => prev || (data.usedProfile?.name ?? ""));
      // si el servidor no conoce el formato pero el navegador sí lo tiene guardado → aplicarlo
      if (!data.usedProfile && storeLabel && !spec) {
        const hit = readLocal(storeLabel).find((lp) => lp.cols === p.cols && lp.hdrSig === (p.hdrSig ?? ""));
        const triedKey = `${f.name}|${storeLabel}|${p.cols}|${p.hdrSig}`;
        if (hit && localTried.current !== triedKey) {
          localTried.current = triedKey;
          setBusy("");
          await runPreview(f, { sheetIndex: p.sheetIndex, sheetName: p.sheets[p.sheetIndex]?.name ?? null, headerRow: hit.headerRow, mapping: hit.mapping, options: hit.options, cols: hit.cols, hdrSig: hit.hdrSig });
          setUsedProfile({ id: -1, name: hit.title });
          return;
        }
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error inesperado.");
      setPreview(null);
    } finally {
      setBusy("");
    }
  }, [call, storeId, storeLabel, applyStore]);

  // al elegir archivo → análisis automático (busca formato guardado del proveedor)
  async function onPick(f: File | null) {
    if (!f) return;
    setFile(f); setResult(null); setUsedProfile(null); setProfiles([]); setProfileName("");
    await runPreview(f);
  }

  // al cambiar de proveedor → releer si hay archivo cargado
  useEffect(() => {
    if (file && preview) void runPreview(file, { auto: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  async function reanalyze() {
    if (!file) return;
    await runPreview(file, { sheetIndex, sheetName: preview?.sheets[sheetIndex]?.name ?? null, headerRow, mapping, options });
  }

  async function changeSheet(i: number) {
    setSheetIndex(i);
    if (!file) return;
    await runPreview(file, { sheetIndex: i, headerRow: null, mapping: null, options });
  }

  async function createStore() {
    const name = newStore.trim();
    if (name.length < 2) { setErr("Poné un nombre para el proveedor."); return; }
    setCreating(true); setErr("");
    try {
      const fd = new FormData();
      fd.set("action", "create-store"); fd.set("name", name);
      const data = await call(fd);
      setStores((s) => [...s.filter((x) => x.id !== data.store.id), data.store].sort((a, b) => a.name.localeCompare(b.name)));
      setStoreId(data.store.id); setStoreLabel(data.store.name); setNewStore("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error inesperado.");
    } finally { setCreating(false); }
  }

  const buildSpec = useCallback(() => ({
    sheetIndex, sheetName: preview?.sheets[sheetIndex]?.name ?? null, headerRow, mapping, options,
    cols: preview?.cols ?? null, hdrSig: preview?.hdrSig ?? null,
  }), [sheetIndex, preview, headerRow, mapping, options]);

  async function saveProfile() {
    if (!storeId && !storeLabel) { setErr("Elegí primero el proveedor (o crealo)."); return; }
    setBusy("save"); setErr("");
    try {
      const fd = new FormData();
      fd.set("action", "save-profile");
      if (storeId) fd.set("storeId", String(storeId));
      if (storeLabel) fd.set("storeName", storeLabel);
      fd.set("profileName", profileName.trim() || "Formato principal");
      fd.set("spec", JSON.stringify(buildSpec()));
      const data = await call(fd);
      applyStore(data.store);
      if (preview && storeLabel) {
        writeLocal(storeLabel, {
          cols: preview.cols ?? null, hdrSig: preview.hdrSig ?? "", sheetName: preview.sheets[sheetIndex]?.name ?? null,
          headerRow, mapping, options, title: profileName.trim() || "Formato principal",
        });
      }
      if (file) await runPreview(file, buildSpec());
    } catch (e) { setErr(e instanceof Error ? e.message : "Error inesperado."); }
    finally { setBusy(""); }
  }

  async function deleteProfile(id: number) {
    try {
      const fd = new FormData(); fd.set("action", "delete-profile"); fd.set("profileId", String(id));
      await call(fd);
      setProfiles((p) => p.filter((x) => x.id !== id));
      if (usedProfile?.id === id) setUsedProfile(null);
    } catch (e) { setErr(e instanceof Error ? e.message : "Error inesperado."); }
  }

  const batchLabel = (b: Batch) => (b.list_name === "__legacy__" ? "Importaciones anteriores" : b.list_name);

  async function deleteBatchNow(b: Batch) {
    const label = batchLabel(b);
    setDeletingBatch(b.key); setErr(""); setNotice("");
    try {
      const fd = new FormData();
      fd.set("action", "delete-batch");
      fd.set("storeId", String(b.store_id));
      fd.set("listName", b.list_name);
      const data = await call(fd);
      setBatches((prev) => prev.filter((x) => x.key !== b.key));
      setImportCount((c) => Math.max(0, c - (data.removed ?? 0)));
      setConfirmBatch(null);
      setNotice(
        `Lista "${label}" borrada: se quitaron ${fmtNum(data.removed ?? 0)} artículo(s)` +
        ((data.removedQuoteItems ?? 0) > 0 ? ` (y ${fmtNum(data.removedQuoteItems)} ítem(s) de presupuestos abiertos)` : "") + "."
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error inesperado.");
      setConfirmBatch(null);
    } finally {
      setDeletingBatch("");
    }
  }

  const confirmMsg = confirmBatch
    ? `Se van a borrar ${fmtNum(confirmBatch.alive)} artículo(s) que entraron con esta lista y dejan de verse en la web.\nLos pedidos, presupuestos y facturas ya hechos NO se tocan.\nEsta acción no se puede deshacer.`
    : "";

  async function commit() {
    if (!file || !preview) return;
    if (!storeId && !storeLabel) { setErr("Elegí el proveedor destino antes de importar."); return; }
    setBusy("commit"); setErr(""); setResult(null);
    try {
      const fd = new FormData();
      fd.set("action", "commit"); fd.set("file", file);
      if (storeId) fd.set("storeId", String(storeId));
      if (storeLabel) fd.set("storeName", storeLabel);
      fd.set("profileName", profileName.trim());
      fd.set("spec", JSON.stringify(buildSpec()));
      const data = await call(fd);
      applyStore(data.store);
      setResult({ ...data.result, storeName: data.storeName });
      setNotice("");
      setImportCount((c) => c + (data.result?.created ?? 0));
      void loadBatches();
      if (storeLabel) {
        writeLocal(storeLabel, {
          cols: preview.cols ?? null, hdrSig: preview.hdrSig ?? "", sheetName: preview.sheets[sheetIndex]?.name ?? null,
          headerRow, mapping, options, title: profileName.trim() || "Formato guardado",
        });
      }
    } catch (e) { setErr(e instanceof Error ? e.message : "Error inesperado."); }
    finally { setBusy(""); }
  }

  const cols = useMemo(() => {
    if (!preview) return 0;
    return Math.max(preview.headers.length, preview.colSamples.length, 1);
  }, [preview]);

  const colLabel = (i: number) => {
    const h = preview?.headers[i]?.trim();
    const sample = preview?.colSamples[i]?.join(" · ") ?? "";
    if (h && showAllCols) return `${String.fromCharCode(65 + (i % 26))}${i >= 26 ? i : ""} · ${h}`;
    if (h) return h.slice(0, 30);
    return sample ? `${sample.slice(0, 26)} (col. ${i + 1})` : `Columna ${i + 1}`;
  };

  const setMap = (field: ImportField, value: string) => {
    setMapping((m) => ({ ...m, [field]: value === "" ? null : Number(value) }));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <AdminPageHeader
        title="Importar lista de precios"
        description="Cargá la lista de un proveedor (Excel .xls/.xlsx o CSV). La primera vez enseñale qué columna es cada cosa: se guarda el formato y la próxima lista del mismo proveedor se procesa sola."
        backHref="/admin/products"
        backLabel="Volver a productos"
        actions={importCount > 0 ? <span className="rounded-full bg-brand-light px-3 py-1 text-xs font-bold text-brand-dark">{importCount} artículos ya importados</span> : undefined}
      />

      {/* PASO 1 — proveedor + archivo */}
      <section className="card space-y-4 p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-gray-500">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-navy text-[11px] font-black text-yellow">1</span>
          Proveedor y archivo
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">{singleStore ? "Tienda" : "Proveedor (tienda destino)"}</label>
            {singleStore ? (
              <div className="input flex items-center bg-gray-50 py-2.5 text-sm font-semibold text-gray-700">{singleStore.name}</div>
            ) : (
              <select ref={selectRef} value={storeId} onChange={(e) => {
                const v = e.target.value === "" ? "" : Number(e.target.value);
                setStoreId(v);
                setStoreLabel(v === "" ? "" : (stores.find((x) => x.id === v)?.name ?? ""));
              }} className="input py-2.5">
                <option value="">— Elegí un proveedor —</option>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
            {!singleStore && isAdmin && (
              <div className="mt-2 flex gap-2">
                <input value={newStore} onChange={(e) => setNewStore(e.target.value)} placeholder="…o creá uno nuevo: ej. AGROCENTRO" className="input py-2" />
                <button type="button" onClick={createStore} disabled={creating} className="btn-outline shrink-0 px-3">
                  {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Crear
                </button>
              </div>
            )}
            {storeId && profiles.length > 0 && (
              <div className="mt-2 space-y-1">
                {profiles.map((p) => (
                  <div key={p.id} className="flex items-center gap-2 rounded-lg bg-brand-soft px-2.5 py-1.5 text-xs text-gray-600">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand" />
                    <span className="min-w-0 flex-1 truncate">
                      <b>{p.name}</b>
                      {p.last_import_at ? ` · última lista: ${p.last_import_file ?? ""}`.slice(0, 60) : " · formato guardado"}
                    </span>
                    <button type="button" onClick={() => deleteProfile(p.id)} title="Borrar formato" className="text-gray-400 hover:text-rose-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="label">Archivo de la lista</label>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0] ?? null; void onPick(f); }}
              className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-300 px-3 py-3 text-center hover:border-brand"
              onClick={() => inputRef.current?.click()}
            >
              <FileSpreadsheet className="h-6 w-6 text-brand" />
              <p className="text-sm font-semibold text-gray-700">{file ? file.name : "Arrastrá el archivo acá o hacé clic para elegirlo"}</p>
              <p className="text-[11px] text-gray-400">.xls · .xlsx · .csv (hasta 15 MB)</p>
              <input ref={inputRef} type="file" accept=".xls,.xlsx,.xlsm,.csv,.txt,.tsv" className="hidden"
                onChange={(e) => void onPick(e.target.files?.[0] ?? null)} />
            </div>
            {file && (
              <div className="mt-2 flex items-center gap-2 text-xs text-gray-500">
                <button type="button" onClick={() => void runPreview(file, { auto: true })} className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">
                  <RefreshCw className="h-3.5 w-3.5" /> Analizar de nuevo
                </button>
                <span>·</span>
                <button type="button" onClick={reset} className="font-semibold text-gray-500 hover:text-rose-600">Quitar archivo</button>
              </div>
            )}
          </div>
        </div>

        {busy === "preview" && (
          <p className="flex items-center gap-2 text-sm font-semibold text-brand"><Loader2 className="h-4 w-4 animate-spin" /> Leyendo la lista…</p>
        )}
        {err && (
          <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {err}
          </p>
        )}
      </section>

      {/* PASO 2 — revisar y enseñar columnas */}
      {preview && (
        <section className="card space-y-4 p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-gray-500">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-navy text-[11px] font-black text-yellow">2</span>
            Revisá lo que entendió
          </h3>

          {usedProfile && (
            <p className="flex items-center gap-2 rounded-lg bg-brand-light p-2.5 text-sm font-semibold text-brand-dark">
              <Sparkles className="h-4 w-4 shrink-0" /> Formato reconocido: <b>{usedProfile.name}</b> — ya apliqué las columnas que me enseñaste la vez pasada.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-gray-600"><b>{preview.fileName}</b></span>
            {preview.sheets.length > 1 && (
              <label className="flex items-center gap-2 text-gray-600">
                Hoja:
                <select value={sheetIndex} onChange={(e) => void changeSheet(Number(e.target.value))} className="input w-auto py-1.5">
                  {preview.sheets.map((s, i) => <option key={i} value={i}>{s.name} ({s.total} filas)</option>)}
                </select>
              </label>
            )}
            <label className="flex items-center gap-2 text-gray-600">
              Fila de encabezados:
              <select value={headerRow} onChange={(e) => setHeaderRow(Number(e.target.value))} className="input w-auto py-1.5">
                <option value={-1}>Sin encabezado</option>
                {Array.from({ length: Math.min(15, preview.sheets[sheetIndex]?.total ?? 15) }, (_, i) => (
                  <option key={i} value={i}>Fila {i + 1}</option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => void reanalyze()} className="btn-outline px-3 py-1.5 text-xs">
              <RefreshCw className="h-3.5 w-3.5" /> Aplicar cambios
            </button>
          </div>

          {preview.stats.ok === 0 && (
            <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              No pude reconocer las columnas solo{preview.headerRow < 0 ? " (este archivo no tiene fila de encabezados)" : ""}. Elegí abajo qué columna es cada cosa y tocá “Aplicar cambios”.
            </p>
          )}
          <div className="rounded-lg bg-bone p-3 text-sm">
            <b className="text-gray-800">{fmtNum(preview.stats.ok)}</b> artículos listos para importar
            {preview.stats.skipped > 0 && (
              <> · <span className="text-amber">{fmtNum(preview.stats.skipped)} se saltean</span>{" "}
                <span className="text-xs text-gray-500">({preview.stats.reasons.map(([r, n]) => `${r}: ${n}`).join(" · ")})</span></>
            )}{" "}
            de {fmtNum(preview.stats.total)} filas.
          </div>

          {/* Columnas */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-gray-800">¿Qué columna es cada cosa?</p>
              <button type="button" onClick={() => setShowAllCols((v) => !v)} className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
                {showAllCols ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                {showAllCols ? "Menos detalle" : "Ver muestra de cada columna"}
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {FIELD_DEFS.map((f) => (
                <div key={f.key}>
                  <label className="label">{f.label}</label>
                  <select value={mapping[f.key] == null ? "" : String(mapping[f.key])} onChange={(e) => setMap(f.key, e.target.value)} className="input py-2 text-sm">
                    <option value="">— sin usar —</option>
                    {Array.from({ length: cols }, (_, i) => (
                      <option key={i} value={i}>{colLabel(i)}</option>
                    ))}
                  </select>
                  {showAllCols && <p className="mt-0.5 text-[11px] text-gray-400">{f.hint}</p>}
                </div>
              ))}
            </div>
            {(preview.mapping.discounts ?? []).length > 0 && (
              <p className="text-xs text-gray-500">
                Descuentos por cantidad detectados en: {preview.mapping.discounts!.map((i) => `col. ${i + 1}`).join(", ")} (se guardan como dato informativo del artículo).
              </p>
            )}
          </div>

          {/* Opciones */}
          <div className="grid gap-3 rounded-lg border border-gray-200 p-3 sm:grid-cols-4">
            <div>
              <label className="label text-xs">Margen por defecto %</label>
              <input type="number" min={0} step={1} value={options.defaultMargin} onChange={(e) => setOptions({ ...options, defaultMargin: Number(e.target.value) || 0 })} className="input py-1.5 text-sm" />
              <p className="mt-0.5 text-[11px] text-gray-400">Se usa si la fila no trae margen</p>
            </div>
            <div>
              <label className="label text-xs">Redondeo</label>
              <select value={options.rounding} onChange={(e) => setOptions({ ...options, rounding: Number(e.target.value) })} className="input py-1.5 text-sm">
                <option value={0}>Sin redondeo (centavos)</option>
                <option value={1}>Al peso</option>
                <option value={10}>A los $10 (hacia arriba)</option>
                <option value={50}>A los $50 (hacia arriba)</option>
                <option value={100}>A los $100 (hacia arriba)</option>
              </select>
            </div>
            <div>
              <label className="label text-xs">Stock inicial</label>
              <input type="number" min={0} step={1} value={options.initialStock} onChange={(e) => setOptions({ ...options, initialStock: Number(e.target.value) || 0 })} className="input py-1.5 text-sm" />
              <p className="mt-0.5 text-[11px] text-gray-400">Para artículos nuevos (los que ya existen no se tocan)</p>
            </div>
            <div className="flex flex-col justify-center gap-1">
              <label className="flex items-center gap-2 text-xs font-semibold text-gray-700">
                <input type="checkbox" checked={options.deactivateMissing} onChange={(e) => setOptions({ ...options, deactivateMissing: e.target.checked })} className="h-4 w-4 accent-[#15814b]" />
                Pausar los que ya no están en la lista
              </label>
              <p className="text-[11px] text-gray-400">Los desactiva (no los borra)</p>
            </div>
          </div>

          {/* Vista previa */}
          <AdminDataTable
            columns={previewColumns}
            data={preview.items.slice(0, 10).map((it, i) => ({ ...it, rowId: `${it.sku || "row"}-${i}` }))}
            keyField="rowId"
            pagination={false}
            dense
            conditionalRowStyles={previewRowStyles}
            emptyText="No hay filas para mostrar."
          />
          <p className="text-[11px] text-gray-400">Muestra de las primeras filas. Al importar se procesan las {fmtNum(preview.stats.total)} filas del archivo.</p>

          {/* Guardar formato + importar */}
          <div className="flex flex-wrap items-end gap-3 rounded-lg bg-bone p-3">
            <div className="min-w-[220px] flex-1">
              <label className="label text-xs">Nombre del formato (para reconocerlo la próxima vez)</label>
              <input value={profileName} onChange={(e) => setProfileName(e.target.value)} placeholder="Ej: Lista general AGROCENTRO" className="input py-2 text-sm" />
            </div>
            <button type="button" onClick={() => void saveProfile()} disabled={busy !== ""} className="btn-outline px-4">
              {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Guardar formato
            </button>
            <button type="button" onClick={() => void commit()} disabled={busy !== "" || !storeId || preview.stats.ok === 0} className="btn-primary px-5"
              title={!storeId ? "Elegí el proveedor arriba" : undefined}>
              {busy === "commit" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Importar {fmtNum(preview.stats.ok)} artículos
            </button>
          </div>
          {!storeId && <p className="text-xs font-semibold text-amber">↑ Falta elegir el proveedor (o crear uno nuevo) en el paso 1 para poder importar.</p>}
        </section>
      )}

      {/* PASO 3 — resultado */}
      {result && (
        <section className="card space-y-3 border-brand/40 bg-brand-soft p-5">
          <h3 className="flex items-center gap-2 text-base font-extrabold text-brand-dark">
            <CheckCircle2 className="h-5 w-5" /> Listo — lista importada en {result.storeName}
          </h3>
          <div className="grid gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg bg-white p-3 text-center">
              <p className="text-2xl font-extrabold text-brand-dark">{fmtNum(result.created)}</p>
              <p className="text-xs font-semibold text-gray-500">artículos nuevos</p>
            </div>
            <div className="rounded-lg bg-white p-3 text-center">
              <p className="text-2xl font-extrabold text-brand-dark">{fmtNum(result.updated)}</p>
              <p className="text-xs font-semibold text-gray-500">actualizados (precio y datos)</p>
            </div>
            <div className="rounded-lg bg-white p-3 text-center">
              <p className="text-2xl font-extrabold text-gray-700">{fmtNum(result.skipped + result.deactivated)}</p>
              <p className="text-xs font-semibold text-gray-500">{result.deactivated > 0 ? `${fmtNum(result.deactivated)} pausados · ` : ""}{fmtNum(result.skipped)} salteados</p>
            </div>
          </div>
          {result.reasons.length > 0 && (
            <p className="text-xs text-gray-500">Filas salteadas: {result.reasons.map(([r, n]) => `${r}: ${n}`).join(" · ")}</p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href="/admin/products" className="btn-primary"><Store className="h-4 w-4" /> Ver productos</Link>
            <Link href="/productos" className="btn-outline">Ver catálogo público</Link>
            <button type="button" onClick={reset} className="btn-outline">Importar otra lista</button>
          </div>
        </section>
      )}

      {/* v25 — LISTAS IMPORTADAS (borrar una lista y sus artículos) */}
      {(batches.length > 0 || notice) && (
        <section className="card space-y-3 p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-gray-500">
            <History className="h-4 w-4" /> Listas importadas
          </h3>
          {batches.length > 0 && (
            <p className="text-sm text-gray-500">
              Cada lista que importaste queda acá. Si borrás una lista, <b>se borran los artículos que trajo esa lista</b> y desaparecen de la web.
              Los artículos que solo actualizaste con ella, los pedidos y las facturas no se tocan.
            </p>
          )}
          {notice && (
            <p className="flex items-start gap-2 rounded-lg bg-brand-light p-2.5 text-sm font-semibold text-brand-dark">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
            </p>
          )}
          {batches.length > 0 && (
          <div className="divide-y divide-gray-100 rounded-lg border border-gray-200">
            {batches.map((b) => (
              <div key={b.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-gray-800">
                    {batchLabel(b)}
                    <span className="ml-2 rounded-full bg-bone px-2 py-0.5 text-[11px] font-semibold text-gray-500">{b.store_name}</span>
                  </p>
                  <p className="text-xs text-gray-500">
                    última vez {fmtDateTime(b.last_at)} · {fmtNum(b.alive)} artículo(s) en la web
                    {b.imports > 1 ? ` · importada ${b.imports} veces` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmBatch(b)}
                  disabled={deletingBatch !== ""}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                  title="Borrar esta lista y los artículos que trajo"
                >
                  {deletingBatch === b.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  Borrar lista
                </button>
              </div>
            ))}
          </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirmBatch !== null}
        title={confirmBatch ? `¿Borrar la lista "${batchLabel(confirmBatch)}" de ${confirmBatch.store_name}?` : ""}
        message={confirmMsg}
        confirmLabel="Borrar lista"
        cancelLabel="Cancelar"
        tone="danger"
        busy={deletingBatch !== ""}
        onConfirm={() => { if (confirmBatch) void deleteBatchNow(confirmBatch); }}
        onCancel={() => setConfirmBatch(null)}
      />
    </div>
  );
}
