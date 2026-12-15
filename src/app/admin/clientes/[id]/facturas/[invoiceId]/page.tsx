import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import QRCode from "qrcode";
import { requirePanel } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { fmtARS, fmtDate } from "@/lib/format";
import InvoiceActions from "@/components/admin/InvoiceActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Factura — Admin" };

type Invoice = {
  id: number; user_id: number; number: string; total: number; created_at: string;
  estado: string; cae: string | null; cae_vto: string | null; cbte_tipo: number | null; cbte_nro: number | null; pto_vta: number | null; qr_url: string | null;
  neto: number | null; iva: number | null; transp_iva: number | null; transp_otros: number | null; anulada_por: number | null;
};
type Item = { remito_number: string | null; description: string | null; amount: number };
type Buyer = { name: string; email: string; phone: string | null; cuit: string | null; address: string | null; city: string | null; province: string | null; zip: string | null; iva_cond: number | null };

export default async function FacturaPage({
  params,
}: {
  params: Promise<{ id: string; invoiceId: string }>;
}) {
  const { id, invoiceId } = await params;
  const session = await requirePanel();
  if (session.role !== "admin") redirect("/admin");
  const db = getDb();
  const uid = Number(id);

  const inv = db
    .prepare(
      "SELECT id, user_id, number, total, created_at, estado, cae, cae_vto, cbte_tipo, cbte_nro, pto_vta, qr_url, neto, iva, transp_iva, transp_otros, anulada_por FROM invoices WHERE id = ? AND user_id = ?"
    )
    .get(Number(invoiceId), uid) as Invoice | undefined;
  if (!inv) notFound();
  const buyer = db
    .prepare("SELECT name, email, phone, cuit, address, city, province, zip, iva_cond FROM users WHERE id = ?")
    .get(uid) as Buyer | undefined;
  if (!buyer) notFound();
  const phone = buyer.phone ?? null;
  const anuladaPor = inv.anulada_por
    ? (db.prepare("SELECT number FROM credit_notes WHERE id = ?").get(inv.anulada_por) as { number: string } | undefined)?.number ?? null
    : null;

  const items = db
    .prepare("SELECT remito_number, description, amount FROM invoice_items WHERE invoice_id = ? ORDER BY id")
    .all(inv.id) as Item[];

  const direccion = [
    buyer.address,
    buyer.city,
    buyer.province,
    buyer.zip ? `CP ${buyer.zip}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const LETRA: Record<number, string> = { 1: "A", 6: "B", 11: "C" };
  const emitida = inv.estado === "emitida";
  const letra = inv.cbte_tipo ? LETRA[inv.cbte_tipo] ?? "" : "";
  const ivaLabel: Record<number, string> = { 1: "Responsable Inscripto", 4: "Exento", 5: "Consumidor Final", 6: "Monotributista", 7: "No categorizado" };
  const condReceptor = ivaLabel[buyer.iva_cond ?? 5] ?? "Consumidor Final";
  const fmtCaeVto = (v: string | null) => (v && /^\d{8}$/.test(v) ? `${v.slice(6, 8)}/${v.slice(4, 6)}/${v.slice(0, 4)}` : v ?? "");
  // QR oficial: se genera localmente (data URL PNG) a partir de la URL que devolvió el SDK
  let qrSrc: string | null = null;
  if (emitida && inv.qr_url) {
    try {
      qrSrc = await QRCode.toDataURL(inv.qr_url, { width: 220, margin: 1, errorCorrectionLevel: "M" });
    } catch {
      qrSrc = null;
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="no-print space-y-3">
        <Link href={`/admin/clientes?ficha=${uid}`} className="inline-flex items-center gap-1 text-sm font-semibold text-gray-500 hover:text-brand">
          <ArrowLeft className="h-4 w-4" /> Volver a la ficha del cliente
        </Link>
        <InvoiceActions
          invoiceId={inv.id}
          userId={uid}
          codigo={inv.number}
          pdfUrl={`/api/admin/facturas/${inv.id}/pdf`}
          phone={phone}
          email={buyer.email}
          mensaje={`Hola ${buyer.name.split(" ")[0]}! Te paso la ${emitida ? "factura " + letra + " " + inv.number : "factura " + inv.number} de DA-DI Ferretería.`}
          emitida={emitida}
          anuladaPor={anuladaPor}
        />
      </div>

      {/* Hoja de factura */}
      <article className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none">
        <div className="banda-dadi h-1.5 w-full" />
        <div className="p-6 sm:p-8">
          {/* Encabezado */}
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
                {emitida && letra ? `Factura ${letra}` : "Factura (comprobante interno)"}
              </p>
              <p className="text-2xl font-black tracking-tight text-gray-900">{inv.number}</p>
              {emitida && (
                <p className="mt-0.5 text-sm font-bold text-gray-800">
                  N° {String(inv.pto_vta ?? 0).padStart(4, "0")}-{String(inv.cbte_nro ?? 0).padStart(8, "0")}
                </p>
              )}
              <p className="mt-1 text-xs text-gray-500">Fecha: {fmtDate(inv.created_at)}</p>
            </div>
          </header>

          {anuladaPor && (
            <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
              ANULADA por la nota de crédito {anuladaPor}.
            </p>
          )}

          {/* Datos del cliente */}
          <section className="grid gap-3 border-b border-gray-200 py-5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Señor(es)</p>
              <p className="font-bold text-gray-900">{buyer.name}</p>
              {buyer.cuit && <p className="text-gray-700">CUIT / CUIL: <span className="font-semibold">{buyer.cuit}</span></p>}
              <p className="text-gray-700">Condición frente al IVA: <span className="font-semibold">{condReceptor}</span></p>
              {direccion && <p className="text-gray-700">{direccion}</p>}
            </div>
            <div className="sm:text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Contacto</p>
              <p className="text-gray-700">{buyer.email}</p>
            </div>
          </section>

          {/* Detalle */}
          <table className="mt-5 w-full text-sm">
            <thead>
              <tr className="border-b border-gray-300 text-left text-[10px] font-black uppercase tracking-widest text-gray-500">
                <th className="py-2 pr-2">Remito</th>
                <th className="py-2 pr-2">Detalle</th>
                <th className="py-2 text-right">Monto</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i} className="border-b border-gray-100">
                  <td className="whitespace-nowrap py-2.5 pr-2 font-bold text-gray-800">{it.remito_number ?? "—"}</td>
                  <td className="py-2.5 pr-2 text-gray-700">{it.description ?? "—"}</td>
                  <td className="whitespace-nowrap py-2.5 text-right font-semibold text-gray-800">{fmtARS(it.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              {emitida && inv.neto !== null && (inv.cbte_tipo === 1 || inv.cbte_tipo === 6) && (
                <>
                  {inv.cbte_tipo === 1 && (
                    <tr>
                      <td colSpan={2} className="pt-3 text-right text-xs font-semibold text-gray-500">Neto gravado</td>
                      <td className="pt-3 text-right text-sm font-bold text-gray-800">{fmtARS(inv.neto ?? 0)}</td>
                    </tr>
                  )}
                  <tr>
                    <td colSpan={2} className="pt-1 text-right text-xs font-semibold text-gray-500">IVA 21%{inv.cbte_tipo === 6 ? " (contenido)" : ""}</td>
                    <td className="pt-1 text-right text-sm font-bold text-gray-800">{fmtARS(inv.iva ?? 0)}</td>
                  </tr>
                </>
              )}
              <tr>
                <td colSpan={2} className="pt-2 text-right text-xs font-bold uppercase tracking-widest text-gray-500">Total</td>
                <td className="pt-2 text-right text-xl font-black text-gray-900">{fmtARS(inv.total)}</td>
              </tr>
            </tfoot>
          </table>

          {emitida ? (
            <>
              {/* CAE + vencimiento + QR oficial */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-gray-200 bg-bone p-4">
                <div className="text-sm">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Comprobante autorizado por ARCA</p>
                  <p className="mt-0.5 font-black text-gray-900">CAE N° <span className="tracking-wide">{inv.cae}</span></p>
                  <p className="text-gray-700">Vencimiento del CAE: <span className="font-semibold">{fmtCaeVto(inv.cae_vto)}</span></p>
                  {inv.cbte_tipo === 6 && inv.transp_iva !== null && (
                    <p className="mt-1 text-[11px] leading-snug text-gray-500">
                      Régimen de Transparencia Fiscal al Consumidor (Ley 27.743): IVA Contenido {fmtARS(inv.transp_iva ?? 0)} · Otros Impuestos Nacionales Indirectos {fmtARS(inv.transp_otros ?? 0)}
                    </p>
                  )}
                </div>
                {qrSrc && (
                  <div className="text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={qrSrc} alt="QR oficial ARCA" width={110} height={110} className="mx-auto rounded bg-white p-1" />
                    <p className="mt-1 text-[9px] text-gray-400">QR oficial ARCA</p>
                  </div>
                )}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-gray-400">
                Factura electrónica emitida por web services WSFEv1 de ARCA · remitos agrupados: {items.map((it) => it.remito_number).filter(Boolean).join(", ")}.
              </p>
            </>
          ) : (
            <p className="mt-6 rounded-lg bg-bone p-3 text-[11px] leading-relaxed text-gray-500">
              Comprobante interno de agrupación de remitos emitido por el sistema de DA-DI Ferretería ({items.length} remito{items.length > 1 ? "s" : ""}: {items.map((it) => it.remito_number).filter(Boolean).join(", ")}).
              Todavía <b>no fue emitido en ARCA</b>: desde la ficha del cliente tocá «Emitir en ARCA» para obtener el CAE y el QR oficial.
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
