import { redirect } from "next/navigation";
import { ReceiptText } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { can, homeFor } from "@/lib/panel";
import { getDb } from "@/lib/db";
import { getArcaConfig } from "@/lib/settings";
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
  const [prodRows, cliRows, pedRows, pedItemRows, cfg] = await Promise.all([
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

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Facturación"
        icon={<ReceiptText className="h-6 w-6" />}
        description="Cargá productos con el lector, emití facturas A, B y C, remitos y notas de crédito, e imprimí en ticket o A4."
      />

      <FacturacionPanel productos={productos} clientes={clientes} pedidos={pedidos} emisor={emisor} />

    </div>
  );
}
