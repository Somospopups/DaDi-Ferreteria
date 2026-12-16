import { redirect } from "next/navigation";
import { ReceiptText } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { can, homeFor } from "@/lib/panel";
import { getDb } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { FACTURA_LETRA, NC_LETRA } from "@/lib/fe-extras";
import { feConfigCheck } from "@/lib/arca-fe";
import FacturacionList, { type FactDoc } from "@/components/admin/FacturacionList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Facturación — Admin" };

export default async function FacturacionPage() {
  const session = await requirePanelUser();
  if (!can(session, "facturacion")) redirect(homeFor(session));
  const db = await getDb();
  // v34: facturas + notas de crédito + chequeo de ARCA salen JUNTOS (un solo viaje a la base)
  const [fe, invs, ncs] = await Promise.all([
    feConfigCheck(),
    db.all(`SELECT i.id, i.user_id, i.number, i.total, i.created_at, i.estado, i.cae, i.cbte_tipo, i.anulada_por,
              u.name AS cliente,
              (SELECT c.number FROM credit_notes c WHERE c.id = i.anulada_por) AS anulada_por_num
       FROM invoices i JOIN users u ON u.id = i.user_id ORDER BY i.created_at DESC, i.id DESC`) as Promise<{
      id: number; user_id: number; number: string; total: number; created_at: string; estado: string; cae: string | null;
      cbte_tipo: number | null; anulada_por: number | null; cliente: string; anulada_por_num: string | null;
    }[]>,
    db.all(`SELECT c.id, c.user_id, c.number, c.amount, c.created_at, c.cae, c.cbte_tipo, u.name AS cliente
       FROM credit_notes c JOIN users u ON u.id = c.user_id ORDER BY c.created_at DESC, c.id DESC`) as Promise<{ id: number; user_id: number; number: string; amount: number; created_at: string; cae: string | null; cbte_tipo: number | null; cliente: string }[]>,
  ]);

  const docs: FactDoc[] = [
    ...invs.map((i) => {
      const emitida = i.estado === "emitida";
      const anulada = !!i.anulada_por;
      const letra = i.cbte_tipo ? FACTURA_LETRA[i.cbte_tipo] ?? "" : "";
      return {
        id: i.id,
        kind: "factura" as const,
        userId: i.user_id,
        cliente: i.cliente,
        codigo: i.number,
        titulo: anulada ? "Anulada" : emitida && letra ? `Factura ${letra}` : "Factura interna",
        letra,
        total: i.total,
        fecha: fmtDate(i.created_at),
        creado: i.created_at,
        estado: (anulada ? "anulada" : emitida ? "emitida" : "interna") as FactDoc["estado"],
        cae: i.cae,
        anuladaPor: i.anulada_por_num,
      };
    }),
    ...ncs.map((c) => {
      const emitida = !!c.cae;
      const letra = c.cbte_tipo ? NC_LETRA[c.cbte_tipo] ?? "" : "";
      return {
        id: c.id,
        kind: "nota_credito" as const,
        userId: c.user_id,
        cliente: c.cliente,
        codigo: c.number,
        titulo: emitida ? `NC ${letra}` : "NC interna",
        letra,
        total: c.amount,
        fecha: fmtDate(c.created_at),
        creado: c.created_at,
        estado: emitida ? ("emitida" as const) : ("interna" as const),
        cae: c.cae,
        anuladaPor: null,
      };
    }),
  ].sort((a, b) => (a.creado < b.creado ? 1 : a.creado > b.creado ? -1 : b.id - a.id));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-gray-900">
            <ReceiptText className="h-6 w-6 text-brand" /> Facturación
          </h2>
          <p className="text-sm text-gray-500">
            Todas las facturas y notas de crédito de todos los clientes, en un solo lugar.
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1.5 text-xs font-bold ${fe.ready ? "bg-brand-light text-brand-dark" : "bg-yellow/30 text-ink"}`}
        >
          {fe.ready ? "ARCA conectado ✓" : `Para emitir falta: ${fe.missing.join(", ")}`}
        </span>
      </div>

      <FacturacionList docs={docs} />
    </div>
  );
}
