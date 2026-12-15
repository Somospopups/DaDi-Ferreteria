"use client";

import type { ComprobanteFull } from "@/lib/comprobante";
import { FileDown, Printer, ShieldCheck, ReceiptText } from "lucide-react";

export default function PublicComprobante({ c, pdfUrl }: { c: ComprobanteFull; pdfUrl: string; token: string }) {
  return (
    <main className="min-h-screen bg-bone px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-4">
        {/* hoja */}
        <article className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="banda-dadi h-1.5 w-full" />
          <div className="p-6 sm:p-8">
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
                <p className="text-[11px] font-black uppercase tracking-widest text-amber">
                  {c.titulo} {c.letra}
                </p>
                <p className="text-2xl font-black tracking-tight text-gray-900">{c.cbteNroLabel || c.codigo}</p>
                <p className="mt-0.5 text-xs text-gray-500">Fecha: {c.fechaLabel}</p>
                <p className="text-[11px] text-gray-400">Ref. {c.codigo}</p>
              </div>
            </header>

            {c.anuladaPor && (
              <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
                Esta factura fue anulada con la nota de crédito {c.anuladaPor}.
              </p>
            )}

            <section className="grid gap-3 border-b border-gray-200 py-5 text-sm">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Señor(es)</p>
                <p className="font-bold text-gray-900">{c.cliente.nombre}</p>
                {c.cliente.cuit && <p className="text-gray-700">CUIT / CUIL: <span className="font-semibold">{c.cliente.cuit}</span></p>}
                <p className="text-gray-700">Condición frente al IVA: <span className="font-semibold">{c.cliente.condIva}</span></p>
                {c.cliente.direccion && <p className="text-gray-700">{c.cliente.direccion}</p>}
              </div>
            </section>

            {c.kind === "nota_credito" && c.motivo && (
              <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm font-bold text-rose-800">
                Motivo: {c.motivo}
              </div>
            )}

            <table className="mt-4 w-full text-sm">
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
                    {c.kind === "nota_credito" ? "Total a acreditar" : "Total"}
                  </td>
                  <td className={`whitespace-nowrap pt-2 text-right text-xl font-black ${c.kind === "nota_credito" ? "text-rose-700" : "text-gray-900"}`}>
                    {c.kind === "nota_credito" ? "−" : ""}{c.total}
                  </td>
                </tr>
              </tfoot>
            </table>

            {c.emitida && c.cae ? (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-gray-200 bg-bone p-4">
                <div className="text-sm">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Comprobante autorizado por ARCA</p>
                  <p className="mt-0.5 font-black text-gray-900">CAE N° <span className="tracking-wide">{c.cae}</span></p>
                  <p className="text-gray-700">Vencimiento del CAE: <span className="font-semibold">{c.caeVtoLabel}</span></p>
                  {c.transp && <p className="mt-1 text-[11px] leading-snug text-gray-500">{c.transp}</p>}
                </div>
                {c.qrDataUrl && (
                  <div className="text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.qrDataUrl} alt="QR oficial ARCA" width={110} height={110} className="mx-auto rounded bg-white p-1" />
                    <p className="mt-1 text-[9px] text-gray-400">QR oficial ARCA</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-6 rounded-lg bg-bone p-3 text-[11px] leading-relaxed text-gray-500">
                Comprobante interno de DA-DI Ferretería. Todavía no fue emitido en ARCA.
              </p>
            )}

            <p className="mt-3 text-[11px] leading-relaxed text-gray-400">{c.leyenda}</p>
          </div>
        </article>

        {/* acciones */}
        <div className="flex flex-wrap items-center gap-2">
          <a href={pdfUrl} target="_blank" rel="noreferrer" className="btn-primary gap-2 px-4 py-2.5 text-sm">
            <FileDown className="h-4 w-4" /> Descargar PDF
          </a>
          <a href={`${pdfUrl}?formato=ticket`} target="_blank" rel="noreferrer" className="btn gap-2 border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 hover:border-amber hover:text-amber">
            <ReceiptText className="h-4 w-4" /> Ticket 80 mm
          </a>
          <button onClick={() => window.print()} className="btn gap-2 border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 hover:border-amber hover:text-amber">
            <Printer className="h-4 w-4" /> Imprimir
          </button>
        </div>

        <p className="flex items-center justify-center gap-1.5 pb-4 text-center text-[11px] text-gray-400">
          <ShieldCheck className="h-3.5 w-3.5" /> Comprobante emitido por DA-DI Ferretería · link privado, no indexado en buscadores
        </p>
      </div>
    </main>
  );
}
