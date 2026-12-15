import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, BadgeDollarSign } from "lucide-react";
import { requirePanel } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { fmtARS, fmtDate } from "@/lib/format";
import { getComprobanteNotaCredito } from "@/lib/comprobante";
import NotaCreditoActions from "@/components/admin/NotaCreditoActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nota de crédito — Admin" };

export default async function NotaCreditoPage({ params }: { params: Promise<{ id: string; creditId: string }> }) {
  const { id, creditId } = await params;
  const session = await requirePanel();
  if (session.role !== "admin") redirect("/admin");
  const uid = Number(id);
  const db = getDb();

  const cn = db
    .prepare("SELECT id, user_id, number, amount, reason, created_at, cae, cae_vto, cbte_tipo, cbte_nro, pto_vta, qr_url, factura_id FROM credit_notes WHERE id = ? AND user_id = ?")
    .get(Number(creditId), uid) as
    | {
        id: number; user_id: number; number: string; amount: number; reason: string | null; created_at: string;
        cae: string | null; cae_vto: string | null; cbte_tipo: number | null; cbte_nro: number | null; pto_vta: number | null; qr_url: string | null; factura_id: number | null;
      }
    | undefined;
  if (!cn) notFound();

  const buyer = db.prepare("SELECT name, email, phone FROM users WHERE id = ?").get(uid) as { name: string; email: string; phone: string | null } | undefined;
  if (!buyer) notFound();

  const c = await getComprobanteNotaCredito(Number(creditId));
  if (!c) notFound();

  const facturaNum = cn.factura_id
    ? (db.prepare("SELECT number FROM invoices WHERE id = ?").get(cn.factura_id) as { number: string } | undefined)?.number ?? null
    : null;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="no-print space-y-3">
        <Link href={`/admin/clientes?ficha=${uid}`} className="inline-flex items-center gap-1 text-sm font-semibold text-gray-500 hover:text-brand">
          <ArrowLeft className="h-4 w-4" /> Volver a la ficha del cliente
        </Link>
        <NotaCreditoActions
          creditId={cn.id}
          userId={uid}
          codigo={cn.number}
          pdfUrl={`/api/admin/notas-credito/${cn.id}/pdf`}
          phone={buyer.phone}
          email={buyer.email}
          mensaje={`Hola ${buyer.name.split(" ")[0]}! Te paso la nota de crédito ${cn.number} de DA-DI Ferretería${facturaNum ? ` (anula la factura ${facturaNum})` : ""}.`}
        />
      </div>

      <article className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none">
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
              <p className="text-[11px] font-black uppercase tracking-widest text-rose-600">
                {cn.cae ? `Nota de Crédito ${c.letra}` : "Nota de crédito"}
              </p>
              <p className="text-2xl font-black tracking-tight text-gray-900">{cn.number}</p>
              {cn.cae && (
                <p className="mt-0.5 text-sm font-bold text-gray-800">
                  N° {String(cn.pto_vta ?? 0).padStart(4, "0")}-{String(cn.cbte_nro ?? 0).padStart(8, "0")}
                </p>
              )}
              <p className="mt-1 text-xs text-gray-500">Fecha: {fmtDate(cn.created_at)}</p>
            </div>
          </header>

          <section className="grid gap-2 border-b border-gray-200 py-5 text-sm">
            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Señor(es)</p>
            <p className="font-bold text-gray-900">{c.cliente.nombre}</p>
            {c.cliente.cuit && <p className="text-gray-700">CUIT / CUIL: <span className="font-semibold">{c.cliente.cuit}</span></p>}
            <p className="text-gray-700">Condición frente al IVA: <span className="font-semibold">{c.cliente.condIva}</span></p>
          </section>

          <div className="mt-5 rounded-lg bg-rose-50 p-4 text-sm">
            <p className="font-bold text-rose-800">
              <BadgeDollarSign className="mr-1 inline h-4 w-4" />
              Motivo: {cn.reason ?? "—"}
            </p>
            {facturaNum && (
              <p className="mt-1 text-rose-700">
                Anula la factura{" "}
                <Link href={`/admin/clientes/${uid}/facturas/${cn.factura_id}`} className="font-bold underline">
                  {facturaNum}
                </Link>
                .
              </p>
            )}
          </div>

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
              <tr>
                <td colSpan={2} className="pt-3 text-right text-xs font-bold uppercase tracking-widest text-gray-500">Total a acreditar</td>
                <td className="pt-3 text-right text-xl font-black text-rose-700">−{fmtARS(cn.amount)}</td>
              </tr>
            </tfoot>
          </table>

          {cn.cae ? (
            <>
              <div className="mt-6 flex flex-nowrap items-center justify-between gap-4 rounded-lg border border-gray-200 bg-bone p-4">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Comprobante autorizado por ARCA</p>
                  <p className="mt-0.5 font-black text-gray-900">CAE N° <span className="tracking-wide">{cn.cae}</span></p>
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
              Nota de crédito <b>interna</b> (sin CAE): se usa para descuentos o devoluciones que no anulan una factura electrónica.
              Las que anulan una factura emitida en ARCA se generan desde la factura con el botón «Anular con NC».
            </p>
          )}
        </div>
      </article>
    </div>
  );
}
