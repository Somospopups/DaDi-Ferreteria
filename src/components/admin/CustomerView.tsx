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
  Sparkles,
  Wallet,
  ReceiptText,
  Printer,
} from "lucide-react";
import { fmtARS, fmtDate, ORDER_STATUS_LABEL, ORDER_STATUS_STYLE, type OrderStatus } from "@/lib/format";
import { formatCuit, cuitDigits } from "@/lib/cuit";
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
  setOrderPaidAction,
  lookupCuitAction,
  createInvoiceAction,
  deleteInvoiceAction,
  emitInvoiceAction,
} from "@/lib/actions/customers";
import { CONDICION_IVA_OPTIONS } from "@/lib/arca-fe-types";

type Customer = {
  id: number; name: string; email: string; phone: string | null; address: string | null;
  city: string | null; province: string | null; zip: string | null; cuit: string | null; iva_cond: number | null; created_at: string;
};
type Order = { id: number; status: string; total: number; items_count: number; payment_method: string | null; delivery_method: string | null; created_at: string; first_item: string | null; paid: number };
type Note = { id: number; body: string; created_at: string };
type Credit = { id: number; order_id: number | null; number: string; amount: number; reason: string | null; created_at: string; cae: string | null };
type Delivery = { id: number; order_id: number | null; number: string; description: string | null; status: string; created_at: string; amount: number | null; invoice_id: number | null };
type Invoice = {
  id: number; number: string; total: number; created_at: string;
  items: { remito_number: string | null; description: string | null; amount: number }[];
  estado: string; cae: string | null; cae_vto: string | null; cbte_tipo: number | null; cbte_nro: number | null; pto_vta: number | null;
};

type EditData = { name: string; email: string; phone: string; cuit: string; address: string; city: string; province: string; zip: string; ivaCond: string };

const LETRA: Record<number, string> = { 1: "A", 6: "B", 11: "C" };

function waDigits(phone: string | null) {
  if (!phone) return null;
  const d = phone.replace(/\D/g, "");
  if (d.length < 8) return null;
  return d.startsWith("54") ? d : "54" + d;
}
function waLink(phone: string | null) {
  const d = waDigits(phone);
  return d ? `https://wa.me/${d}` : null;
}

