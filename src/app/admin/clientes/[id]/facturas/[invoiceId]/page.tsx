import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePanel } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { fmtARS, fmtDate } from "@/lib/format";
import PrintButton from "@/components/admin/PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Factura — Admin" };

type Invoice = { id: number; user_id: number; number: string; total: number; created_at: string };
type Item = { remito_number: string | null; description: string | null; amount: number };
type Buyer = { name: string; email: string; cuit: string | null; address: string | null; city: string | null; province: string | null; zip: string | null };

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

  const inv = db.prepare("SELECT id, user_id, number, total, created_at FROM invoices WHERE id = ? AND user_id = ?").get(Number(invoiceId), uid) as Invoice | undefined;
  if (!inv) notFound();
  const buyer = db
    .prepare("SELECT name, email, cuit, address, city, province, zip FROM users WHERE id = ?")
    .get(uid) as Buyer | undefined;
  if (!buyer) notFound();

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

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href={`/admin/clientes/${uid}`} className="inline-flex items-center gap-1 text-sm font-semibold text-gray-500 hover:text-brand">
          <ArrowLeft className="h-4 w-4" /> Volver a la ficha del cliente
        </Link>
        <PrintButton />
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
              <p className="text-[11px] font-black uppercase tracking-widest text-amber">Factura</p>
              <p className="text-2xl font-black tracking-tight text-gray-900">{inv.number}</p>
              <p className="mt-1 text-xs text-gray-500">Fecha: {fmtDate(inv.created_at)}</p>
            </div>
          </header>

          {/* Datos del cliente */}
          <section className="grid gap-3 border-b border-gray-200 py-5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Señor(es)</p>
              <p className="font-bold text-gray-900">{buyer.name}</p>
              {buyer.cuit && <p className="text-gray-700">CUIT / CUIL: <span className="font-semibold">{buyer.cuit}</span></p>}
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
              <tr>
                <td colSpan={2} className="pt-3 text-right text-xs font-bold uppercase tracking-widest text-gray-500">Total</td>
                <td className="pt-3 text-right text-xl font-black text-gray-900">{fmtARS(inv.total)}</td>
              </tr>
            </tfoot>
          </table>

          <p className="mt-6 rounded-lg bg-bone p-3 text-[11px] leading-relaxed text-gray-500">
            Comprobante de agrupación de remitos emitido por el sistema de DA-DI Ferretería ({items.length} remito{items.length > 1 ? "s" : ""}: {items.map((it) => it.remito_number).filter(Boolean).join(", ")}).
            No reemplaza a la factura electrónica de ARCA (con CAE), que se emite desde el portal de facturación.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-10 text-center text-[11px] text-gray-400">
            <div className="border-t border-gray-300 pt-1.5">Firma y aclaración</div>
            <div className="border-t border-gray-300 pt-1.5">Aclaración del cliente</div>
          </div>
        </div>
      </article>
    </div>
  );
}
