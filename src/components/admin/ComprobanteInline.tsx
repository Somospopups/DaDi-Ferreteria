"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { AlertCircle, BadgeDollarSign, Loader2, Printer } from "lucide-react";
import {
  getComprobanteAction,
  emitCreditNoteAction,
  shareInvoiceAction,
  shareCreditNoteAction,
} from "@/lib/actions/customers";
import type { ComprobanteFull } from "@/lib/comprobante";

/**
 * Factura o nota de crédito completa, para ver DENTRO de la ficha del cliente
 * (sin salir de /admin/clientes). Reutiliza los datos de /lib/comprobante.
 */
export default function ComprobanteInline({
  kind, id, customer, onOpenSub, onChanged, onAfterAnular,
}: {
  kind: "factura" | "nota_credito";
  id: number;
  customer: { id: number; name: string; email: string; phone: string | null };
  onOpenSub: (kind: "factura" | "nc" | "pedido", id: number) => void;
  onChanged: () => Promise<void> | void;
  onAfterAnular: (ncId: number) => void;
}) {
  const [, startTransition] = useTransition();
  const [c, setC] = useState<ComprobanteFull | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [confirmAnular, setConfirmAnular] = useState(false);
  const [anularBusy, setAnularBusy] = useState(false);
  const [anularErr, setAnularErr] = useState<{ text: string; detalle?: string[] } | null>(null);

  const load = useCallback(async () => {
    const res = await getComprobanteAction(kind, id);
    if (res.ok) { setC(res.c); setErr(""); }
    else setErr(res.error);
  }, [kind, id]);

  useEffect(() => { load(); }, [load]);

  const pdfUrl = kind === "factura" ? `/api/admin/facturas/${id}/pdf` : `/api/admin/notas-credito/${id}/pdf`;

  async function asegurarLink(): Promise<string | null> {
    if (link) return link;
    setBusy("link");
    try {
      const res = kind === "factura" ? await shareInvoiceAction(customer.id, id) : await shareCreditNoteAction(customer.id, id);
      setBusy(null);
      if (!res.ok || !res.token) { setMsg({ tone: "err", text: res.error ?? "No se pudo generar el link." }); return null; }
      const l = `${window.location.origin}/comprobante/${res.token}`;
      setLink(l);
      return l;
    } catch {
      setBusy(null);
      setMsg({ tone: "err", text: "No se pudo generar el link." });
      return null;
    }
  }

  async function compartir(accion: "wa" | "mail" | "copiar") {
    setMsg(null);
    const l = await asegurarLink();
    if (!l) return;
    const nombre = customer.name.split(" ")[0];
    const base = c
      ? kind === "factura"
        ? c.emitida && c.letra
          ? `Hola ${nombre}! Te paso la factura ${c.letra} N° ${c.cbteNroLabel} de DA-DI Ferretería.`
          : `Hola ${nombre}! Te paso la factura ${c.codigo} de DA-DI Ferretería.`
        : `Hola ${nombre}! Te paso la nota de crédito ${c.codigo} de DA-DI Ferretería.`
      : `Hola ${nombre}! Te paso tu comprobante de DA-DI Ferretería.`;
    const texto = `${base} ${l}`;
    if (accion === "wa") {
      const d = (customer.phone ?? "").replace(/\D/g, "");
      if (d.length < 8) { setMsg({ tone: "err", text: "El cliente no tiene teléfono cargado en su ficha." }); return; }
      const num = d.startsWith("54") ? d : "54" + d;
      window.open(`https://wa.me/${num}?text=${encodeURIComponent(texto)}`, "_blank");
    } else if (accion === "mail") {
      if (!customer.email) { setMsg({ tone: "err", text: "El cliente no tiene correo cargado." }); return; }
      window.location.href = `mailto:${customer.email}?subject=${encodeURIComponent(`Comprobante ${c?.codigo ?? ""} — DA-DI Ferretería`)}&body=${encodeURIComponent(texto)}`;
    } else {
      try {
        await navigator.clipboard.writeText(l);
        setMsg({ tone: "ok", text: "Link copiado ✓" });
        window.setTimeout(() => setMsg(null), 2200);
      } catch {
        setMsg({ tone: "ok", text: l });
      }
    }
  }

  function anular() {
    setAnularErr(null);
    setAnularBusy(true);
    startTransition(async () => {
      const res = await emitCreditNoteAction(customer.id, id);
      setAnularBusy(false);
      setConfirmAnular(false);
      if (!res.ok || !res.id) {
        setAnularErr({ text: res.ok ? "No se pudo emitir la nota de crédito." : res.error, detalle: res.ok ? undefined : res.detalle });
        return;
      }
      await onChanged();
      onAfterAnular(res.id);
    });
  }

  if (!c) {
    // v34: sin cartel "Cargando comprobante…": silueta suave mientras llega
    if (err) {
      return (
        <div className="flex items-center gap-2 rounded-xl border border-gray-100 bg-white px-4 py-10 text-sm font-bold text-gray-600">
          <AlertCircle className="h-4 w-4 text-rose-600" /> {err}
        </div>
      );
    }
    return (
      <div className="animate-pulse rounded-xl border border-gray-100 bg-white p-5" aria-busy="true">
        <div className="flex gap-2">
          <div className="h-8 w-16 rounded-lg bg-gray-200/70" />
          <div className="h-8 w-24 rounded-lg bg-gray-200/70" />
          <div className="h-8 w-24 rounded-lg bg-gray-200/70" />
        </div>
        <div className="mt-4 space-y-2.5">
          <div className="h-4 w-1/3 rounded bg-gray-200/70" />
          <div className="h-4 w-1/2 rounded bg-gray-100" />
          <div className="h-40 rounded-lg bg-gray-100" />
          <div className="h-4 w-2/5 rounded bg-gray-100" />
        </div>
      </div>
    );
  }

  const esNC = c.kind === "nota_credito";

  return (
    <div className="space-y-3" data-testid="comprobante-inline">
      {/* botonera */}
      <div className="no-print flex flex-wrap items-center gap-2">
        <a href={pdfUrl} target="_blank" rel="noreferrer" className="btn-primary gap-1.5 px-3 py-2 text-xs">PDF</a>
        <a href={`${pdfUrl}?formato=ticket`} target="_blank" rel="noreferrer" className="btn gap-1.5 border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">Ticket 80mm</a>
        <button type="button" onClick={() => window.print()} className="btn gap-1.5 border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">
          <Printer className="h-3.5 w-3.5" /> Imprimir
        </button>
        <button type="button" onClick={() => setShareOpen((v) => !v)} className="btn gap-1.5 bg-[#25d366] px-3 py-2 text-xs font-bold text-white hover:brightness-95">
          {busy === "link" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Compartir…
        </button>
        {!esNC && c.emitida && !c.anuladaPor && !confirmAnular && (
          <button type="button" onClick={() => setConfirmAnular(true)} className="btn gap-1.5 border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:border-rose-400">
            Anular con NC
          </button>
        )}
        {esNC && c.emitida && (
          <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700">Nota de crédito electrónica</span>
        )}
      </div>

      {shareOpen && (
        <div className="no-print flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-bone/70 p-2.5">
          <button type="button" onClick={() => compartir("wa")} className="inline-flex items-center gap-1.5 rounded-full bg-[#25d366] px-3 py-1.5 text-xs font-bold text-white hover:brightness-95">WhatsApp</button>
          <button type="button" onClick={() => compartir("mail")} className="inline-flex items-center gap-1.5 rounded-full bg-navy px-3 py-1.5 text-xs font-bold text-yellow hover:bg-black">Correo</button>
          <button type="button" onClick={() => compartir("copiar")} className="inline-flex items-center gap-1.5 rounded-full border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">Copiar link</button>
          {link && <code className="max-w-full truncate rounded bg-white px-2 py-1 text-[10px] text-gray-500">{link}</code>}
          <button type="button" onClick={() => setShareOpen(false)} className="ml-auto rounded px-2 py-1 text-xs text-gray-400 hover:bg-gray-100">Cerrar</button>
          <p className="w-full text-[11px] text-gray-500">Se comparte un link privado con la vista online del comprobante (y botón para bajar el PDF). El cliente no necesita iniciar sesión.</p>
        </div>
      )}

      {confirmAnular && (
        <div className="no-print flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-semibold text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          Se va a emitir en ARCA una <b>Nota de Crédito</b> que anula esta factura. ¿Confirmás?
          <button type="button" onClick={anular} disabled={anularBusy} className="rounded bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-700 disabled:opacity-60">
            {anularBusy ? "Emitiendo…" : "Sí, anular en ARCA"}
          </button>
          <button type="button" onClick={() => setConfirmAnular(false)} className="rounded border border-gray-300 bg-white px-2.5 py-1 font-bold text-gray-600">No</button>
        </div>
      )}
      {anularBusy && (
        <p className="no-print flex items-center gap-1.5 text-xs text-gray-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Emitiendo la nota de crédito en ARCA… puede tardar unos segundos.
        </p>
      )}
      {anularErr && (
        <div className="no-print rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          <p className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{anularErr.text}{anularErr.detalle && anularErr.detalle.length ? " — " + anularErr.detalle.join(" · ") : ""}</span>
          </p>
        </div>
      )}
      {msg && (
        <p className={`no-print rounded-lg px-3 py-1.5 text-xs font-semibold ${msg.tone === "ok" ? "bg-brand-light text-brand-dark" : "bg-rose-50 text-rose-700"}`}>{msg.text}</p>
      )}

      {/* hoja del comprobante */}
      <article className="overflow-hidden rounded-xl border border-gray-200 bg-white print:rounded-none print:border-0" data-testid="comprobante-hoja">
        <div className="banda-dadi h-1.5 w-full" />
        <div className="p-5 sm:p-7">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-navy pb-5">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/img/brand/dadi-logo.png" alt="DA-DI Ferretería" className="h-14 w-auto" />
              <div className="text-xs leading-relaxed text-gray-600">
                <p className="text-sm font-extrabold text-gray-900">DA-DI FERRETERÍA SA</p>
                <p>San Juan 441 · X6272 Mattaldi, Córdoba</p>
                <p>(03583) 481-603 · WhatsApp 3583 404-907</p>
              </div>
            </div>
            <div className="text-right">
              <p className={`text-[11px] font-black uppercase tracking-widest ${esNC ? "text-rose-600" : "text-amber"}`}>
                {c.emitida && c.letra ? `${c.titulo} ${c.letra}` : esNC ? "Nota de crédito" : "Factura (comprobante interno)"}
              </p>
              <p className="text-2xl font-black tracking-tight text-gray-900">{c.codigo}</p>
              {c.emitida && c.cbteNroLabel && (
                <p className="mt-0.5 text-sm font-bold text-gray-800">N° {c.cbteNroLabel}</p>
              )}
              <p className="mt-1 text-xs text-gray-500">Fecha: {c.fechaLabel}</p>
            </div>
          </header>

          {c.anuladaPor && (
            <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
              ANULADA por la nota de crédito{" "}
              <button type="button" onClick={() => c.anuladaPorId && onOpenSub("nc", c.anuladaPorId)} className="underline">
                {c.anuladaPor}
              </button>
              .
            </p>
          )}

          <section className="grid gap-3 border-b border-gray-200 py-5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Señor(es)</p>
              <p className="font-bold text-gray-900">{c.cliente.nombre}</p>
              {c.cliente.cuit && <p className="text-gray-700">CUIT / CUIL: <span className="font-semibold">{c.cliente.cuit}</span></p>}
              <p className="text-gray-700">Condición frente al IVA: <span className="font-semibold">{c.cliente.condIva}</span></p>
              {c.cliente.direccion && <p className="text-gray-700">{c.cliente.direccion}</p>}
            </div>
            <div className="sm:text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Contacto</p>
              <p className="text-gray-700">{customer.email}</p>
            </div>
          </section>

          {esNC && c.motivo && (
            <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm">
              <p className="font-bold text-rose-800">
                <BadgeDollarSign className="mr-1 inline h-4 w-4" /> Motivo: {c.motivo}
              </p>
              {c.facturaId && c.facturaNumero && (
                <p className="mt-1 text-rose-700">
                  Anula la factura{" "}
                  <button type="button" onClick={() => onOpenSub("factura", c.facturaId as number)} className="font-bold underline">
                    {c.facturaNumero}
                  </button>
                  .
                </p>
              )}
            </div>
          )}

          <table className="mt-5 w-full text-sm">
            <thead>
              <tr className="border-b border-gray-300 text-left text-[10px] font-black uppercase tracking-widest text-gray-500">
                <th className="py-2 pr-2">Remito</th>
                <th className="py-2 pr-2">Detalle</th>
                <th className="py-2 text-right">Monto</th>
              </tr>
            </thead>
            <tbody>
              {c.items.map((it, i) => (
                <tr key={i} className="border-b border-gray-100">
                  <td className="whitespace-nowrap py-2.5 pr-2 font-bold text-gray-800">{it.remito}</td>
                  <td className="py-2.5 pr-2 text-gray-700">{it.detalle}</td>
                  <td className="whitespace-nowrap py-2.5 text-right font-semibold text-gray-800">{it.monto}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              {c.neto && (
                <tr>
                  <td colSpan={2} className="pt-3 text-right text-xs font-semibold text-gray-500">Neto gravado</td>
                  <td className="pt-3 text-right text-sm font-bold text-gray-800">{c.neto}</td>
                </tr>
              )}
              {c.iva && (
                <tr>
                  <td colSpan={2} className="pt-1 text-right text-xs font-semibold text-gray-500">IVA 21%</td>
                  <td className="pt-1 text-right text-sm font-bold text-gray-800">{c.iva}</td>
                </tr>
              )}
              <tr>
                <td colSpan={2} className="pt-2 pr-2 text-right text-xs font-bold uppercase tracking-widest text-gray-500">
                  {esNC ? "Total a acreditar" : "Total"}
                </td>
                <td className={`whitespace-nowrap pt-2 text-right text-xl font-black ${esNC ? "text-rose-700" : "text-gray-900"}`}>
                  {esNC ? "−" : ""}{c.total}
                </td>
              </tr>
            </tfoot>
          </table>

          {c.emitida && c.cae ? (
            <>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-gray-200 bg-bone p-4">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Comprobante autorizado por ARCA</p>
                  <p className="mt-0.5 font-black text-gray-900">CAE N° <span className="tracking-wide">{c.cae}</span></p>
                  <p className="text-gray-700">Vencimiento del CAE: <span className="font-semibold">{c.caeVtoLabel}</span></p>
                  {c.transp && <p className="mt-1 text-[11px] leading-snug text-gray-500">{c.transp}</p>}
                </div>
                {c.qrDataUrl && (
                  <div className="shrink-0 text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.qrDataUrl} alt="QR oficial ARCA" width={110} height={110} className="mx-auto rounded bg-white p-1" />
                    <p className="mt-1 text-[9px] text-gray-400">QR oficial ARCA</p>
                  </div>
                )}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-gray-400">{c.leyenda}</p>
            </>
          ) : (
            <p className="mt-6 rounded-lg bg-bone p-3 text-[11px] leading-relaxed text-gray-500">
              {esNC
                ? "Nota de crédito interna (sin CAE): se usa para descuentos o devoluciones que no anulan una factura electrónica. Las que anulan una factura emitida en ARCA se generan desde la factura con el botón «Anular con NC»."
                : `Comprobante interno de agrupación de remitos de DA-DI Ferretería. Todavía no fue emitido en ARCA: volvé a «Facturación en negro» y tocá «Pasar a ARCA» para obtener el CAE y el QR oficial.`}
            </p>
          )}

          <div className="mt-8 grid grid-cols-2 gap-10 text-center text-[11px] text-gray-400">
            <div className="border-t border-gray-300 pt-1.5">Firma y aclaración</div>
            <div className="border-t border-gray-300 pt-1.5">Aclaración del cliente</div>
          </div>
        </div>
      </article>
    </div>
  );
}