export default function CustomerView({
  customer, orders, notes, credits, deliveries, invoices,
}: {
  customer: Customer; orders: Order[]; notes: Note[]; credits: Credit[]; deliveries: Delivery[]; invoices: Invoice[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState<EditData>({ name: "", email: "", phone: "", cuit: "", address: "", city: "", province: "", zip: "", ivaCond: "5" });
  const [emitBusy, setEmitBusy] = useState<number | null>(null);
  const [arcaBusy, setArcaBusy] = useState(false);
  const [arcaMsg, setArcaMsg] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);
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
  const [delivAmount, setDelivAmount] = useState("");
  const [delivOrder, setDelivOrder] = useState<string>("");
  const [confirmDel, setConfirmDel] = useState(false);
  const [sel, setSel] = useState<number[]>([]);
  const [confirmInv, setConfirmInv] = useState<number | null>(null);

  const wa = waLink(customer.phone);
  const totalComprado = orders.filter((o) => o.status !== "cancelado").reduce((a, o) => a + o.total, 0);
  const totalNC = credits.reduce((a, c) => a + c.amount, 0);
  const unpaid = orders.filter((o) => o.status !== "cancelado" && !o.paid);
  const debt = unpaid.reduce((a, o) => a + o.total, 0);

  const invoiceById = new Map(invoices.map((i) => [i.id, i]));
  const selectable = deliveries.filter((d) => !d.invoice_id && d.amount !== null && d.amount > 0);
  const selDeliveries = deliveries.filter((d) => sel.includes(d.id));
  const selTotal = selDeliveries.reduce((a, d) => a + (d.amount ?? 0), 0);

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

  // ---- datos del cliente ----
  function startEdit() {
    setEditData({
      name: customer.name, email: customer.email, phone: customer.phone ?? "",
      cuit: customer.cuit ?? "", address: customer.address ?? "", city: customer.city ?? "",
      province: customer.province ?? "", zip: customer.zip ?? "",
      ivaCond: String(customer.iva_cond ?? 5),
    });
    setArcaMsg(null);
    setEditing(true);
  }
  function saveEdit() {
    run(
      () => saveCustomerAction({ id: customer.id, ...editData, ivaCond: Number(editData.ivaCond) }),
      () => setEditing(false),
      "Datos guardados ✓"
    );
  }
  function emitir(inv: Invoice) {
    setErr("");
    setEmitBusy(inv.id);
    startTransition(async () => {
      const res = await emitInvoiceAction(customer.id, inv.id);
      setEmitBusy(null);
      if (!res.ok) {
        setErr(`${res.error}${res.detalle && res.detalle.length ? " — " + res.detalle.join(" · ") : ""}`);
        return;
      }
      flash(`Factura emitida ✓ CAE ${res.cae}`);
      router.push(`/admin/clientes/${customer.id}/facturas/${inv.id}`);
      router.refresh();
    });
  }
  async function lookupArca() {
    setArcaMsg(null);
    setArcaBusy(true);
    try {
      const res = await lookupCuitAction(editData.cuit);
      if (!res.ok) { setArcaMsg({ tone: "err", text: res.error }); return; }
      if (!res.found) { setArcaMsg({ tone: "warn", text: res.error }); return; }
      const p = res.person;
      setEditData((d) => ({
        ...d,
        cuit: formatCuit(p.cuit),
        name: p.name || d.name,
        address: p.address ?? d.address,
        city: p.city ?? d.city,
        province: p.province ?? d.province,
        zip: p.zip ?? d.zip,
        ivaCond: p.condicionIva && [1, 4, 5, 6, 7].includes(p.condicionIva) ? String(p.condicionIva) : d.ivaCond,
      }));
      setArcaMsg({
        tone: "ok",
        text: `✓ Datos traídos de ARCA: ${p.name}${p.condicion ? " · " + p.condicion : ""}. Revisá y tocá Guardar.`,
      });
    } catch {
      setArcaMsg({ tone: "err", text: "No se pudo consultar ARCA. Probá de nuevo." });
    } finally {
      setArcaBusy(false);
    }
  }

  // ---- remitos ----
  function toggleSel(id: number) {
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }
  function crearFactura() {
    if (sel.length === 0) return;
    setErr("");
    startTransition(async () => {
      const res = await createInvoiceAction({ userId: customer.id, deliveryIds: sel });
      if (!res.ok) { setErr(res.error ?? "No se pudo crear la factura."); return; }
      setSel([]);
      flash("Factura creada ✓");
      if (res.id) router.push(`/admin/clientes/${customer.id}/facturas/${res.id}`);
      router.refresh();
    });
  }

  function remitoWaLink(d: Delivery) {
    const base = waLink(customer.phone);
    if (!base) return null;
    const first = customer.name.split(" ")[0];
    const lines = [
      `Hola ${first}! Te paso el remito ${d.number} de DA-DI Ferretería.`,
      "",
      d.description ?? "",
      d.amount ? `Monto: ${fmtARS(d.amount)}` : "",
      `Fecha: ${fmtDate(d.created_at)}`,
      "",
      "Cualquier duda, escribinos. — DA-DI Ferretería, San Juan 441, Mattaldi.",
    ].filter((l) => l !== "");
    return `${base}?text=${encodeURIComponent(lines.join("\n"))}`;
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
            <h2 className="flex flex-wrap items-center gap-2 text-2xl font-extrabold tracking-tight text-gray-900">
              {customer.name}
              {debt > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-black text-rose-700">
                  <Wallet className="h-3.5 w-3.5" /> Debe {fmtARS(debt)}
                </span>
              )}
            </h2>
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
            <button onClick={startEdit} className="btn gap-1.5 border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">
              <Pencil className="h-3.5 w-3.5" /> Editar
            </button>
          ) : (
            <div className="flex gap-2">
              <button onClick={() => { setEditing(false); setArcaMsg(null); }} className="btn gap-1 border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-gray-600">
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
            <div><dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Condición frente al IVA</dt><dd className="font-semibold text-gray-800">{CONDICION_IVA_OPTIONS.find((o) => o.value === (customer.iva_cond ?? 5))?.label ?? "Consumidor Final"}</dd></div>
            <div className="sm:col-span-2">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Dirección</dt>
              <dd className="flex items-start gap-1.5 font-semibold text-gray-800">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
                {customer.address || customer.city ? `${customer.address ?? ""}${customer.city ? (customer.address ? ", " : "") + customer.city : ""}${customer.province ? ", " + customer.province : ""}${customer.zip ? " (CP " + customer.zip + ")" : ""}` : "—"}
              </dd>
            </div>
          </dl>
        ) : (
          <form
            id="editcustomer"
            onSubmit={(e) => { e.preventDefault(); saveEdit(); }}
            className="grid gap-3 sm:grid-cols-2"
          >
            <div><label className="label">Nombre *</label><input value={editData.name} onChange={(e) => setEditData((d) => ({ ...d, name: e.target.value }))} required className="input" /></div>
            <div><label className="label">Correo *</label><input value={editData.email} onChange={(e) => setEditData((d) => ({ ...d, email: e.target.value }))} type="email" required className="input" /></div>
            <div><label className="label">Teléfono / WhatsApp</label><input value={editData.phone} onChange={(e) => setEditData((d) => ({ ...d, phone: e.target.value }))} type="tel" className="input" placeholder="5493514000000" /></div>
            <div>
              <label className="label">CUIT / CUIL</label>
              <div className="flex gap-2">
                <input
                  value={editData.cuit}
                  onChange={(e) => setEditData((d) => ({ ...d, cuit: e.target.value }))}
                  className="input"
                  placeholder="20-12345678-9"
                  onBlur={(e) => {
                    const digits = cuitDigits(e.target.value);
                    if (digits.length === 11) setEditData((d) => ({ ...d, cuit: formatCuit(digits) }));
                  }}
                />
                <button
                  type="button"
                  onClick={lookupArca}
                  disabled={arcaBusy || cuitDigits(editData.cuit).length !== 11}
                  title="Traer nombre y domicilio desde ARCA"
                  className="btn shrink-0 gap-1.5 border border-amber/40 bg-yellow/20 px-3 py-2 text-xs font-bold text-ink hover:bg-yellow/40"
                >
                  {arcaBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-amber" />}
                  Buscar en ARCA
                </button>
              </div>
              {arcaMsg && (
                <p className={`mt-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                  arcaMsg.tone === "ok" ? "bg-brand-light text-brand-dark" : arcaMsg.tone === "warn" ? "bg-yellow/25 text-ink" : "bg-rose-50 text-rose-700"
                }`}>
                  {arcaMsg.text}
                </p>
              )}
            </div>
            <div className="sm:col-span-2"><label className="label">Dirección</label><input value={editData.address} onChange={(e) => setEditData((d) => ({ ...d, address: e.target.value }))} className="input" placeholder="Calle, número, piso/depto" /></div>
            <div><label className="label">Ciudad</label><input value={editData.city} onChange={(e) => setEditData((d) => ({ ...d, city: e.target.value }))} className="input" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Provincia</label><input value={editData.province} onChange={(e) => setEditData((d) => ({ ...d, province: e.target.value }))} className="input" /></div>
              <div><label className="label">Cód. postal</label><input value={editData.zip} onChange={(e) => setEditData((d) => ({ ...d, zip: e.target.value }))} className="input" /></div>
            </div>
            <div className="sm:col-span-2">
              <label className="label">Condición frente al IVA (para facturar en ARCA)</label>
              <select value={editData.ivaCond} onChange={(e) => setEditData((d) => ({ ...d, ivaCond: e.target.value }))} className="input">
                {CONDICION_IVA_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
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
          {debt > 0 && (
            <span className="ml-auto rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
              {unpaid.length} sin cobrar · {fmtARS(debt)}
            </span>
          )}
        </div>
        {orders.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-gray-400">Este cliente todavía no hizo compras.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {orders.map((o) => {
              const cancelado = o.status === "cancelado";
              return (
                <div key={o.id} className="flex flex-wrap items-center gap-2 px-5 py-3 transition hover:bg-gray-50/70 sm:flex-nowrap">
                  <Link href={`/admin/orders/${o.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bone text-xs font-black text-gray-700">#{o.id}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-gray-800">{o.first_item ?? "Pedido"}{o.items_count > 1 ? ` +${o.items_count - 1} más` : ""}</span>
                      <span className="block text-xs text-gray-400">
                        {fmtDate(o.created_at)} · {o.payment_method ?? "—"} · {o.delivery_method === "envio" ? "Envío" : "Retiro"}
                      </span>
                    </span>
                    <span className={`hidden rounded-full px-2.5 py-0.5 text-[11px] font-bold md:inline ${ORDER_STATUS_STYLE[o.status as OrderStatus] ?? "bg-gray-100 text-gray-600"}`}>
                      {ORDER_STATUS_LABEL[o.status as OrderStatus] ?? o.status}
                    </span>
                    <span className="text-sm font-extrabold text-gray-900">{fmtARS(o.total)}</span>
                  </Link>
                  {!cancelado && (
                    <button
                      onClick={() => run(() => setOrderPaidAction(customer.id, o.id, !o.paid))}
                      title={o.paid ? "Marcar como sin cobrar" : "Marcar como cobrado"}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        o.paid
                          ? "bg-brand-light text-brand-dark hover:bg-rose-50 hover:text-rose-600"
                          : "bg-rose-100 text-rose-700 hover:bg-brand-light hover:text-brand-dark"
                      }`}
                    >
                      {o.paid ? <Check className="h-3 w-3" /> : <Wallet className="h-3 w-3" />}
                      {o.paid ? "Cobrado" : "Sin cobrar"}
                    </button>
                  )}
                  <Link href={`/admin/orders/${o.id}`} className="shrink-0 rounded p-1 text-gray-300 hover:text-amber" title="Ver pedido">
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </div>
              );
            })}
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
            <div className="grid gap-2 sm:grid-cols-[1fr_130px_170px]">
              <input value={delivDesc} onChange={(e) => setDelivDesc(e.target.value)} className="input" placeholder="Qué lleva el remito (ej: cemento x 10 bolsas + ladrillos)" />
              <input value={delivAmount} onChange={(e) => setDelivAmount(e.target.value)} type="number" min="0" className="input" placeholder="Monto $" />
              <select value={delivOrder} onChange={(e) => setDelivOrder(e.target.value)} className="input">
                <option value="">Pedido (opcional)</option>
                {orders.map((o) => <option key={o.id} value={o.id}>Pedido #{o.id}</option>)}
              </select>
            </div>
            <button
              disabled={pending}
              onClick={() =>
                run(
                  () => addDeliveryNoteAction({
                    userId: customer.id,
                    orderId: delivOrder ? Number(delivOrder) : null,
                    description: delivDesc,
                    amount: delivAmount === "" ? null : Number(delivAmount),
                  }),
                  () => { setDelivDesc(""); setDelivAmount(""); setDelivOrder(""); setDelivOpen(false); },
                  "Remito creado ✓"
                )
              }
              className="btn-primary gap-1.5 px-4 py-2 text-sm"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar remito
            </button>
          </div>
        )}

        {/* barra de facturación cuando hay remitos tildados */}
        {sel.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 bg-yellow/20 px-5 py-2.5">
            <span className="text-sm font-bold text-ink">
              {sel.length} remito{sel.length > 1 ? "s" : ""} elegido{sel.length > 1 ? "s" : ""} · {fmtARS(selTotal)}
            </span>
            <button onClick={crearFactura} disabled={pending} className="btn-primary ml-auto gap-1.5 px-4 py-2 text-sm">
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ReceiptText className="h-4 w-4" />} Crear factura con los seleccionados
            </button>
            <button onClick={() => setSel([])} className="text-xs font-bold text-gray-500 hover:text-gray-800">Cancelar</button>
          </div>
        )}

        {deliveries.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-gray-400">Sin remitos por ahora.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {deliveries.map((d) => {
              const canSelect = selectable.some((x) => x.id === d.id);
              const inv = d.invoice_id ? invoiceById.get(d.invoice_id) : null;
              const waR = remitoWaLink(d);
              return (
                <div key={d.id} className="flex flex-wrap items-center gap-2 px-5 py-3 sm:flex-nowrap">
                  {canSelect ? (
                    <input
                      type="checkbox"
                      checked={sel.includes(d.id)}
                      onChange={() => toggleSel(d.id)}
                      title="Elegir para facturar"
                      className="h-5 w-5 shrink-0 cursor-pointer accent-amber"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bone"><FileText className="h-4 w-4 text-amber" /></span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-gray-800">
                      {d.number} {d.order_id ? `· Pedido #${d.order_id}` : ""}
                      {d.amount ? <span className="ml-2 text-amber">{fmtARS(d.amount)}</span> : <span className="ml-2 text-xs font-semibold text-gray-400">sin monto</span>}
                    </span>
                    <span className="block truncate text-xs text-gray-500">
                      {d.description ?? "—"} · {fmtDate(d.created_at)}
                      {inv && (
                        <Link href={`/admin/clientes/${customer.id}/facturas/${inv.id}`} className="ml-2 inline-flex items-center gap-1 rounded-full bg-brand-light px-2 py-0.5 text-[10px] font-bold text-brand-dark hover:underline">
                          <ReceiptText className="h-3 w-3" /> en {inv.number}
                        </Link>
                      )}
                    </span>
                  </span>
                  {waR && (
                    <a href={waR} target="_blank" rel="noreferrer" title="Enviar el remito por WhatsApp"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white transition hover:brightness-95">
                      <MessageCircle className="h-4 w-4" />
                    </a>
                  )}
                  <button
                    onClick={() => run(() => toggleDeliveryNoteAction(customer.id, d.id, d.status))}
                    title="Cambiar estado"
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${d.status === "entregado" ? "bg-brand-light text-brand-dark" : "bg-yellow/30 text-ink"}`}
                  >
                    {d.status === "entregado" ? "✓ Entregado" : "Pendiente"}
                  </button>
                  <button onClick={() => { setSel((s) => s.filter((x) => x !== d.id)); run(() => deleteDeliveryNoteAction(customer.id, d.id)); }} title="Eliminar remito" className="rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        {deliveries.length > 0 && (
          <p className="border-t border-gray-100 bg-bone/50 px-5 py-2 text-[11px] text-gray-400">
            Tildá los remitos con monto y tocá «Crear factura» para agruparlos en una sola factura (F-0001-000X).
          </p>
        )}
      </section>

      {/* ============ FACTURAS ============ */}
      <section className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3.5">
          <ReceiptText className="h-5 w-5 text-amber" />
          <h3 className="text-base font-extrabold text-gray-900">Facturas ({invoices.length})</h3>
        </div>
        {invoices.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-gray-400">
            Todavía no hay facturas. Tildá uno o más remitos arriba y creá una factura que los agrupe.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {invoices.map((inv) => {
              const emitida = inv.estado === "emitida";
              const letra = inv.cbte_tipo ? LETRA[inv.cbte_tipo] ?? "" : "";
              return (
                <div key={inv.id} className="flex flex-wrap items-center gap-3 px-5 py-3 sm:flex-nowrap">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${emitida ? "bg-brand-light" : "bg-yellow/30"}`}>
                    {emitida ? <Check className="h-4 w-4 text-brand-dark" /> : <ReceiptText className="h-4 w-4 text-amber" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-gray-800">
                      {inv.number}
                      {emitida && letra && (
                        <span className="ml-2 rounded bg-brand-light px-1.5 py-0.5 text-[10px] font-black text-brand-dark">
                          Factura {letra} · {String(inv.pto_vta ?? 0).padStart(4, "0")}-{String(inv.cbte_nro ?? 0).padStart(8, "0")}
                        </span>
                      )}
                      <span className="ml-1 text-amber">{fmtARS(inv.total)}</span>
                    </span>
                    <span className="block truncate text-xs text-gray-500">
                      {fmtDate(inv.created_at)} · {inv.items.length} remito{inv.items.length > 1 ? "s" : ""}: {inv.items.map((it) => it.remito_number).filter(Boolean).join(", ")}
                    </span>
                    {emitida && (
                      <span className="mt-0.5 block truncate text-xs font-semibold text-brand-dark">
                        CAE {inv.cae}{inv.cae_vto ? ` · vence ${fmtDate(inv.cae_vto)}` : ""}
                      </span>
                    )}
                  </span>
                  {!emitida && (
                    <button
                      onClick={() => emitir(inv)}
                      disabled={emitBusy === inv.id || pending}
                      title="Emitir la factura electrónica en ARCA (CAE + QR)"
                      className="btn-primary shrink-0 gap-1.5 px-3 py-1.5 text-xs"
                    >
                      {emitBusy === inv.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ReceiptText className="h-3.5 w-3.5" />}
                      Emitir en ARCA
                    </button>
                  )}
                  <Link href={`/admin/clientes/${customer.id}/facturas/${inv.id}`} className="btn shrink-0 gap-1.5 border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">
                    <Printer className="h-3.5 w-3.5" /> Ver / Imprimir
                  </Link>
                  {!emitida && (
                    confirmInv === inv.id ? (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-rose-700">
                        ¿Eliminar?
                        <button onClick={() => { setConfirmInv(null); run(() => deleteInvoiceAction(customer.id, inv.id)); }} className="rounded bg-rose-600 px-2 py-1 text-white hover:bg-rose-700">Sí</button>
                        <button onClick={() => setConfirmInv(null)} className="rounded border border-gray-300 px-2 py-1 text-gray-600">No</button>
                      </span>
                    ) : (
                      <button onClick={() => setConfirmInv(inv.id)} title="Eliminar factura (los remitos se liberan)" className="rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
        <p className="border-t border-gray-100 bg-bone/50 px-5 py-2 text-[11px] text-gray-400">
          «Emitir en ARCA» pide el CAE a ARCA (factura electrónica real con QR). Una factura emitida no se puede eliminar.
        </p>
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
                  <span className="block text-sm font-bold text-gray-800">
                    {c.number} {c.order_id ? `· Pedido #${c.order_id}` : ""}
                    {c.cae && (
                      <Link href={`/admin/clientes/${customer.id}/notas-credito/${c.id}`} className="ml-2 inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:underline">
                        NC electrónica · ver comprobante
                      </Link>
                    )}
                  </span>
                  <span className="block truncate text-xs text-gray-500">{c.reason ?? "—"} · {fmtDate(c.created_at)}</span>
                </span>
                <span className="text-sm font-extrabold text-amber">−{fmtARS(c.amount)}</span>
                {c.cae ? (
                  <Link href={`/admin/clientes/${customer.id}/notas-credito/${c.id}`} title="Ver nota de crédito" className="rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                    <FileText className="h-4 w-4" />
                  </Link>
                ) : (
                  <button onClick={() => run(() => deleteCreditNoteAction(customer.id, c.id))} title="Eliminar nota" className="rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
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
