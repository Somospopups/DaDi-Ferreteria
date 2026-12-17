"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, CheckCircle2, Download, FileUp, Loader2, Plus, QrCode, ScanText, Send, Sparkles, Trash2, X,
} from "lucide-react";
import {
  applyQr, computeCuadre, computeTotals, COND_IVA, emptyInvoice, fmtCents, IVA_LABEL, lineCents,
  newItem, parseArcaQr, TIPOS, validateInvoice,
  type InvoiceData, type InvoiceItem, type IvaRate,
} from "@/lib/invoice";
import { parseInvoiceText, votarOcr, type Confianza, type OcrCampos, type OcrResultado } from "@/lib/invoice-ocr";

const CATEGORIES = ["Combustible", "Comida y viáticos", "Insumos", "Herramientas", "Transporte", "Mantenimiento", "Servicios", "Repuestos", "Otro"];
const PAYMENT_METHODS = ["Efectivo", "Transferencia", "Tarjeta de débito", "Tarjeta de crédito", "Cuenta corriente", "Otro"];

type Msg = { tone: "ok" | "warn" | "err"; text: string } | null;
type Trabajo = "" | "qr" | "texto" | "todo";

const BOTON_BASE =
  "inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
const BOTON_PRIMARIO = `${BOTON_BASE} bg-yellow text-ink shadow-sm hover:bg-yellow-dark focus-visible:ring-yellow`;
const BOTON_SECUNDARIO = `${BOTON_BASE} border-2 border-ink/15 bg-white text-ink hover:border-ink/40 hover:bg-bone/60 focus-visible:ring-ink/30`;
const BOTON_CHICO =
  "inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 text-xs font-bold text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50 disabled:opacity-50";

