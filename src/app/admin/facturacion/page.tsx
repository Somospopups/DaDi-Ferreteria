import { redirect } from "next/navigation";
import { ReceiptText } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { can, homeFor } from "@/lib/panel";
import { getDb } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { FACTURA_LETRA, NC_LETRA } from "@/lib/fe-extras";
import { feConfigCheck } from "@/lib/arca-fe";
import { getArcaConfig } from "@/lib/settings";
import FacturacionList, { type FactDoc } from "@/components/admin/FacturacionList";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import FacturacionPanel from "@/components/admin/facturacion/Panel";
import type { CliLite, PedidoLite, ProdLite } from "@/components/admin/facturacion/Mostrador";
import type { Emisor } from "@/components/admin/facturacion/impresion";

export const dynamic = "force-dynamic";
export const metadata = { title: "Facturación — Admin" };

type ProdRow = { id: number; sku: string | null; name: string; price: number; unit: string; brand: string | null; stock: number };
type CliRow = { id: number; name: string; cuit: string | null; iva_cond: number | null; email: string; phone: string | null; city: string | null; address: string | null };
type PedRow = { id: number; user_id: number; status: string; total: number; created_at: string; cliente: string };
type PedItemRow = { order_id: number; product_id: number | null; product_name: string; unit: string | null; unit_price: number; quantity: number };

export default async function FacturacionPage() {
  const session = await requirePanelUser();
  if (!can(session, "facturacion")) redirect(homeFor(session));
  const db = await getDb();

  // Datos reales que alimentan al circuito simulado (sólo lectura):
  // catálogo, clientes y los últimos pedidos del sitio.
  const [fe, prodRows, cliRows, pedRows, pedItemRows, invs, ncs, cfg] = await Promise.all([
    feConfigCheck(),
    db.all<ProdRow>(
      `SELECT id, sku, name, price, unit, brand, stock FROM products
       WHERE active = 1 ORDER BY name COLLATE NOCASE LIMIT 8000`,
    ),
    db.all<CliRow>(
      `SELECT id, name, cuit, iva_cond, email, phone, city, address FROM users
       WHERE role = 'buyer' ORDER BY name COLLATE NOCASE LIMIT 5000`,
    ),
    db.all<PedRow>(
      `SELECT o.id, o.user_id, o.status, o.total, o.created_at, COALESCE(u.name,'Cliente') AS cliente
       FROM orders o LEFT JOIN users u ON u.id = o.user_id
       WHERE o.status != 'cancelado' ORDER BY o.created_at DESC, o.id DESC LIMIT 40`,
    ),
    db.all<PedItemRow>(
      `SELECT oi.order_id, oi.product_id, oi.product_name, oi.unit, oi.unit_price, oi.quantity
       FROM order_items oi
       WHERE oi.order_id IN (SELECT id FROM orders WHERE status != 'cancelado' ORDER BY created_at DESC LIMIT 40)
       ORDER BY oi.id`,
    ),
    db.all<{
      id: number; user_id: number; number: string; total: number; created_at: string; estado: string; cae: string | null;
      cbte_tipo: number | null; anulada_por: number | null; cliente: string; anulada_por_num: string | null;
    }>(
      `SELECT i.id, i.user_id, i.number, i.total, i.created_at, i.estado, i.cae, i.cbte_tipo, i.anulada_por,
              u.name AS cliente,
              (SELECT c.number FROM credit_notes c WHERE c.id = i.anulada_por) AS anulada_por_num
       FROM invoices i JOIN users u ON u.id = i.user_id ORDER BY i.created_at DESC, i.id DESC LIMIT 200`,
    ),
    db.all<{ id: number; user_id: number; number: string; amount: number; created_at: string; cae: string | null; cbte_tipo: number | null; cliente: string }>(
      `SELECT c.id, c.user_id, c.number, c.amount, c.created_at, c.cae, c.cbte_tipo, u.name AS cliente
       FROM credit_notes c JOIN users u ON u.id = c.user_id ORDER BY c.created_at DESC, c.id DESC LIMIT 200`,
    ),
    getArcaConfig(),
  ]);

  const productos: ProdLite[] = prodRows.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    price: Number(p.price) || 0,
    unit: p.unit || "unidad",
    brand: p.brand,
    stock: Number(p.stock) || 0,
  }));

  const clientes: CliLite[] = cliRows.map((c) => ({
    id: c.id,
    name: c.name,
    cuit: c.cuit,
    ivaCond: c.iva_cond,
    email: c.email,
    phone: c.phone,
    city: c.city,
    address: c.address,
  }));

  // los renglones se agrupan por pedido antes de mandarlos al navegador
  const itemsPorPedido = new Map<number, PedidoLite["items"]>();
  for (const it of pedItemRows) {
    const arr = itemsPorPedido.get(it.order_id) ?? [];
    arr.push({
      productId: it.product_id,
      name: it.product_name,
      unit: it.unit,
      price: Number(it.unit_price) || 0,
      qty: Number(it.quantity) || 0,
    });
    itemsPorPedido.set(it.order_id, arr);
  }

  const pedidos: PedidoLite[] = pedRows.map((o) => ({
    id: o.id,
    userId: o.user_id,
    cliente: o.cliente,
    status: o.status,
    total: Number(o.total) || 0,
    createdAt: o.created_at,
    items: itemsPorPedido.get(o.id) ?? [],
  }));

  // Datos del emisor: los de ARCA si ya están cargados; si no, los del local.
  const emisor: Emisor = {
    razon: "DaDi Ferretería",
    cuit: cfg.cuit || "",
    ptoVta: Number(cfg.ptoVta) || 1,
    condIva: cfg.emisorCond === "6" ? 6 : 1,
    direccion: "San Juan 441 · Mattaldi, Córdoba",
    telefono: "(03583) 481-603",
    email: "admin@dadiferreteria.com.ar",
    inicioActividades: "01/03/2018",
  };

  // Historial real (el que ya existía): facturas y notas de crédito de la base.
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
      <AdminPageHeader
        title="Facturación"
        icon={<ReceiptText className="h-6 w-6" />}
        description="Circuito completo del mostrador: cargar productos con el lector, emitir facturas A, B y C, remitos y notas de crédito, e imprimir en ticket o A4. Todo simulado, sin ARCA y sin tocar la base."
        actions={
          <span className={`max-w-full whitespace-normal rounded-full px-3 py-1.5 text-xs font-bold leading-snug ${fe.ready ? "bg-brand-light text-brand-dark" : "bg-yellow/30 text-ink"}`}>
            {fe.ready ? "ARCA conectado ✓" : "Simulación · no se emite a ARCA"}
          </span>
        }
      />

      <FacturacionPanel productos={productos} clientes={clientes} pedidos={pedidos} emisor={emisor} />

      <details className="card p-3">
        <summary className="cursor-pointer text-[13px] font-extrabold text-ink">
          Historial real de la base ({docs.length} comprobante{docs.length === 1 ? "" : "s"})
        </summary>
        <p className="mb-3 mt-1 text-[11.5px] text-gray-500">
          Esto es lo que ya existe en la base y se emitió (o se intentó emitir) de verdad. La simulación de arriba no
          escribe acá.
        </p>
        <FacturacionList docs={docs} />
      </details>
    </div>
  );
}
