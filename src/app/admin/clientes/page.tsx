import Link from "next/link";
import { redirect } from "next/navigation";
import { Users, UserPlus, Phone, ChevronRight, ShoppingBag, MessageCircle } from "lucide-react";
import { requirePanel } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { fmtARS } from "@/lib/format";
import NewCustomerButton from "@/components/admin/NewCustomerButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clientes — Admin" };

type Row = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  city: string | null;
  created_at: string;
  orders_count: number;
  orders_total: number;
  last_order: string | null;
  notes_count: number;
};

function waLink(phone: string | null) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return null;
  const full = digits.startsWith("54") ? digits : "54" + digits;
  return `https://wa.me/${full}`;
}

export default async function AdminClientesPage() {
  const session = await requirePanel();
  if (session.role !== "admin") redirect("/admin");
  const db = getDb();

  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.city, u.created_at,
              (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders_count,
              COALESCE((SELECT SUM(o.total) FROM orders o WHERE o.user_id = u.id AND o.status != 'cancelado'),0) AS orders_total,
              (SELECT MAX(o.created_at) FROM orders o WHERE o.user_id = u.id) AS last_order,
              (SELECT COUNT(*) FROM customer_notes n WHERE n.user_id = u.id) AS notes_count
       FROM users u WHERE u.role = 'buyer' ORDER BY u.name COLLATE NOCASE`
    )
    .all() as Row[];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-gray-900">
            <Users className="h-6 w-6 text-brand" /> Clientes
          </h2>
          <p className="text-sm text-gray-500">
            Todo sobre cada cliente en una sola pantalla: datos, compras, remitos, notas de crédito y anotaciones.
          </p>
        </div>
        <NewCustomerButton />
      </div>

      {rows.length === 0 ? (
        <div className="card flex flex-col items-center py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-yellow/25 text-ink">
            <UserPlus className="h-7 w-7" />
          </span>
          <p className="mt-3 text-lg font-bold text-gray-800">Todavía no hay clientes</p>
          <p className="mt-1 max-w-sm text-sm text-gray-500">
            Creá el primer cliente con el botón de arriba, o esperá a que se registren desde la tienda.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => {
            const wa = waLink(c.phone);
            return (
              <div key={c.id} className="card flex flex-col p-4 transition hover:border-yellow hover:shadow-md">
                <Link href={`/admin/clientes/${c.id}`} className="group flex items-start gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-navy text-lg font-black text-yellow">
                    {c.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-bold text-gray-900 group-hover:text-amber">{c.name}</span>
                    <span className="block truncate text-xs text-gray-500">{c.email}</span>
                    {c.city && <span className="block truncate text-xs text-gray-400">📍 {c.city}</span>}
                  </span>
                  <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-gray-300 group-hover:text-amber" />
                </Link>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-bone p-2.5 text-center">
                  <div>
                    <p className="flex items-center justify-center gap-1 text-[11px] font-bold uppercase tracking-wide text-gray-400">
                      <ShoppingBag className="h-3 w-3" /> Compras
                    </p>
                    <p className="text-sm font-extrabold text-gray-800">{c.orders_count}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Total</p>
                    <p className="text-sm font-extrabold text-gray-800">{fmtARS(c.orders_total)}</p>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <Link href={`/admin/clientes/${c.id}`} className="btn-primary flex-1 justify-center py-2 text-sm">
                    Abrir ficha
                  </Link>
                  {wa && (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noreferrer"
                      title="Escribir por WhatsApp"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white transition hover:brightness-95"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </a>
                  )}
                  {c.phone && (
                    <a
                      href={`tel:${c.phone}`}
                      title={`Llamar al ${c.phone}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy text-yellow transition hover:bg-black"
                    >
                      <Phone className="h-4 w-4" />
                    </a>
                  )}
                </div>
                {c.notes_count > 0 && (
                  <p className="mt-2 text-center text-[11px] font-semibold text-amber">
                    📝 {c.notes_count} anotaci{c.notes_count === 1 ? "ón" : "ones"}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