export default function InvoiceSheet({ initialDate }: { initialDate: string }) {
  const [inv, setInv] = useState<InvoiceData>(() => emptyInvoice(initialDate));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [trabajo, setTrabajo] = useState<Trabajo>("");
  const [progreso, setProgreso] = useState(0);
  const [paso, setPaso] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [leidos, setLeidos] = useState<string[]>([]);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [confianza, setConfianza] = useState<Partial<Record<keyof OcrCampos, Confianza>>>({});
  const [ocrValores, setOcrValores] = useState<Partial<Record<keyof OcrCampos, string>>>({});
  const [categoria, setCategoria] = useState("");
  const [medioPago, setMedioPago] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const totals = useMemo(() => computeTotals(inv), [inv]);
  const cuadre = useMemo(() => computeCuadre(inv, totals), [inv, totals]);
  const issues = useMemo(() => validateInvoice(inv, totals), [inv, totals]);
  const itemsCargados = inv.items.filter((it) => it.desc.trim() || it.unit.trim()).length;
  const ocupado = trabajo !== "";

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const vacio = (valor: string) => !valor.trim();
  const faltaClase = "!border-rose-400 !bg-rose-50 ring-1 ring-rose-200 placeholder:!text-rose-300";
  const clsInput = (valor: string, requerido = true) => `input ${requerido && vacio(valor) ? faltaClase : ""}`;
  const clsLabel = (valor: string, requerido = true) =>
    `label ${requerido && vacio(valor) ? "!text-rose-600" : ""}`;
  const filaIncompleta = (item: InvoiceItem) => {
    const algo = item.desc.trim() || item.unit.trim() || item.code.trim();
    return !!algo && (!item.desc.trim() || !item.unit.trim() || !item.qty.trim());
  };
  const itemsIncompletos = inv.items.filter(filaIncompleta).length;

  const faltantes: { etiqueta: string; destino: string }[] = [];
  if (vacio(inv.proveedor)) faltantes.push({ etiqueta: "Proveedor", destino: "campo-proveedor" });
  if (vacio(inv.cuit)) faltantes.push({ etiqueta: "CUIT del proveedor", destino: "campo-cuit" });
  if (vacio(inv.pv)) faltantes.push({ etiqueta: "Punto de venta", destino: "campo-pv" });
  if (vacio(inv.numero)) faltantes.push({ etiqueta: "Número", destino: "campo-numero" });
  if (vacio(inv.fecha)) faltantes.push({ etiqueta: "Fecha", destino: "campo-fecha" });
  if (!itemsCargados) faltantes.push({ etiqueta: "Detalle de ítems", destino: "detalle-items" });
  else if (itemsIncompletos) faltantes.push({ etiqueta: `${itemsIncompletos} ítem${itemsIncompletos === 1 ? "" : "s"} sin precio unitario`, destino: "detalle-items" });
  if (vacio(categoria)) faltantes.push({ etiqueta: "Categoría", destino: "campo-categoria" });
  if (vacio(medioPago)) faltantes.push({ etiqueta: "Medio de pago", destino: "campo-medio-pago" });

  const marca = (clave: keyof OcrCampos) => {
    if (confianza[clave] !== "revisar") return null;
    const propuesto = ocrValores[clave];
    const actual = (inv as unknown as Record<string, string>)[clave] ?? "";
    // si el valor ya no es el que leyó el OCR (lo corrigió el QR o el usuario), no se marca
    if (propuesto === undefined || actual !== propuesto) return null;
    return <span className="ml-1 font-bold text-amber">· revisá</span>;
  };

  function patch(changes: Partial<InvoiceData>) {
    setInv((prev) => ({ ...prev, ...changes }));
  }
  function patchItem(id: string, changes: Partial<InvoiceItem>) {
    setInv((prev) => ({ ...prev, items: prev.items.map((it) => (it.id === id ? { ...it, ...changes } : it)) }));
  }
  function setImpreso(key: keyof InvoiceData["impreso"], value: string) {
    setInv((prev) => ({ ...prev, impreso: { ...prev.impreso, [key]: value } }));
  }

  /* ------------------------------ QR / OCR ------------------------------ */

  async function leerQr() {
    if (!file) { setMsg({ tone: "warn", text: "Primero adjuntá la foto o el PDF del comprobante." }); return; }
    if (!file.type.startsWith("image/")) {
      setMsg({ tone: "warn", text: "El QR se lee de una foto (JPG/PNG). Si subiste un PDF, cargá los datos a mano." });
      return;
    }
    setTrabajo("qr");
    setMsg(null);
    setPaso("Buscando el QR en la foto…");
    try {
      const texto = await escanearQr(file, setPaso);
      if (!texto) {
        setMsg({ tone: "warn", text: "No encontré el QR. Probá con una foto donde se vea completo el cuadradito de abajo a la derecha, o usá «Leer el texto»." });
        return;
      }
      const qr = parseArcaQr(texto);
      if (!qr) { setMsg({ tone: "warn", text: "Leí un código, pero no es el QR de ARCA." }); return; }
      setInv((prev) => applyQr(prev, qr));
      setLeidos((prev) => Array.from(new Set([...prev, "QR de ARCA"])));
      setMsg({ tone: "ok", text: "QR leído: tipo, punto de venta, número, fecha, CUIT, CAE y total impreso." });
    } catch {
      setMsg({ tone: "err", text: "No pude leer el QR con este navegador. Cargá los datos a mano o probá «Leer el texto»." });
    } finally {
      setTrabajo("");
      setPaso("");
    }
  }

  async function leerTexto() {
    if (!file) { setMsg({ tone: "warn", text: "Primero adjuntá la foto del comprobante." }); return; }
    if (!file.type.startsWith("image/")) {
      setMsg({ tone: "warn", text: "El texto se lee de fotos (JPG/PNG). Con PDF, cargá los datos a mano." });
      return;
    }
    setTrabajo("texto");
    setMsg(null);
    setProgreso(0);
    try {
      const resultado = await reconocerTexto(file, (p, texto) => { setProgreso(p); setPaso(texto); });
      aplicarOcr(resultado);
    } catch {
      setMsg({ tone: "err", text: "No pude leer el texto de la foto. Probá con más luz y la factura derecha." });
    } finally {
      setTrabajo("");
      setPaso("");
      setProgreso(0);
    }
  }

  async function autocompletar() {
    if (!file) { setMsg({ tone: "warn", text: "Primero adjuntá la foto del comprobante." }); return; }
    if (!file.type.startsWith("image/")) {
      setMsg({ tone: "warn", text: "Con PDF no se puede leer: adjuntá una foto del comprobante o cargá los datos a mano." });
      return;
    }
    setTrabajo("todo");
    setMsg(null);
    setProgreso(0);
    try {
      setPaso("Buscando el QR en la foto…");
      const textoQr = await escanearQr(file, setPaso).catch(() => null);
      const qr = textoQr ? parseArcaQr(textoQr) : null;
      if (qr) {
        setInv((prev) => applyQr(prev, qr));
        setLeidos((prev) => Array.from(new Set([...prev, "QR de ARCA"])));
      }
      const resultado = await reconocerTexto(file, (p, texto) => { setProgreso(p); setPaso(texto); });
      aplicarOcr(resultado, !!qr);
      if (!qr) {
        setMsg({ tone: resultado.items.length ? "ok" : "warn", text: "No había QR legible: completé lo que pude leer del texto. Revisá los importes contra el papel." });
      }
    } catch {
      setMsg({ tone: "err", text: "No pude leer el comprobante. Cargá los datos a mano." });
    } finally {
      setTrabajo("");
      setPaso("");
      setProgreso(0);
    }
  }

  function aplicarOcr(resultado: OcrResultado, vinoDeQr = false) {
    const habiaItems = inv.items.some((it) => it.desc.trim() || it.unit.trim());
    const reemplazarItems = (prev: InvoiceData) =>
      resultado.items.length > 0 &&
      prev.items.every((it) => !it.desc.trim() && !it.unit.trim());

    setInv((prev) => {
      const campos: Record<string, string> = {};
      for (const [k, v] of Object.entries(resultado.campos)) {
        if (v && !(prev as unknown as Record<string, string>)[k]) campos[k] = v as string;
      }
      const impreso = { ...prev.impreso };
      for (const [k, v] of Object.entries(resultado.impreso)) {
        if (v && !(impreso as unknown as Record<string, string>)[k]) (impreso as unknown as Record<string, string>)[k] = v as string;
      }
      return {
        ...prev,
        ...campos,
        impreso,
        items: reemplazarItems(prev) ? resultado.items : prev.items,
        origen: prev.origen === "qr" || vinoDeQr ? "qr" : "ocr",
      };
    });
    setLeidos((prev) => Array.from(new Set([...prev, ...resultado.leidos])));
    const resueltos = vinoDeQr ? ["número", "punto de venta", "fecha"] : [];
    setAvisos(
      resultado.avisos.filter((a) => {
        if (!resueltos.length) return true;
        if (resueltos.includes("número") && /el n[uú]mero/i.test(a)) return false;
        if (resueltos.includes("punto de venta") && /punto de venta/i.test(a)) return false;
        if (resueltos.includes("fecha") && /como fecha/i.test(a)) return false;
        return true;
      }),
    );
    setConfianza(resultado.confianza ?? {});
    setOcrValores(resultado.campos as Partial<Record<keyof OcrCampos, string>>);
    if (!vinoDeQr) {
      setMsg({
        tone: resultado.items.length ? "ok" : "warn",
        text: resultado.items.length
          ? habiaItems
            ? `Leí ${resultado.items.length} renglones, pero ya tenías el detalle cargado: no lo reemplacé. Si querés usar lo leído, vaciá las líneas y volvé a leer.`
            : `Leí ${resultado.items.length} ítem${resultado.items.length === 1 ? "" : "s"} y el total impreso. Revisá lo que marqué abajo.`
          : "Leí la cabecera pero no los renglones del detalle: cargalos a mano.",
      });
    } else {
      setMsg({ tone: "ok", text: "Listo: el QR completó la cabecera y el texto trajo el detalle. Revisá los importes." });
    }
  }

  /* --------------------------- adjunto: descargar / enviar --------------------------- */

  function descargar() {
    if (!file || !preview) return;
    const a = document.createElement("a");
    a.href = preview;
    a.download = file.name || "comprobante";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function enviar() {
    if (!file) return;
    const resumen = [
      `${inv.proveedor || "Comprobante"} — ${inv.tipo} ${inv.pv}-${inv.numero}`,
      `Fecha: ${inv.fecha || "-"}`,
      `Total: $ ${fmtCents(totals.total)}`,
      inv.cae ? `CAE: ${inv.cae}` : "",
    ].filter(Boolean).join("\n");
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    try {
      if (file.type !== "application/pdf" && nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Comprobante de gasto", text: resumen });
        return;
      }
    } catch { /* el usuario canceló: seguimos con el plan B */ }
    const asunto = encodeURIComponent(`Comprobante ${inv.tipo} ${inv.pv}-${inv.numero}`);
    const cuerpo = encodeURIComponent(`${resumen}\n\nAdjuntá el archivo "${file.name}" que se descargó.`);
    window.open(`https://wa.me/?text=${cuerpo}`, "_blank", "noopener");
    window.location.href = `mailto:?subject=${asunto}&body=${cuerpo}`;
  }

  const totalDraft = fmtCents(totals.total);
  const chip = !itemsCargados
    ? { tone: "espera" as const, texto: "Falta el detalle" }
    : !cuadre.hayImpreso
      ? { tone: "espera" as const, texto: "Falta el total impreso" }
      : cuadre.cuadra
        ? { tone: "ok" as const, texto: "Cuadra al centavo" }
        : { tone: "err" as const, texto: `Diferencia ${fmtCents(cuadre.diferencia)}` };

  return (
    <div className="space-y-4">
      {/* ------------------------------ adjunto ------------------------------ */}
      <section className="card p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
          <label
            className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-gray-300 bg-white p-3 transition-colors hover:border-ink hover:bg-bone/40"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-yellow text-ink">
              <FileUp className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-sm text-gray-900">{file ? file.name : "Adjuntar la factura (foto o PDF)"}</b>
              <span className="block text-xs text-gray-500">
                {file ? "Cambiar el archivo" : "Tocá acá para elegir la foto · JPG, PNG o PDF · hasta 600 KB"}
              </span>
            </span>
            <input
              ref={fileRef}
              form="expense-report-form"
              name="receipt"
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                setMsg(null);
                setLeidos([]);
                setAvisos([]);
              }}
            />
          </label>
        </div>

        {/* --- botones grandes de lectura --- */}
        <div className="mt-4 rounded-xl border border-gray-200 bg-bone/40 p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-auto text-xs font-bold uppercase tracking-wider text-gray-500">Completar solo</p>
            <span className="text-[11px] text-gray-500">{file ? "Adjunto listo" : "Adjuntá la factura para activar"}</span>
          </div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={autocompletar}
              disabled={!file || ocupado}
              className={`${BOTON_PRIMARIO} flex-1`}
              aria-busy={trabajo === "todo"}
            >
              {trabajo === "todo" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
              {trabajo === "todo" ? "Leyendo el comprobante…" : "Autocompletar todo"}
            </button>
            <button
              type="button"
              onClick={leerQr}
              disabled={!file || ocupado}
              className={`${BOTON_SECUNDARIO} sm:w-auto`}
              aria-busy={trabajo === "qr"}
            >
              {trabajo === "qr" ? <Loader2 className="h-5 w-5 animate-spin" /> : <QrCode className="h-5 w-5" />}
              Leer el QR
            </button>
            <button
              type="button"
              onClick={leerTexto}
              disabled={!file || ocupado}
              className={`${BOTON_SECUNDARIO} sm:w-auto`}
              aria-busy={trabajo === "texto"}
            >
              {trabajo === "texto" ? <Loader2 className="h-5 w-5 animate-spin" /> : <ScanText className="h-5 w-5" />}
              Leer el texto
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-gray-500">
            «Autocompletar todo» busca primero el QR de AFIP (abajo a la derecha de la factura) y después lee el texto para armar el detalle de ítems.
            La primera vez tarda unos segundos porque el navegador baja el lector de texto.
          </p>
          {ocupado && trabajo !== "qr" && (
            <div className="mt-3">
              <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
                <div
                  className="h-full rounded-full bg-ink transition-all"
                  style={{ width: `${Math.max(6, Math.round(progreso * 100))}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] font-semibold text-gray-600">
                {paso || "Leyendo…"} {progreso > 0 ? `· ${Math.round(progreso * 100)}%` : ""}
              </p>
            </div>
          )}
        </div>

        {preview && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Comprobante adjunto" className="h-24 w-24 rounded-lg border border-gray-200 bg-white object-contain" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-gray-800">{file?.name}</p>
              <p className="text-xs text-gray-500">{file ? `${Math.round(file.size / 1024)} KB` : ""}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={descargar} className={BOTON_CHICO}><Download className="h-4 w-4" /> Descargar</button>
              <button type="button" onClick={enviar} className={BOTON_CHICO}><Send className="h-4 w-4" /> Enviar</button>
              <button
                type="button"
                onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; setLeidos([]); setAvisos([]); }}
                className={`${BOTON_CHICO} !px-2.5`}
                aria-label="Quitar adjunto"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {msg && (
          <p
            className={`mt-3 rounded-lg p-3 text-sm font-semibold ${
              msg.tone === "ok" ? "bg-brand-light text-brand-dark" : msg.tone === "warn" ? "bg-yellow/30 text-ink" : "bg-rose-50 text-rose-700"
            }`}
          >
            {msg.text}
          </p>
        )}

        {leidos.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-bold uppercase tracking-wider text-gray-500">Se completó:</span>
            {leidos.map((l) => (
              <span key={l} className="rounded-full bg-brand-light px-2 py-0.5 font-semibold text-brand-dark">{l}</span>
            ))}
          </div>
        )}

        {avisos.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-lg bg-yellow/20 p-3 text-[11px] leading-relaxed text-ink">
            {avisos.map((a, i) => (
              <li key={i} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span>{a}</span></li>
            ))}
          </ul>
        )}
      </section>

      {/* --------------------------- qué falta cargar --------------------------- */}
      {faltantes.length > 0 ? (
        <div className="rounded-xl border-2 border-rose-200 bg-rose-50 p-3">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-rose-700">
            <AlertTriangle className="h-4 w-4" />
            Faltan {faltantes.length} dato{faltantes.length === 1 ? "" : "s"} para enviar:
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {faltantes.map((f) => (
              <button
                key={f.destino}
                type="button"
                onClick={() => {
                  const campo = document.getElementById(f.destino);
                  campo?.scrollIntoView({ behavior: "smooth", block: "center" });
                  if (campo instanceof HTMLElement) campo.focus({ preventScroll: true });
                }}
                className="cursor-pointer rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                {f.etiqueta}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-brand/30 bg-brand-light p-3 text-sm font-bold text-brand-dark">
          <CheckCircle2 className="h-4 w-4" /> Todo completo: podés enviar la rendición.
        </div>
      )}

      {/* ----------------------------- cabecera ----------------------------- */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
          <div>
            <h3 className="font-bold text-gray-900">Datos del comprobante</h3>
            <p className="mt-1 text-xs text-gray-500">Los importes se calculan en centavos: no se redondea nada.</p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              chip.tone === "ok" ? "bg-brand-light text-brand-dark"
                : chip.tone === "err" ? "bg-rose-50 text-rose-700"
                  : "bg-gray-100 text-gray-600"
            }`}
          >
            {chip.tone === "ok" ? <CheckCircle2 className="h-3.5 w-3.5" /> : chip.tone === "err" ? <AlertTriangle className="h-3.5 w-3.5" /> : null}
            {chip.texto}
          </span>
        </div>

        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block sm:col-span-2">
            <span className={clsLabel(inv.proveedor)}>Proveedor / razón social *{marca("proveedor")}</span>
            <input
              value={inv.proveedor}
              onChange={(e) => patch({ proveedor: e.target.value })}
              maxLength={120}
              className={clsInput(inv.proveedor)}
              id="campo-proveedor"
              placeholder="LUPI RENAULT"
              data-falta={vacio(inv.proveedor) ? "si" : "no"}
              aria-invalid={vacio(inv.proveedor)}
            />
          </label>
          <label className="block">
            <span className={clsLabel(inv.cuit)}>CUIT del proveedor *{marca("cuit")}</span>
            <input
              value={inv.cuit}
              onChange={(e) => patch({ cuit: e.target.value })}
              inputMode="numeric"
              maxLength={15}
              className={clsInput(inv.cuit)}
              id="campo-cuit"
              placeholder="20-28653546-2"
              data-falta={vacio(inv.cuit) ? "si" : "no"}
              aria-invalid={vacio(inv.cuit)}
            />
          </label>
          <label className="block"><span className="label">Condición frente al IVA</span>
            <select value={inv.condIva} onChange={(e) => patch({ condIva: e.target.value })} className="input">
              <option value="">Sin especificar</option>
              {COND_IVA.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>

          <label className="block"><span className="label">Tipo de comprobante *</span>
            <select
              value={inv.tipoCod}
              onChange={(e) => { const t = TIPOS.find((x) => x.cod === e.target.value); patch({ tipoCod: e.target.value, tipo: t?.label ?? "" }); }}
              className="input"
            >
              {TIPOS.map((t) => <option key={t.cod || "otro"} value={t.cod}>{t.label}{t.cod ? ` (${t.cod})` : ""}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={clsLabel(inv.pv)}>Punto de venta *{marca("pv")}</span>
            <input
              value={inv.pv}
              onChange={(e) => patch({ pv: e.target.value })}
              inputMode="numeric"
              maxLength={5}
              className={clsInput(inv.pv)}
              id="campo-pv"
              placeholder="0006"
              data-falta={vacio(inv.pv) ? "si" : "no"}
              aria-invalid={vacio(inv.pv)}
            />
          </label>
          <label className="block">
            <span className={clsLabel(inv.numero)}>Número *{marca("numero")}</span>
            <input
              value={inv.numero}
              onChange={(e) => patch({ numero: e.target.value })}
              inputMode="numeric"
              maxLength={8}
              className={clsInput(inv.numero)}
              id="campo-numero"
              placeholder="00005438"
              data-falta={vacio(inv.numero) ? "si" : "no"}
              aria-invalid={vacio(inv.numero)}
            />
          </label>
          <label className="block">
            <span className={clsLabel(inv.fecha)}>Fecha *{marca("fecha")}</span>
            <input
              id="campo-fecha"
              type="date"
              value={inv.fecha}
              onChange={(e) => patch({ fecha: e.target.value })}
              className={clsInput(inv.fecha)}
              data-falta={vacio(inv.fecha) ? "si" : "no"}
              aria-invalid={vacio(inv.fecha)}
            />
          </label>

          <label className="block sm:col-span-2">
            <span className={clsLabel(inv.cae, false)}>CAE / CAI (14 dígitos){marca("cae")}</span>
            <input value={inv.cae} onChange={(e) => patch({ cae: e.target.value })} inputMode="numeric" maxLength={14} className="input" placeholder="86451228643231" />
          </label>
          <label className="block"><span className="label">Vencimiento del CAE</span>
            <input type="date" value={inv.caeVto} onChange={(e) => patch({ caeVto: e.target.value })} className="input" />
          </label>
          <label className="block">
            <span className={clsLabel(inv.receptorDoc, false)}>CUIT/DNI del receptor{marca("receptorDoc")}</span>
            <input value={inv.receptorDoc} onChange={(e) => patch({ receptorDoc: e.target.value })} inputMode="numeric" maxLength={15} className="input" placeholder="30-71234567-8" />
          </label>
        </div>
      </section>

      {/* ------------------------------ ítems ------------------------------ */}
      <section id="detalle-items" className="card overflow-hidden" data-falta={itemsCargados ? "no" : "si"}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
          <div>
            <h3 className="font-bold text-gray-900">Detalle del comprobante</h3>
            <p className="mt-1 text-xs text-gray-500">Cantidad × precio unitario − descuento. El importe se calcula solo.</p>
          </div>
          <button type="button" onClick={() => setInv((prev) => ({ ...prev, items: [...prev.items, newItem()] }))} className={BOTON_CHICO}>
            <Plus className="h-4 w-4" /> Agregar ítem
          </button>
        </div>

        <div className="divide-y divide-gray-100">
          <div className="hidden grid-cols-[1fr_2.4fr_5rem_8rem_5rem_8rem_7rem_2.2rem] gap-2 bg-gray-50 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-gray-500 lg:grid">
            <span>Código</span><span>Descripción</span><span>Cant.</span><span>P. unitario</span><span>Desc. %</span><span>IVA</span><span className="text-right">Importe</span><span />
          </div>
          {inv.items.map((item, idx) => (
            <div key={item.id} className="grid gap-2 px-4 py-3 lg:grid-cols-[1fr_2.4fr_5rem_8rem_5rem_8rem_7rem_2.2rem] lg:items-center">
              <input value={item.code} onChange={(e) => patchItem(item.id, { code: e.target.value })} className="input !h-9 !text-xs" placeholder={`Código ${idx + 1}`} aria-label="Código" />
              <input
                value={item.desc}
                onChange={(e) => patchItem(item.id, { desc: e.target.value })}
                className={`input !h-9 !text-xs ${filaIncompleta(item) && !item.desc.trim() ? faltaClase : ""}`}
                placeholder="Descripción del artículo o servicio"
                aria-label="Descripción"
                aria-invalid={filaIncompleta(item) && !item.desc.trim()}
              />
              <input
                value={item.qty}
                onChange={(e) => patchItem(item.id, { qty: e.target.value })}
                inputMode="decimal"
                className={`input !h-9 !text-xs ${filaIncompleta(item) && !item.qty.trim() ? faltaClase : ""}`}
                placeholder="1,00"
                aria-label="Cantidad"
              />
              <input
                value={item.unit}
                onChange={(e) => patchItem(item.id, { unit: e.target.value })}
                inputMode="decimal"
                className={`input !h-9 !text-xs ${filaIncompleta(item) && !item.unit.trim() ? faltaClase : ""}`}
                placeholder="0,00"
                aria-label="Precio unitario"
                aria-invalid={filaIncompleta(item) && !item.unit.trim()}
              />
              <input value={item.disc} onChange={(e) => patchItem(item.id, { disc: e.target.value })} inputMode="decimal" className="input !h-9 !text-xs" placeholder="0" aria-label="Descuento" />
              <select value={item.iva} onChange={(e) => patchItem(item.id, { iva: e.target.value as IvaRate })} className="input !h-9 !text-xs" aria-label="Alícuota de IVA">
                {(Object.keys(IVA_LABEL) as IvaRate[]).map((r) => <option key={r} value={r}>{IVA_LABEL[r]}</option>)}
              </select>
              <span className="text-right text-sm font-bold tabular-nums text-gray-900">
                {fmtCents(totals.lineas[item.id] ?? lineCents(item))}
              </span>
              <button
                type="button"
                onClick={() => setInv((prev) => ({ ...prev, items: prev.items.length > 1 ? prev.items.filter((x) => x.id !== item.id) : prev.items }))}
                className="justify-self-end cursor-pointer rounded-lg p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label={`Quitar ítem ${idx + 1}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        {/* ------------------------------ totales ------------------------------ */}
        <div className="grid gap-4 border-t border-gray-100 bg-gray-50/60 p-5 lg:grid-cols-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">Importes impresos en el comprobante</h4>
            <p className="mt-1 text-[11px] text-gray-500">Cargalos tal cual figuran, con sus centavos. Sirven para controlar que la planilla cierre.</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <label className="block"><span className="label !text-[10px]">Neto 21%</span><input value={inv.impreso.neto21} onChange={(e) => setImpreso("neto21", e.target.value)} inputMode="decimal" className="input !h-9 !text-xs" placeholder="0,00" /></label>
              <label className="block"><span className="label !text-[10px]">IVA 21%</span><input value={inv.impreso.iva21} onChange={(e) => setImpreso("iva21", e.target.value)} inputMode="decimal" className="input !h-9 !text-xs" placeholder="0,00" /></label>
              <label className="block"><span className="label !text-[10px]">IVA 10,5%</span><input value={inv.impreso.iva105} onChange={(e) => setImpreso("iva105", e.target.value)} inputMode="decimal" className="input !h-9 !text-xs" placeholder="0,00" /></label>
              <label className="block"><span className="label !text-[10px]">Percep. IVA</span><input value={inv.impreso.percIva} onChange={(e) => setImpreso("percIva", e.target.value)} inputMode="decimal" className="input !h-9 !text-xs" placeholder="0,00" /></label>
              <label className="block"><span className="label !text-[10px]">Percep. IIBB</span><input value={inv.impreso.percIibb} onChange={(e) => setImpreso("percIibb", e.target.value)} inputMode="decimal" className="input !h-9 !text-xs" placeholder="0,00" /></label>
              <label className="block"><span className="label !text-[10px]">Total impreso</span><input value={inv.impreso.total} onChange={(e) => setImpreso("total", e.target.value)} inputMode="decimal" className="input !h-9 !text-xs font-bold" placeholder="0,00" /></label>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">Lo que suma la planilla</h4>
            <dl className="mt-2 space-y-1 text-sm">
              {totals.porAlicuota.map((a) => (
                <div key={a.rate} className="flex justify-between gap-3 tabular-nums">
                  <dt className="text-gray-600">Neto {IVA_LABEL[a.rate]}</dt><dd className="font-semibold text-gray-800">{fmtCents(a.neto)}</dd>
                </div>
              ))}
              {totals.porAlicuota.map((a) => (
                <div key={`iva-${a.rate}`} className="flex justify-between gap-3 tabular-nums">
                  <dt className="text-gray-600">IVA {IVA_LABEL[a.rate]}</dt><dd className="font-semibold text-gray-800">{fmtCents(a.iva)}</dd>
                </div>
              ))}
              {(totals.percIva > 0 || totals.percIibb > 0) && (
                <div className="flex justify-between gap-3 tabular-nums">
                  <dt className="text-gray-600">Percepciones</dt><dd className="font-semibold text-gray-800">{fmtCents(totals.percIva + totals.percIibb)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3 border-t border-gray-200 pt-2 tabular-nums">
                <dt className="font-bold text-gray-900">Total</dt><dd className="text-base font-black text-gray-900">$ {totalDraft}</dd>
              </div>
            </dl>

            <div className="mt-3 space-y-1.5 border-t border-gray-100 pt-3 text-[11px]">
              {!itemsCargados ? (
                <p className="text-gray-500">Cargá el detalle para controlar el cuadre.</p>
              ) : !cuadre.hayImpreso ? (
                <p className="text-gray-500">Falta el total impreso en el comprobante para comparar.</p>
              ) : (
                <p className={`font-semibold ${cuadre.cuadra ? "text-brand-dark" : "text-rose-700"}`}>
                  {cuadre.cuadra
                    ? "Cuadra exacto con el total impreso."
                    : `Diferencia de ${fmtCents(cuadre.diferencia)} contra el total impreso (${fmtCents(cuadre.totalImpreso)}).`}
                </p>
              )}
              {issues.map((i, k) => (
                <p key={k} className={i.level === "error" ? "text-rose-700" : "text-amber"}>{i.level === "error" ? "●" : "○"} {i.text}</p>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------- datos de la rendición --------------------------- */}
      <section className="card p-5">
        <h3 className="font-bold text-gray-900">Rendición</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className={clsLabel(categoria)}>Categoría *</span>
            <select
              id="campo-categoria"
              name="category"
              required
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className={clsInput(categoria)}
              data-falta={vacio(categoria) ? "si" : "no"}
            >
              <option value="" disabled>Seleccionar…</option>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={clsLabel(medioPago)}>Medio de pago *</span>
            <select
              id="campo-medio-pago"
              name="payment_method"
              required
              value={medioPago}
              onChange={(e) => setMedioPago(e.target.value)}
              className={clsInput(medioPago)}
              data-falta={vacio(medioPago) ? "si" : "no"}
            >
              <option value="" disabled>Seleccionar…</option>
              {PAYMENT_METHODS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="block"><span className="label">Sucursal / área</span>
            <input name="area" maxLength={100} className="input" placeholder="Depósito, ventas, Mattaldi…" />
          </label>
          <label className="block"><span className="label">Fecha del gasto *</span>
            <input name="expense_date" type="date" required value={inv.fecha} onChange={(e) => patch({ fecha: e.target.value })} className="input" />
          </label>
          <label className="block sm:col-span-2 lg:col-span-4"><span className="label">Detalle</span>
            <textarea name="notes" rows={2} maxLength={1400} className="input resize-y" placeholder="Detalle de la factura: ítems, cantidades, quién hizo el gasto, a nombre de quién está…" />
          </label>
        </div>
        <p className="mt-3 rounded-lg bg-yellow/20 p-3 text-[11px] leading-relaxed text-ink">
          Ojo: para que ARCA tome el IVA como crédito fiscal, el comprobante tiene que estar emitido a nombre del CUIT de la empresa.
          Si la factura está a nombre de una persona, se puede rendir igual, pero no genera crédito fiscal.
        </p>
      </section>

      {/* ------------------- datos que viajan al servidor ------------------- */}
      <input type="hidden" name="invoice_json" value={JSON.stringify(inv)} readOnly />
      <input type="hidden" name="amount" value={(totals.total / 100).toFixed(2)} readOnly />
      <input type="hidden" name="concept" value={buildConcept(inv)} readOnly />
      <input type="hidden" name="vendor_name" value={inv.proveedor} readOnly />
      <input type="hidden" name="vendor_cuit" value={inv.cuit} readOnly />
      <input type="hidden" name="fiscal_type" value={inv.tipo} readOnly />
      <input type="hidden" name="fiscal_number" value={[inv.pv, inv.numero].filter(Boolean).join("-")} readOnly />
    </div>
  );
}

/* --------------------------------- QR --------------------------------- */

async function escanearQr(file: File, onPaso: (t: string) => void): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  const W = bitmap.width;
  const H = bitmap.height;

  // 1) lector nativo del navegador (Chrome/Android): es el más preciso
  const conDetector = window as unknown as {
    BarcodeDetector?: new (o: { formats: string[] }) => { detect: (b: ImageBitmap) => Promise<{ rawValue?: string }[]> };
  };
  if (conDetector.BarcodeDetector) {
    try {
      const detector = new conDetector.BarcodeDetector({ formats: ["qr_code"] });
      onPaso("Buscando el QR con el lector del teléfono…");
      const codigos = await detector.detect(bitmap);
      const valor = codigos.find((c) => c.rawValue)?.rawValue;
      if (valor) return valor;
    } catch { /* el navegador no lo soporta: seguimos con jsQR */ }
  }

  const { default: jsQR } = await import("jsqr");

  type Intento = { x: number; y: number; w: number; h: number; escala: number; que: string };
  const intentos: Intento[] = [];
  const agregar = (x: number, y: number, w: number, h: number, escala: number, que: string) => {
    const cw = Math.round(w * escala);
    const ch = Math.round(h * escala);
    if (cw < 60 || ch < 60 || cw * ch > 6_500_000) return;
    intentos.push({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), escala, que });
  };

  agregar(0, 0, W, H, Math.min(1, 1800 / W), "la foto completa");
  // la franja de abajo (ahí está el QR de AFIP), en tres pedazos y ampliada
  const franjaY = H * 0.62;
  const franjaH = H - franjaY;
  for (const [fx, fw] of [[0, 0.5], [0.5, 0.5], [0.25, 0.75]]) {
    agregar(W * fx, franjaY, W * fw, franjaH, 2.2, "la parte de abajo");
  }
  // cuadrantes y foto entera al doble
  for (const [fx, fy] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]]) {
    agregar(W * fx, H * fy, W * 0.5, H * 0.5, 2, "un sector de la foto");
  }
  agregar(0, franjaY, W, franjaH, 3.2, "el pie del comprobante");

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  for (const it of intentos) {
    onPaso(`Buscando el QR en ${it.que}…`);
    canvas.width = Math.round(it.w * it.escala);
    canvas.height = Math.round(it.h * it.escala);
    ctx.drawImage(bitmap, it.x, it.y, it.w, it.h, 0, 0, canvas.width, canvas.height);
    const datos = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const lectura = jsQR(datos.data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" });
    if (lectura?.data) return lectura.data;
  }
  return null;
}

/* --------------------------------- OCR --------------------------------- */

type TesseractLike = {
  createWorker: (
    lang: string,
    oem?: number,
    opciones?: { logger?: (m: { status: string; progress: number }) => void },
  ) => Promise<{
    setParameters: (p: Record<string, string>) => Promise<unknown>;
    recognize: (img: File | Blob) => Promise<{ data: { text: string } }>;
    terminate: () => Promise<unknown>;
  }>;
};

async function cargarTesseract(): Promise<TesseractLike> {
  const w = window as unknown as { Tesseract?: TesseractLike };
  if (w.Tesseract) return w.Tesseract;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("No se pudo cargar el lector de texto."));
    document.head.appendChild(script);
  });
  if (!w.Tesseract) throw new Error("No se pudo cargar el lector de texto.");
  return w.Tesseract;
}

/** Prepara la foto: si es chica se agranda, se pasa a gris y se estira el contraste. */
async function prepararImagen(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const escala = Math.min(2.2, Math.max(1, 1800 / bitmap.width));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  let min = 255;
  let max = 0;
  const histograma = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const gris = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
    d[i] = d[i + 1] = d[i + 2] = gris;
    histograma[gris]++;
    if (gris < min) min = gris;
    if (gris > max) max = gris;
  }
  // se recorta el 2% más oscuro y el 2% más claro para que el texto resalte
  const total = (d.length / 4) | 0;
  let acumulado = 0;
  let bajo = min;
  let alto = max;
  for (let v = 0; v < 256; v++) {
    acumulado += histograma[v];
    if (acumulado > total * 0.02) { bajo = v; break; }
  }
  acumulado = 0;
  for (let v = 255; v >= 0; v--) {
    acumulado += histograma[v];
    if (acumulado > total * 0.02) { alto = v; break; }
  }
  const rango = Math.max(1, alto - bajo);
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((d[i] - bajo) / rango) * 255));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
  return blob ?? file;
}

/** Lee el comprobante con varias pasadas y se queda con lo que más se repite. */
async function reconocerTexto(
  file: File,
  onProgreso: (p: number, texto: string) => void,
): Promise<OcrResultado> {
  const Tesseract = await cargarTesseract();
  onProgreso(0.02, "Cargando el lector de texto…");

  let tramo = { desde: 0, hasta: 0.95 };
  const worker = await Tesseract.createWorker("spa", 1, {
    logger: (m) => {
      if (m.status !== "recognizing text") return;
      const avance = tramo.desde + (tramo.hasta - tramo.desde) * Math.min(1, Math.max(0, m.progress));
      onProgreso(avance, "Leyendo el texto de la foto…");
    },
  });

  try {
    const preparada = await prepararImagen(file);
    const leer = async (imagen: File | Blob, psm: string) => {
      await worker.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: "1" });
      const { data } = await worker.recognize(imagen);
      return data.text;
    };

    // pasada 1: foto preparada, modo tabla (el mejor para los renglones)
    tramo = { desde: 0.05, hasta: 0.4 };
    onProgreso(0.05, "Leyendo el detalle (pasada 1 de 3)…");
    const pasadas: { resultado: OcrResultado; peso: number }[] = [
      { resultado: parseInvoiceText(await leer(preparada, "4")), peso: 2 },
    ];

    // pasada 2: foto original (suele leer mejor el nombre y el número)
    tramo = { desde: 0.4, hasta: 0.7 };
    onProgreso(0.4, "Revisando con la foto original (pasada 2 de 3)…");
    pasadas.push({ resultado: parseInvoiceText(await leer(file, "4")), peso: 2 });

    // pasada 3: sólo si todavía falta algún dato importante
    const parcial = votarOcr(pasadas);
    const faltan = !parcial.campos.proveedor || !parcial.campos.cuit || !parcial.campos.fecha
      || !parcial.campos.pv || !parcial.campos.numero || parcial.items.length < 2;
    if (faltan) {
      tramo = { desde: 0.7, hasta: 0.95 };
      onProgreso(0.7, "Última pasada para los datos que faltan (3 de 3)…");
      pasadas.push({ resultado: parseInvoiceText(await leer(file, "6")), peso: 1 });
    }

    return votarOcr(pasadas);
  } finally {
    await worker.terminate().catch(() => undefined);
  }
}

function buildConcept(inv: InvoiceData): string {
  const num = [inv.pv, inv.numero].filter(Boolean).join("-");
  const base = inv.proveedor.trim() || "Comprobante";
  return `${base} — ${inv.tipo}${num ? ` ${num}` : ""}`.slice(0, 180);
}
