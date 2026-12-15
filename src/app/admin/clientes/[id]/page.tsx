import { notFound, redirect } from "next/navigation";
import { requirePanel } from "@/lib/auth";
import { getDb } from "@/lib/db";
import CustomerView from "@/components/admin/CustomerView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ficha de cliente — Admin" };

export type CustomerFull = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  zip: string | null;
  cuit: string | null;
  created_at: string;
};

export type CustomerOrder = {
  id: number;
  status: string;
  total: number;
  items_count: number;
  payment_method: string | null;
  delivery_method: string | null;
  created_at: string;
  first_item: string | null;
};

export type CustomerNote = { id: number; body: string; created_at: string };
export type CustomerCredit = {
  id: number;
  order_id: number | null;
  number: string;
  amount: number;
  reason: string | null;
  created_at: string;
};
export type CustomerDelivery = {
  id: number;
  order_id: number | null;
  number: string;
  description: string | null;
  status: string;
  created_at: string;
};

export default async function AdminClienteDetalle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requirePanel();
  if (session.role !== "admin") redirect("/admin");
  const db = getDb();
  const uid = Number(id);

  const customer = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'buyer'").get(uid) as CustomerFull | undefined;
  if (!customer) notFound();

  const orders = db
    .prepare(
      `SELECT o.id, o.status, o.total, o.payment_method, o.delivery_method, o.created_at,
              (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS items_count,
              (SELECT oi.product_name FROM order_items oi WHERE oi.order_id = o.id LIMIT 1) AS first_item
       FROM orders o WHERE o.user_id = ? ORDER BY o.created_at DESC, o.id DESC`
    )
    .all(uid) as CustomerOrder[];

  const notes = db.prepare("SELECT id, body, created_at FROM customer_notes WHERE user_id = ? ORDER BY id DESC").all(uid) as CustomerNote[];
  const credits = db
    .prepare("SELECT id, order_id, number, amount, reason, created_at FROM credit_notes WHERE user_id = ? ORDER BY id DESC")
    .all(uid) as CustomerCredit[];
  const deliveries = db
    .prepare("SELECT id, order_id, number, description, status, created_at FROM delivery_notes WHERE user_id = ? ORDER BY id DESC")
    .all(uid) as CustomerDelivery[];

  return (
    <CustomerView
      customer={customer}
      orders={orders}
      notes={notes}
      credits={credits}
      deliveries={deliveries}
    />
  );
}
