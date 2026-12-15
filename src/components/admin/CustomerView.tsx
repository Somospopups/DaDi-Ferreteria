"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Phone,
  MessageCircle,
  Mail,
  MapPin,
  Pencil,
  Check,
  X,
  Loader2,
  Trash2,
  Plus,
  ShoppingBag,
  FileText,
  StickyNote,
  BadgeDollarSign,
  Truck,
  ChevronRight,
  AlertCircle,
  IdCard,
} from "lucide-react";
import { fmtARS, fmtDate, ORDER_STATUS_LABEL, ORDER_STATUS_STYLE, type OrderStatus } from "@/lib/format";
import {
  saveCustomerAction,
  deleteCustomerAction,
  addNoteAction,
  deleteNoteAction,
  addCreditNoteAction,
  deleteCreditNoteAction,
  addDeliveryNoteAction,
  toggleDeliveryNoteAction,
  deleteDeliveryNoteAction,
} from "@/lib/actions/customers";

type Customer = {
  id: number; name: string; email: string; phone: string | null; address: string | null;
  city: string | null; province: string | null; zip: string | null; cuit: string | null; created_at: string;
};
type Order = { id: number; status: string; total: number; items_count: number; payment_method: string | null; delivery_method: string | null; created_at: string; first_item: string | null };
type Note = { id: number; body: string; created_at: string };
type Credit = { id: number; order_id: number | null; number: string; amount: number; reason: string | null; created_at: string };
type Delivery = { id: number; order_id: number | null; number: string; description: string | null; status: string; created_at: string };

function waLink(phone: string | null) {
  if (!phone) return null;
  const d = phone.replace(/\D/g, "");
  if (d.length < 8) return null;
  return `https://wa.me/${d.startsWith("54") ? d : "54" + d}`;
}

