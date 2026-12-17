"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, CheckCircle2, Download, FileUp, Loader2, Plus, QrCode, ScanText, Send, Trash2, X,
} from "lucide-react";
import {
  applyQr, computeCuadre, computeTotals, COND_IVA, emptyInvoice, fmtCents, IVA_LABEL, lineCents,
  newItem, parseArcaQr, TIPOS, toCents, validateInvoice,
  type InvoiceData, type InvoiceItem, type IvaRate,
} from "@/lib/invoice";

const CATEGORIES = ["Combustible", "Comida y viáticos", "Insumos", "Herramientas", "Transporte", "Mantenimiento", "Servicios", "Repuestos", "Otro"];
const PAYMENT_METHODS = ["Efectivo", "Transferencia", "Tarjeta de débito", "Tarjeta de crédito", "Cuenta corriente", "Otro"];

type Msg = { tone: "ok" | "warn" | "err"; text: string } | null;

export default function InvoiceSheet({ initialDate }: { initialDate: string }) {
  const [inv, setInv] = useState<InvoiceData>(() => emptyInvoice(initialDate));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "qr" | "ocr">("");
  const [msg, setMsg] = useState<Msg>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const totals = useMemo(() => computeTotals(inv), [inv]);
  const cuadre = useMemo(() => computeCuadre(inv, totals), [inv, totals]);
  const issues = useMemo(() => validateInvoice(inv, totals), [inv, totals]);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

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
    if (!file.type.startsWith("image/")) { setMsg({ tone: "warn", text: "El QR solo se puede leer desde una foto (JPG/PNG)." }); return; }
    setBusy("qr");
    setMsg(null);
    try {
      const { default: jsQR } = await import("jsqr");
      const bitmap = await createImageBitmap(file);
      const intentos: { sx: number; sy: number; sw: number; sh: number; size: number }[] = [];
      intentos.push({ sx: 0, sy: 0, sw: bitmap.width, sh: bitmap.height, size: Math.min(1400, bitmap.width) });
      // el QR suele estar abajo: probamos cuadrantes ampliados
      const cw = Math.round(bitmap.width * 0.45), ch = Math.round(bitmap.height * 0.35);
      for (const [fx, fy] of [[0, 0.55], [0.55, 0.55], [0, 0], [0.55, 0], [0.28, 0.4]]) {
        intentos.push({ sx: Math.round(bitmap.width * fx), sy: Math.round(bitmap.height * fy), sw: cw, sh: ch, size: 900 });
      }
      let texto: string | null = null;
      for (const it of intentos) {
        const canvas = document.createElement("canvas");
        const escala = it.size / Math.max(1, it.sw);
        canvas.width = Math.round(it.sw * escala);
        canvas.height = Math.round(it.sh * escala);
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        ctx.drawImage(bitmap, it.sx, it.sy, it.sw, it.sh, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const res = jsQR(img.data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" });
        if (res?.data) { texto = res.data; break; }
      }
      if (!texto) {
        setMsg({ tone: "warn", text: "No pude leer el QR en esta foto. Probá con una foto más cerca del código, o cargá los datos a mano." });
        return;
      }
      const qr = parseArcaQr(texto);
      if (!qr) { setMsg({ tone: "warn", text: "Leí un código, pero no es un QR de ARCA." }); return; }
      setInv((prev) => applyQr(prev, qr));
      setMsg({ tone: "ok", text: "QR leído: tipo, punto de venta, número, fecha, CUIT, CAE, total y documento del receptor." });
    } catch {
      setMsg({ tone: "err", text: "No se pudo leer el QR. Cargá los datos a mano." });
    } finally {
      setBusy("");
    }
  }

  async function leerOcr() {
    if (!file) { setMsg({ tone: "warn", text: "Primero adjuntá la foto del comprobante." }); return; }
    if (!file.type.startsWith("image/")) { setMsg({ tone: "warn", text: "El OCR funciona con fotos (JPG/PNG)." }); return; }
    setBusy("ocr");
    setMsg(null);
    try {
      const Tesseract = await loadTesseract();
      const worker = await Tesseract.createWorker("spa");
      const { data } = await worker.recognize(file);
      await worker.terminate();
      const texto = data.text ?? "";
      const cambios: Partial<InvoiceData> = {};
      const impreso = { ...inv.impreso };

      const total = pickMoney(texto, /total[^0-9]{0,12}([\d.,]{4,})/i);
      if (total) impreso.total = total;
      const subtotal = pickMoney(texto, /sub\s*total[^0-9]{0,12}([\d.,]{4,})/i);
      if (subtotal) impreso.neto21 = subtotal;
      const iva21 = pickMoney(texto, /iva\s*21[^0-9]{0,12}([\d.,]{4,})/i);
      if (iva21) impreso.iva21 = iva21;
      const iva105 = pickMoney(texto, /iva\s*10[.,]5[^0-9]{0,12}([\d.,]{4,})/i);
      if (iva105) impreso.iva105 = iva105;
      const cae = texto.match(/\b(\d{14})\b/);
      if (cae && !inv.cae) cambios.cae = cae[1];
      const cuit = texto.match(/(?:cuit|c\.u\.i\.t)[^0-9]{0,8}(\d{2}[-\s]?\d{8}[-\s]?\d)/i);
      if (cuit && !inv.cuit) cambios.cuit = cuit[1].replace(/\s/g, "-");
      const fecha = texto.match(/\b(\d{2})[/.-](\d{2})[/.-](\d{4})\b/);
      if (fecha && !inv.fecha) cambios.fecha = `${fecha[3]}-${fecha[2]}-${fecha[1]}`;
      const primera = texto.split("\n").map((l) => l.trim()).find((l) => l.length > 3 && /[a-zA-Záéíóúñ]{3,}/i.test(l));
      if (primera && !inv.proveedor) cambios.proveedor = primera.slice(0, 80);

      setInv((prev) => ({ ...prev, ...cambios, impreso, origen: prev.origen === "qr" ? "qr" : "ocr" }));
      setMsg({
        tone: "ok",
        text: "Texto leído. Revisá siempre los importes contra el papel: el OCR puede confundir 8 con 3 o 0 con 6. Los ítems se cargan a mano.",
      });
    } catch {
      setMsg({ tone: "err", text: "No se pudo leer el texto de la foto (probá con mejor luz y la factura derecha)." });
    } finally {
      setBusy("");
    }
  }

  function pickMoney(texto: string, re: RegExp): string | null {
    const m = texto.match(re);
    if (!m) return null;
    const cents = toCents(m[1]);
    return cents ? fmtCents(cents) : null;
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

  return (
    <div className="space-y-4">
      {/* ------------------------------ adjunto ------------------------------ */}
      <section className="card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-gray-300 p-3 hover:border-brand">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-light text-brand"><FileUp className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <b className="block text-sm text-gray-800">{file ? file.name : "Adjuntar factura (foto o PDF)"}</b>
              <span className="block text-xs text-gray-500">JPG, PNG o PDF · hasta 600 KB · después podés leer el QR</span>
            </span>
            <input
              ref={fileRef}
              form="expense-report-form"
              name="receipt"
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); setMsg(null); }}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={leerQr} disabled={busy !== ""} className="btn-secondary !h-10 !px-3 !text-xs">
              {busy === "qr" ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />} Leer QR de ARCA
            </button>
            <button type="button" onClick={leerOcr} disabled={busy !== ""} className="btn-secondary !h-10 !px-3 !text-xs">
              {busy === "ocr" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanText className="h-4 w-4" />} Leer texto (OCR)
            </button>
          </div>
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
              <button type="button" onClick={descargar} className="btn-secondary !h-10 !px-3 !text-xs"><Download className="h-4 w-4" /> Descargar</button>
              <button type="button" onClick={enviar} className="btn-secondary !h-10 !px-3 !text-xs"><Send className="h-4 w-4" /> Enviar</button>
              <button
                type="button"
                onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }}
                className="btn-secondary !h-10 !w-10 !px-0"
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
      </section>

      {/* ----------------------------- cabecera ----------------------------- */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
          <div>
            <h3 className="font-bold text-gray-900">Datos del comprobante</h3>
            <p className="mt-1 text-xs text-gray-500">Los importes se calculan en centavos: no se redondea nada.</p>
          </div>
          {cuadre.hayImpreso && (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${cuadre.cuadra ? "bg-brand-light text-brand-dark" : "bg-rose-50 text-rose-700"}`}>
              {cuadre.cuadra ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
              {cuadre.cuadra ? "Cuadra al centavo" : `Diferencia ${fmtCents(cuadre.diferencia)}`}
            </span>
          )}
        </div>

        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block sm:col-span-2"><span className="label">Proveedor / razón social *</span>
            <input value={inv.proveedor} onChange={(e) => patch({ proveedor: e.target.value })} maxLength={120} className="input" placeholder="LUPI RENAULT" />
          </label>
          <label className="block"><span className="label">CUIT del proveedor *</span>
            <input value={inv.cuit} onChange={(e) => patch({ cuit: e.target.value })} inputMode="numeric" maxLength={15} className="input" placeholder="20-28653546-2" />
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
          <label className="block"><span className="label">Punto de venta *</span>
            <input value={inv.pv} onChange={(e) => patch({ pv: e.target.value })} inputMode="numeric" maxLength={5} className="input" placeholder="0006" />
          </label>
          <label className="block"><span className="label">Número *</span>
            <input value={inv.numero} onChange={(e) => patch({ numero: e.target.value })} inputMode="numeric" maxLength={8} className="input" placeholder="00005438" />
          </label>
          <label className="block"><span className="label">Fecha *</span>
            <input type="date" value={inv.fecha} onChange={(e) => patch({ fecha: e.target.value })} className="input" />
          </label>

          <label className="block sm:col-span-2"><span className="label">CAE / CAI (14 dígitos)</span>
            <input value={inv.cae} onChange={(e) => patch({ cae: e.target.value })} inputMode="numeric" maxLength={14} className="input" placeholder="86451228643231" />
          </label>
          <label className="block"><span className="label">Vencimiento del CAE</span>
            <input type="date" value={inv.caeVto} onChange={(e) => patch({ caeVto: e.target.value })} className="input" />
          </label>
          <label className="block"><span className="label">CUIT/DNI del receptor</span>
            <input value={inv.receptorDoc} onChange={(e) => patch({ receptorDoc: e.target.value })} inputMode="numeric" maxLength={15} className="input" placeholder="30-71234567-8" />
          </label>
        </div>
      </section>

      {/* ------------------------------ ítems ------------------------------ */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
          <div>
            <h3 className="font-bold text-gray-900">Detalle del comprobante</h3>
            <p className="mt-1 text-xs text-gray-500">Cantidad × precio unitario − descuento. El importe se calcula solo.</p>
          </div>
          <button type="button" onClick={() => setInv((prev) => ({ ...prev, items: [...prev.items, newItem()] }))} className="btn-secondary !h-9 !px-3 !text-xs">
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
              <input value={item.desc} onChange={(e) => patchItem(item.id, { desc: e.target.value })} className="input !h-9 !text-xs" placeholder="Descripción del artículo o servicio" aria-label="Descripción" />
              <input value={item.qty} onChange={(e) => patchItem(item.id, { qty: e.target.value })} inputMode="decimal" className="input !h-9 !text-xs" placeholder="1,00" aria-label="Cantidad" />
              <input value={item.unit} onChange={(e) => patchItem(item.id, { unit: e.target.value })} inputMode="decimal" className="input !h-9 !text-xs" placeholder="0,00" aria-label="Precio unitario" />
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
                className="justify-self-end rounded-lg p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600"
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
              {cuadre.hayImpreso ? (
                <p className={`font-semibold ${cuadre.cuadra ? "text-brand-dark" : "text-rose-700"}`}>
                  {cuadre.cuadra
                    ? "Cuadra exacto con el total impreso."
                    : `Diferencia de ${fmtCents(cuadre.diferencia)} contra el total impreso (${fmtCents(cuadre.totalImpreso)}).`}
                </p>
              ) : (
                <p className="text-gray-500">Cargá el total impreso para controlar el cuadre.</p>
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
          <label className="block"><span className="label">Categoría *</span>
            <select name="category" required defaultValue="" className="input">
              <option value="" disabled>Seleccionar…</option>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="block"><span className="label">Medio de pago *</span>
            <select name="payment_method" required defaultValue="" className="input">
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

/**
 * OCR: se carga desde el CDN, no se empaqueta con la app (así el build queda
 * liviano y no arrastra dependencias de Node al navegador).
 */
async function loadTesseract(): Promise<{ createWorker: (lang: string) => Promise<TesseractWorker> }> {
  const w = window as unknown as { Tesseract?: { createWorker: (lang: string) => Promise<TesseractWorker> } };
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

type TesseractWorker = {
  recognize: (file: File) => Promise<{ data: { text: string } }>;
  terminate: () => Promise<void>;
};

function buildConcept(inv: InvoiceData): string {
  const num = [inv.pv, inv.numero].filter(Boolean).join("-");
  const base = inv.proveedor.trim() || "Comprobante";
  return `${base} — ${inv.tipo}${num ? ` ${num}` : ""}`.slice(0, 180);
}
