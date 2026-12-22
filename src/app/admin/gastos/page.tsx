import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDownToLine, CalendarDays, FileText, Receipt, WalletCards } from "lucide-react";
import { requirePanelUser } from "@/lib/auth";
import { can, homeFor } from "@/lib/panel";
import { getDb } from "@/lib/db";
import { fmtARS, fmtDate } from "@/lib/format";
import ExpenseReportForm from "@/components/admin/ExpenseReportForm";
import ExpenseReviewForm from "@/components/admin/ExpenseReviewForm";
import type { ExpenseStatus } from "@/lib/actions/expenses";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rendición de gastos — Admin" };

type ExpenseRow = {
  id: number; user_id: number; user_name: string; expense_date: string; concept: string;
  category: string; amount: number; payment_method: string; vendor_name: string | null;
  area: string | null; fiscal_type: string | null; fiscal_number: string | null;
  vendor_cuit: string | null; notes: string | null; receipt_name: string | null;
  status: ExpenseStatus; admin_note: string | null; created_at: string;
};

const STATUS: Record<ExpenseStatus, { label: string; style: string }> = {
  pendiente: { label: "Pendiente", style: "bg-yellow/30 text-ink" },
  aprobado: { label: "Aprobado", style: "bg-brand-light text-brand-dark" },
  rechazado: { label: "Rechazado", style: "bg-rose-50 text-rose-700" },
  reintegrado: { label: "Reintegrado", style: "bg-navy/10 text-navy" },
};
const FILTERS: { key: string; label: string }[] = [
  { key: "", label: "Todas" }, { key: "pendiente", label: "Pendientes" },
  { key: "aprobado", label: "Aprobadas" }, { key: "rechazado", label: "Rechazadas" }, { key: "reintegrado", label: "Reintegradas" },
];

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const user = await requirePanelUser();
  if (!can(user, "gastos")) redirect(homeFor(user));
  const sp = await searchParams;
  const requestedStatus = FILTERS.some((f) => f.key === sp.estado) ? (sp.estado ?? "") : "";
  const db = await getDb();
  const conditions: string[] = [];
  const params: (string | number)[] = [];
  if (!user.owner) { conditions.push("e.user_id = ?"); params.push(user.uid); }
  if (requestedStatus) { conditions.push("e.status = ?"); params.push(requestedStatus); }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = await db.all(
    `SELECT e.id, e.user_id, u.name AS user_name, e.expense_date, e.concept, e.category, e.amount,
            e.payment_method, e.vendor_name, e.area, e.fiscal_type, e.fiscal_number, e.vendor_cuit,
            e.notes, e.receipt_name, e.status, e.admin_note, e.created_at
     FROM expense_reports e JOIN users u ON u.id = e.user_id ${where}
     ORDER BY CASE e.status WHEN 'pendiente' THEN 0 WHEN 'aprobado' THEN 1 ELSE 2 END,
              e.expense_date DESC, e.id DESC LIMIT 300`,
    ...params
  ) as ExpenseRow[];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const pendingCount = rows.filter((r) => r.status === "pendiente").length;
  const amountShown = rows.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Rendición de gastos"
        icon={<WalletCards className="h-6 w-6" />}
        description={user.owner ? "Administrá las rendiciones del equipo: revisá comprobantes, aprobá, rechazá y registrá reintegros." : "Cargá tus gastos y consultá el estado de cada rendición."}
        actions={user.owner ? <span className="rounded-full bg-yellow/30 px-3 py-1.5 text-xs font-bold text-ink">{pendingCount} pendiente{pendingCount === 1 ? "" : "s"} en esta vista</span> : undefined}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card flex items-center gap-3 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-light text-brand"><Receipt className="h-5 w-5" /></span><div><p className="text-xl font-extrabold text-gray-900">{rows.length}</p><p className="text-xs font-semibold text-gray-500">Rendiciones en la vista</p></div></div>
        <div className="card flex items-center gap-3 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-yellow/30 text-ink"><CalendarDays className="h-5 w-5" /></span><div><p className="text-xl font-extrabold text-gray-900">{pendingCount}</p><p className="text-xs font-semibold text-gray-500">Pendientes</p></div></div>
        <div className="card flex items-center gap-3 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy/10 text-navy"><WalletCards className="h-5 w-5" /></span><div><p className="text-xl font-extrabold text-gray-900">{fmtARS(amountShown)}</p><p className="text-xs font-semibold text-gray-500">Importe mostrado</p></div></div>
      </div>

      <details className="card overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-bold text-gray-900 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-brand" />
            Cargar una rendición
          </span>
          <span className="text-xs font-semibold text-gray-500">Abrir / cerrar</span>
        </summary>
        <div className="border-t border-gray-100 px-5 py-5">
          <ExpenseReportForm initialDate={today} />
        </div>
      </details>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="text-lg font-extrabold text-gray-900">{user.owner ? "Rendiciones del equipo" : "Mis rendiciones"}</h3><p className="text-xs text-gray-500">Se muestran hasta 300 registros, del más reciente al más antiguo.</p></div>
          {user.owner && <div className="flex flex-wrap gap-1.5">{FILTERS.map((filter) => <Link key={filter.key || "todas"} href={filter.key ? `/admin/gastos?estado=${filter.key}` : "/admin/gastos"} className={`rounded-lg px-3 py-2 text-xs font-bold ${requestedStatus === filter.key ? "bg-navy text-white" : "bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50"}`}>{filter.label}</Link>)}</div>}
        </div>

        {rows.length === 0 ? (
          <div className="card px-5 py-12 text-center"><FileText className="mx-auto h-8 w-8 text-gray-300" /><p className="mt-3 font-semibold text-gray-700">Todavía no hay rendiciones{requestedStatus ? " con este estado" : ""}.</p><p className="mt-1 text-sm text-gray-500">Las nuevas rendiciones que envíes aparecerán acá.</p></div>
        ) : (
          <div className="space-y-3">
            {rows.map((expense) => (
              <article key={expense.id} className="card overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><h4 className="font-extrabold text-gray-900">{expense.concept}</h4><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS[expense.status].style}`}>{STATUS[expense.status].label}</span></div>
                    <p className="mt-1 text-xs text-gray-500">Rendición #{expense.id} · {fmtDate(expense.expense_date)} · {expense.category}{user.owner ? ` · ${expense.user_name}` : ""}</p>
                  </div>
                  <p className="text-xl font-extrabold text-gray-900">{fmtARS(expense.amount)}</p>
                </div>
                <div className="grid gap-x-5 gap-y-3 px-5 py-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div><span className="block text-[11px] font-bold uppercase tracking-wide text-gray-400">Medio de pago</span><span className="font-semibold text-gray-700">{expense.payment_method}</span></div>
                  <div><span className="block text-[11px] font-bold uppercase tracking-wide text-gray-400">Proveedor</span><span className="font-semibold text-gray-700">{expense.vendor_name || "—"}</span></div>
                  <div><span className="block text-[11px] font-bold uppercase tracking-wide text-gray-400">Sucursal / área</span><span className="font-semibold text-gray-700">{expense.area || "—"}</span></div>
                  <div><span className="block text-[11px] font-bold uppercase tracking-wide text-gray-400">Comprobante fiscal</span><span className="font-semibold text-gray-700">{expense.fiscal_type || expense.fiscal_number ? [expense.fiscal_type, expense.fiscal_number].filter(Boolean).join(" · ") : "—"}{expense.vendor_cuit ? ` · CUIT ${expense.vendor_cuit}` : ""}</span></div>
                </div>
                {(expense.notes || expense.admin_note) && <div className="space-y-2 px-5 pb-4 text-sm"><p className="text-gray-600">{expense.notes && <><b>Detalle:</b> {expense.notes}</>}</p>{expense.admin_note && <p className="rounded-lg bg-gray-50 p-3 text-gray-700"><b>Nota del administrador:</b> {expense.admin_note}</p>}</div>}
                <div className="flex flex-wrap items-end justify-between gap-3 border-t border-gray-100 bg-gray-50/60 px-5 py-3">
                  <div className="text-xs text-gray-400">Enviada {fmtDate(expense.created_at)}</div>
                  <div className="flex flex-wrap items-center gap-3">
                    {expense.receipt_name && <Link href={`/admin/gastos/${expense.id}/comprobante`} target="_blank" className="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline"><ArrowDownToLine className="h-4 w-4" /> Ver comprobante</Link>}
                    {user.owner && <ExpenseReviewForm id={expense.id} status={expense.status} />}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