export default function CustomerView({
  customer, orders, notes, credits, deliveries,
}: {
  customer: Customer; orders: Order[]; notes: Note[]; credits: Credit[]; deliveries: Delivery[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState("");
  const [okMsg, setOkMsg] = useState("");

  // ---- estado local (para refrescar sin recargar) ----
  const [noteText, setNoteText] = useState("");
  const [creditOpen, setCreditOpen] = useState(false);
  const [creditAmount, setCreditAmount] = useState("");
  const [creditReason, setCreditReason] = useState("");
  const [creditOrder, setCreditOrder] = useState<string>("");
  const [delivOpen, setDelivOpen] = useState(false);
  const [delivDesc, setDelivDesc] = useState("");
  const [delivOrder, setDelivOrder] = useState<string>("");
  const [confirmDel, setConfirmDel] = useState(false);

  const wa = waLink(customer.phone);
  const totalComprado = orders.filter((o) => o.status !== "cancelado").reduce((a, o) => a + o.total, 0);
  const totalNC = credits.reduce((a, c) => a + c.amount, 0);

  function flash(msg: string) {
    setOkMsg(msg);
    window.setTimeout(() => setOkMsg(""), 2200);
  }

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void, msg?: string) {
    setErr("");
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) { setErr(res.error ?? "No se pudo guardar."); return; }
      after?.();
      if (msg) flash(msg);
      router.refresh();
    });
  }

  function saveEdit(formData: FormData) {
    run(
      () =>
        saveCustomerAction({
          id: customer.id,
          name: String(formData.get("name") ?? ""),
          email: String(formData.get("email") ?? ""),
          phone: String(formData.get("phone") ?? ""),
          address: String(formData.get("address") ?? ""),
          city: String(formData.get("city") ?? ""),
          province: String(formData.get("province") ?? ""),
          zip: String(formData.get("zip") ?? ""),
          cuit: String(formData.get("cuit") ?? ""),
        }),
      () => setEditing(false),
      "Datos guardados ✓"
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Link href="/admin/clientes" className="inline-flex items-center gap-1 text-sm font-semibold text-gray-500 hover:text-brand">
        <ArrowLeft className="h-4 w-4" /> Volver a Clientes
      </Link>

      {err && (
        <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {err}
        </p>
      )}
      {okMsg && (
        <p className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-navy px-4 py-2 text-sm font-bold text-yellow shadow-xl">
          {okMsg}
        </p>
      )}

      {/* ============ CABECERA DEL CLIENTE ============ */}
      <section className="card overflow-hidden">
        <div className="banda-dadi h-1.5 w-full" />
        <div className="flex flex-wrap items-start gap-4 p-5">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-navy text-2xl font-black text-yellow">
            {customer.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">{customer.name}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500">
              <span className="inline-flex items-center gap-1.5"><Mail className="h-4 w-4 text-amber" /> {customer.email}</span>
              {customer.phone && <span className="inline-flex items-center gap-1.5"><Phone className="h-4 w-4 text-amber" /> {customer.phone}</span>}
              <span className="text-xs text-gray-400">Cliente desde {fmtDate(customer.created_at)}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {wa && (
              <a href={wa} target="_blank" rel="noreferrer"
                className="btn gap-2 bg-[#25d366] px-4 py-2.5 text-sm font-bold text-white hover:brightness-95">
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            )}
            {customer.phone && (
              <a href={`tel:${customer.phone}`} className="btn gap-2 bg-navy px-4 py-2.5 text-sm font-bold text-yellow hover:bg-black">
                <Phone className="h-4 w-4" /> Llamar
              </a>
            )}
            <a href={`mailto:${customer.email}`} className="btn gap-2 border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 hover:border-amber hover:text-amber">
              <Mail className="h-4 w-4" /> Correo
            </a>
          </div>
        </div>

        {/* métricas */}
        <div className="grid grid-cols-2 gap-px border-t border-gray-100 bg-gray-100 sm:grid-cols-4">
          <div className="bg-white px-4 py-3 text-center">
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Compras</p>
            <p className="text-xl font-extrabold text-gray-900">{orders.length}</p>
          </div>
          <div className="bg-white px-4 py-3 text-center">
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Total comprado</p>
            <p className="text-xl font-extrabold text-brand-dark">{fmtARS(totalComprado)}</p>
          </div>
          <div className="bg-white px-4 py-3 text-center">
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Notas de crédito</p>
            <p className="text-xl font-extrabold text-amber">{fmtARS(totalNC)}</p>
          </div>
          <div className="bg-white px-4 py-3 text-center">
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Anotaciones</p>
            <p className="text-xl font-extrabold text-gray-900">{notes.length}</p>
          </div>
        </div>
      </section>

      {/* ============ DATOS DEL CLIENTE ============ */}
      <section className="card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-extrabold text-gray-900">
            <IdCard className="h-5 w-5 text-amber" /> Datos del cliente
          </h3>
          {!editing ? (
            <button onClick={() => setEditing(true)} className="btn gap-1.5 border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">
              <Pencil className="h-3.5 w-3.5" /> Editar
            </button>
          ) : (
            <div className="flex gap-2">
              <button onClick={() => setEditing(false)} className="btn gap-1 border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-gray-600">
                <X className="h-3.5 w-3.5" /> Cancelar
              </button>
              <button form="editcustomer" type="submit" disabled={pending} className="btn-primary gap-1 px-3 py-1.5 text-xs">
                {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Guardar
              </button>
            </div>
          )}
        </div>

        {!editing ? (
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div><dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Nombre</dt><dd className="font-semibold text-gray-800">{customer.name}</dd></div>
            <div><dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Correo</dt><dd className="font-semibold text-gray-800">{customer.email}</dd></div>
            <div><dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Teléfono / WhatsApp</dt><dd className="font-semibold text-gray-800">{customer.phone || "—"}</dd></div>
            <div><dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">CUIT / CUIL</dt><dd className="font-semibold text-gray-800">{customer.cuit || "—"}</dd></div>
            <div className="sm:col-span-2">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Dirección</dt>
              <dd className="flex items-start gap-1.5 font-semibold text-gray-800">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
                {customer.address || customer.city ? `${customer.address ?? ""}${customer.city ? (customer.address ? ", " : "") + customer.city : ""}${customer.province ? ", " + customer.province : ""}${customer.zip ? " (CP " + customer.zip + ")" : ""}` : "—"}
              </dd>
            </div>
          </dl>
        ) : (
          <form id="editcustomer" action={saveEdit} className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Nombre *</label><input name="name" required defaultValue={customer.name} className="input" /></div>
            <div><label className="label">Correo *</label><input name="email" type="email" required defaultValue={customer.email} className="input" /></div>
            <div><label className="label">Teléfono / WhatsApp</label><input name="phone" type="tel" defaultValue={customer.phone ?? ""} className="input" placeholder="5493514000000" /></div>
            <div><label className="label">CUIT / CUIL</label><input name="cuit" defaultValue={customer.cuit ?? ""} className="input" placeholder="20-12345678-9" /></div>
            <div className="sm:col-span-2"><label className="label">Dirección</label><input name="address" defaultValue={customer.address ?? ""} className="input" placeholder="Calle, número, piso/depto" /></div>
            <div><label className="label">Ciudad</label><input name="city" defaultValue={customer.city ?? ""} className="input" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Provincia</label><input name="province" defaultValue={customer.province ?? ""} className="input" /></div>
              <div><label className="label">Cód. postal</label><input name="zip" defaultValue={customer.zip ?? ""} className="input" /></div>
            </div>
          </form>
        )}

        <div className="mt-4 border-t border-gray-100 pt-3">
          {!confirmDel ? (
            <button onClick={() => setConfirmDel(true)} className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-500 hover:text-rose-700">
              <Trash2 className="h-3.5 w-3.5" /> Eliminar cliente
            </button>
          ) : (
            <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-rose-700">
              ¿Seguro? Solo se puede si no tiene pedidos.
              <button onClick={() => run(() => deleteCustomerAction(customer.id), () => router.push("/admin/clientes"))} className="rounded bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-700">
                Sí, eliminar
              </button>
              <button onClick={() => setConfirmDel(false)} className="rounded border border-gray-300 px-2.5 py-1 font-bold text-gray-600">No</button>
            </p>
          )}
        </div>
      </section>

      {/* ============ COMPRAS ============ */}
      <section className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3.5">
          <ShoppingBag className="h-5 w-5 text-brand" />
          <h3 className="text-base font-extrabold text-gray-900">Compras ({orders.length})</h3>
        </div>
        {orders.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-gray-400">Este cliente todavía no hizo compras.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {orders.map((o) => (
              <Link key={o.id} href={`/admin/orders/${o.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-gray-50/70">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bone text-xs font-black text-gray-700">#{o.id}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-gray-800">{o.first_item ?? "Pedido"}{o.items_count > 1 ? ` +${o.items_count - 1} más` : ""}</span>
                  <span className="block text-xs text-gray-400">
                    {fmtDate(o.created_at)} · {o.payment_method ?? "—"} · {o.delivery_method === "envio" ? "Envío" : "Retiro"}
                  </span>
                </span>
                <span className={`hidden rounded-full px-2.5 py-0.5 text-[11px] font-bold sm:inline ${ORDER_STATUS_STYLE[o.status as OrderStatus] ?? "bg-gray-100 text-gray-600"}`}>
                  {ORDER_STATUS_LABEL[o.status as OrderStatus] ?? o.status}
                </span>
                <span className="text-sm font-extrabold text-gray-900">{fmtARS(o.total)}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" />
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* ============ REMITOS ============ */}
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-5 py-3.5">
          <span className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-amber" />
            <h3 className="text-base font-extrabold text-gray-900">Remitos ({deliveries.length})</h3>
          </span>
          <button onClick={() => setDelivOpen((v) => !v)} className="btn-primary gap-1 px-3 py-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> Nuevo remito
          </button>
        </div>
        {delivOpen && (
          <div className="space-y-2 border-b border-gray-100 bg-bone/60 px-5 py-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_180px]">
              <input value={delivDesc} onChange={(e) => setDelivDesc(e.target.value)} className="input" placeholder="Qué lleva el remito (ej: cemento x 10 bolsas + ladrillos)" />
              <select value={delivOrder} onChange={(e) => setDelivOrder(e.target.value)} className="input">
                <option value="">Pedido (opcional)</option>
                {orders.map((o) => <option key={o.id} value={o.id}>Pedido #{o.id}</option>)}
              </select>
            </div>
            <button
              disabled={pending}
              onClick={() =>
                run(
                  () => addDeliveryNoteAction({ userId: customer.id, orderId: delivOrder ? Number(delivOrder) : null, description: delivDesc }),
                  () => { setDelivDesc(""); setDelivOrder(""); setDelivOpen(false); },
                  "Remito creado ✓"
                )
              }
              className="btn-primary gap-1.5 px-4 py-2 text-sm"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar remito
            </button>
          </div>
        )}
        {deliveries.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-gray-400">Sin remitos por ahora.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {deliveries.map((d) => (
              <div key={d.id} className="flex items-center gap-3 px-5 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bone"><FileText className="h-4 w-4 text-amber" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-gray-800">{d.number} {d.order_id ? `· Pedido #${d.order_id}` : ""}</span>
                  <span className="block truncate text-xs text-gray-500">{d.description ?? "—"} · {fmtDate(d.created_at)}</span>
                </span>
                <button
                  onClick={() => run(() => toggleDeliveryNoteAction(customer.id, d.id, d.status))}
                  title="Cambiar estado"
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${d.status === "entregado" ? "bg-brand-light text-brand-dark" : "bg-yellow/30 text-ink"}`}
                >
                  {d.status === "entregado" ? "✓ Entregado" : "Pendiente"}
                </button>
                <button onClick={() => run(() => deleteDeliveryNoteAction(customer.id, d.id))} title="Eliminar remito" className="rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ============ NOTAS DE CRÉDITO ============ */}
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-5 py-3.5">
          <span className="flex items-center gap-2">
            <BadgeDollarSign className="h-5 w-5 text-amber" />
            <h3 className="text-base font-extrabold text-gray-900">Notas de crédito ({credits.length})</h3>
          </span>
          <button onClick={() => setCreditOpen((v) => !v)} className="btn-primary gap-1 px-3 py-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> Nueva nota de crédito
          </button>
        </div>
        {creditOpen && (
          <div className="space-y-2 border-b border-gray-100 bg-bone/60 px-5 py-3">
            <div className="grid gap-2 sm:grid-cols-[140px_1fr_180px]">
              <input value={creditAmount} onChange={(e) => setCreditAmount(e.target.value)} type="number" min="0" className="input" placeholder="Monto $" />
              <input value={creditReason} onChange={(e) => setCreditReason(e.target.value)} className="input" placeholder="Motivo (ej: devolución de mercadería)" />
              <select value={creditOrder} onChange={(e) => setCreditOrder(e.target.value)} className="input">
                <option value="">Pedido (opcional)</option>
                {orders.map((o) => <option key={o.id} value={o.id}>Pedido #{o.id}</option>)}
              </select>
            </div>
            <button
              disabled={pending}
              onClick={() =>
                run(
                  () => addCreditNoteAction({ userId: customer.id, orderId: creditOrder ? Number(creditOrder) : null, amount: Number(creditAmount), reason: creditReason }),
                  () => { setCreditAmount(""); setCreditReason(""); setCreditOrder(""); setCreditOpen(false); },
                  "Nota de crédito creada ✓"
                )
              }
              className="btn-primary gap-1.5 px-4 py-2 text-sm"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar nota de crédito
            </button>
          </div>
        )}
        {credits.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-gray-400">Sin notas de crédito por ahora.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {credits.map((c) => (
              <div key={c.id} className="flex items-center gap-3 px-5 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bone"><BadgeDollarSign className="h-4 w-4 text-amber" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-gray-800">{c.number} {c.order_id ? `· Pedido #${c.order_id}` : ""}</span>
                  <span className="block truncate text-xs text-gray-500">{c.reason ?? "—"} · {fmtDate(c.created_at)}</span>
                </span>
                <span className="text-sm font-extrabold text-amber">−{fmtARS(c.amount)}</span>
                <button onClick={() => run(() => deleteCreditNoteAction(customer.id, c.id))} title="Eliminar nota" className="rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ============ ANOTACIONES ============ */}
      <section className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3.5">
          <StickyNote className="h-5 w-5 text-amber" />
          <h3 className="text-base font-extrabold text-gray-900">Anotaciones ({notes.length})</h3>
        </div>
        <div className="flex gap-2 border-b border-gray-100 bg-bone/60 px-5 py-3">
          <input
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && noteText.trim().length > 1) {
                run(() => addNoteAction(customer.id, noteText), () => setNoteText(""), "Anotación guardada ✓");
              }
            }}
            className="input flex-1"
            placeholder="Escribí una anotación… (ej: prefiere que lo llamen después de las 18)"
          />
          <button
            disabled={pending || noteText.trim().length < 2}
            onClick={() => run(() => addNoteAction(customer.id, noteText), () => setNoteText(""), "Anotación guardada ✓")}
            className="btn-primary gap-1.5 px-4 py-2 text-sm"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Agregar
          </button>
        </div>
        {notes.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-gray-400">Todavía no hay anotaciones sobre este cliente.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {notes.map((n) => (
              <div key={n.id} className="flex items-start gap-3 px-5 py-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-yellow/30"><StickyNote className="h-4 w-4 text-amber" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block whitespace-pre-wrap text-sm text-gray-800">{n.body}</span>
                  <span className="block text-xs text-gray-400">{fmtDate(n.created_at)}</span>
                </span>
                <button onClick={() => run(() => deleteNoteAction(customer.id, n.id))} title="Eliminar anotación" className="rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
