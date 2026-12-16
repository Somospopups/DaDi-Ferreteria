"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  IdCard, MessageCircle, Phone, MapPin, ClipboardList, Truck, ReceiptText, FileText, FileX, StickyNote,
  Check, X, Loader2, Trash2, Plus, Wallet, ChevronRight, Pencil, AlertCircle, ShoppingBag,
  FileMinus2, ArrowLeft,
} from "lucide-react";
import { fmtARS, fmtDate, ORDER_STATUS_LABEL, ORDER_STATUS_STYLE, type OrderStatus } from "@/lib/format";
import { formatCuit, cuitDigits } from "@/lib/cuit";
import {
  getCustomerFichaAction,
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
import type { CustomerFichaData, FichaCredit, FichaDelivery, FichaInvoice, FichaOrder, FichaSubView } from "@/lib/customer-types";
import ComprobanteInline from "./ComprobanteInline";
import PedidoInline from "./PedidoInline";

type PanelKey = "datos" | "pedidos" | "remitos" | "facturas" | "negro" | "nc" | "notas";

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

export default function CustomerFicha({
  userId, initialSub, onClose,
  perms = { clientes: true, facturacion: true },
}: {
  userId: number;
  initialSub: FichaSubView | null;
  onClose: () => void;
  /** v28: funciones habilitadas dentro de la ficha (dueño → ambas por defecto) */
  perms?: { clientes: boolean; facturacion: boolean };
}) {
  // con "solo ver" (sin clientes) no se edita ni se agregan cosas; con facturación se factura
  const canCli = perms.clientes;
  const canFac = perms.facturacion;
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [data, setData] = useState<CustomerFichaData | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [panel, setPanel] = useState<PanelKey>(
    initialSub ? (initialSub.kind === "pedido" ? "pedidos" : initialSub.kind === "nc" ? "nc" : "facturas") : "datos"
  );
  const [sub, setSub] = useState<(FichaSubView & { from: PanelKey }) | null>(
    initialSub
      ? { ...initialSub, from: initialSub.kind === "pedido" ? "pedidos" : initialSub.kind === "nc" ? "nc" : "facturas" }
      : null
  );
  const [err, setErr] = useState("");
  const [okMsg, setOkMsg] = useState("");

  // datos / edición
  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState<EditData>({ name: "", email: "", phone: "", cuit: "", address: "", city: "", province: "", zip: "", ivaCond: "5" });
  const [confirmDel, setConfirmDel] = useState(false);
  const [arcaBusy, setArcaBusy] = useState(false);
  const [arcaMsg, setArcaMsg] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);

  // remitos / facturación
  const [sel, setSel] = useState<number[]>([]);
  const [factChoice, setFactChoice] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [emitBusy, setEmitBusy] = useState<number | null>(null);
  const [confirmInv, setConfirmInv] = useState<number | null>(null);
  const [toast, setToast] = useState<{ kind: "arca" | "negra" | "err"; text: string; wa: string | null; invId?: number } | null>(null);

  // remito nuevo / nota nueva / NC nueva
  const [delivOpen, setDelivOpen] = useState(false);
  const [delivDesc, setDelivDesc] = useState("");
  const [delivAmount, setDelivAmount] = useState("");
  const [delivOrder, setDelivOrder] = useState("");
  const [creditOpen, setCreditOpen] = useState(false);
  const [creditAmount, setCreditAmount] = useState("");
  const [creditReason, setCreditReason] = useState("");
  const [creditOrder, setCreditOrder] = useState("");
  const [noteText, setNoteText] = useState("");

  function flash(msg: string) {
    setOkMsg(msg);
    window.setTimeout(() => setOkMsg(""), 2600);
  }

  // ---------- carga de la ficha ----------
  const reload = useCallback(async () => {
    const res = await getCustomerFichaAction(userId);
    if (res.ok) { setData(res.data); setLoadErr(""); return res.data; }
    setLoadErr(res.error);
    return null;
  }, [userId]);

  useEffect(() => {
    reload();
  }, [reload]);

  // v28: si el panel activo no está permitido (p. ej. "facturas" sin la función Facturación), volver a Datos
  useEffect(() => {
    const allowed = perms.facturacion || !["facturas", "negro", "nc"].includes(panel);
    if (!allowed) setPanel("datos");
  }, [panel, perms.facturacion]);

  // ---------- dock de la cabecera: animación sutil (halo amarillo + elevación leve + luz que sigue al mouse)
  //            y pastilla con el nombre que se desliza de ícono en ícono por debajo del dock.
  //            Todo se calcula por GEOMETRÍA (nunca por hit-test), limitado a un frame (rAF) y el
  //            resaltado se aplica con transform/opacity: sin repintados de blur ni saltos. ----------
  const dockRef = useRef<HTMLDivElement>(null);
  const dockTipRef = useRef<HTMLSpanElement>(null);
  const dockSpotRef = useRef<HTMLSpanElement>(null);
  const dockTipIdx = useRef(-1);
  const dockRaf = useRef(0);
  const dockPending = useRef<{ x: number; y: number } | null>(null);
  const dockItems = () => Array.from(dockRef.current?.querySelectorAll<HTMLElement>(".dock-item") ?? []);
  function moveDockTip(idx: number) {
    const tip = dockTipRef.current;
    if (!tip) return;
    const items = dockItems();
    const target = items[idx];
    if (!target || idx === dockTipIdx.current) return;
    const first = dockTipIdx.current === -1;
    dockTipIdx.current = idx;
    const cx = target.offsetLeft + target.offsetWidth / 2;
    const label = target.getAttribute("data-dock") ?? "";
    if (first) {
      tip.classList.remove("show");
      tip.style.transition = "none";
      tip.style.setProperty("--tx", `${cx}px`);
      tip.textContent = label;
      void tip.offsetWidth; // reflow: que la primera aparición no viaje desde el ícono anterior
      tip.style.transition = "";
      requestAnimationFrame(() => tip.classList.add("show"));
    } else {
      tip.style.setProperty("--tx", `${cx}px`);
      tip.textContent = label;
      tip.classList.add("show");
    }
  }
  function applyDockPointer() {
    dockRaf.current = 0;
    const p = dockPending.current;
    dockPending.current = null;
    const dock = dockRef.current;
    if (!dock || !p) return;
    const items = dockItems();
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const cx = it.offsetLeft + it.offsetWidth / 2;
      const d = Math.abs(p.x - cx);
      const t = Math.exp(-(d * d) / (2 * 46 * 46));
      it.style.setProperty("--halo", t.toFixed(3));
      it.style.setProperty("--k", (1 + t * 0.1).toFixed(3));
      it.style.transform = `translateY(${(-t * 4).toFixed(2)}px) scale(${(1 + t * 0.1).toFixed(3)})`;
      if (d < bestD) { bestD = d; best = i; }
    }
    // luz amarilla: un solo elemento que se MUEVE con transform (no se repinta el gradiente)
    const spot = dockSpotRef.current;
    if (spot) {
      spot.style.opacity = "1";
      spot.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
    // el nombre corresponde al ícono cuyo centro está más cerca del cursor
    moveDockTip(best);
  }
  function onDockMove(e: React.MouseEvent) {
    const dock = dockRef.current;
    if (!dock) return;
    const dr = dock.getBoundingClientRect();
    dockPending.current = { x: e.clientX - dr.left, y: e.clientY - dr.top };
    if (!dockRaf.current) dockRaf.current = requestAnimationFrame(applyDockPointer);
  }
  function onDockLeave() {
    if (dockRaf.current) { cancelAnimationFrame(dockRaf.current); dockRaf.current = 0; }
    dockPending.current = null;
    const spot = dockSpotRef.current;
    if (spot) spot.style.opacity = "0";
    for (const it of dockItems()) {
      it.style.transform = "";
      it.style.setProperty("--halo", "0");
      it.style.setProperty("--k", "1");
    }
    const tip = dockTipRef.current;
    if (tip) tip.classList.remove("show");
    dockTipIdx.current = -1;
  }

  // ---------- navegación interna (todo dentro de la misma pantalla) ----------
  const panelLabel = (k: PanelKey) => PANELS.find((p) => p.key === k)?.label ?? "la ficha";
  function openSub(kind: FichaSubView["kind"], id: number, from: PanelKey) {
    setErr("");
    setFactChoice(false);
    setToast(null);
    setSub({ kind, id, from });
    router.replace(`/admin/clientes?ficha=${userId}&ver=${kind}-${id}`, { scroll: false });
  }
  function backToPanel() {
    const from = sub?.from ?? panel;
    setSub(null);
    setPanel(from);
    router.replace(`/admin/clientes?ficha=${userId}`, { scroll: false });
    void reload();
    router.refresh();
  }
  function closeFicha() {
    onClose();
  }

  // ---------- acciones (server actions) ----------
  function go(key: PanelKey) {
    setErr("");
    setFactChoice(false);
    setToast(null);
    setPanel(key);
    if (sub) {
      setSub(null);
      router.replace(`/admin/clientes?ficha=${userId}`, { scroll: false });
    }
  }

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void, msg?: string) {
    setErr("");
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) { setErr(res.error ?? "No se pudo guardar."); return; }
      after?.();
      if (msg) flash(msg);
      await reload();
      router.refresh();
    });
  }

  if (!data) {
    return (
      <div className="card ficha-enter flex items-center justify-center gap-2 px-5 py-16 text-sm font-bold text-gray-700" data-testid="ficha-loading">
        {loadErr ? <><AlertCircle className="h-4 w-4 text-rose-600" /> {loadErr}</> : <><Loader2 className="h-4 w-4 animate-spin text-amber" /> Cargando ficha…</>}
        <button onClick={onClose} className="ml-2 rounded border border-gray-300 px-2 py-1 text-xs">Volver al listado</button>
      </div>
    );
  }

  const { customer, orders, notes, credits, deliveries, invoices } = data;
  const wa = waLink(customer.phone);
  const invoiceById = new Map(invoices.map((i) => [i.id, i]));
  const selectable = deliveries.filter((d) => !d.invoice_id && !d.billed && d.amount !== null && d.amount > 0);
  const selDeliveries = deliveries.filter((d) => sel.includes(d.id));
  const selTotal = selDeliveries.reduce((a, d) => a + (d.amount ?? 0), 0);
  const emitidas = invoices.filter((i) => i.estado === "emitida");
  const internas = invoices.filter((i) => i.estado !== "emitida");
  const dirFull = [customer.address, customer.city, customer.province, customer.zip ? `CP ${customer.zip}` : null].filter(Boolean).join(", ");
  const ivaLabel = CONDICION_IVA_OPTIONS.find((o) => o.value === (customer.iva_cond ?? 5))?.label ?? "Consumidor Final";
  const first = customer.name.split(" ")[0];

  // ---- datos ----
  function startEdit() {
    setEditData({
      name: customer.name, email: customer.email, phone: customer.phone ?? "",
      cuit: customer.cuit ?? "", address: customer.address ?? "", city: customer.city ?? "",
      province: customer.province ?? "", zip: customer.zip ?? "", ivaCond: String(customer.iva_cond ?? 5),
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
      setArcaMsg({ tone: "ok", text: `✓ Datos traídos de ARCA: ${p.name}${p.condicion ? " · " + p.condicion : ""}. Revisá y tocá Guardar.` });
    } catch {
      setArcaMsg({ tone: "err", text: "No se pudo consultar ARCA. Probá de nuevo." });
    } finally {
      setArcaBusy(false);
    }
  }

  // ---- remitos / facturar en blanco o en negro ----
  function toggleSel(id: number) {
    setFactChoice(false);
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }
  function facturar(tipo: "arca" | "negra") {
    if (sel.length === 0) return;
    setErr("");
    setToast(null);
    setBusy("fact");
    const count = sel.length;
    const total = selTotal;
    const nums = selDeliveries.map((d) => d.number).join(", ");
    const waBase = waLink(customer.phone);

    startTransition(async () => {
      const res = await createInvoiceAction({ userId: customer.id, deliveryIds: sel });
      if (!res.ok || !res.id) { setBusy(null); setErr(res.error ?? "No se pudo crear la factura."); return; }
      const invId = res.id;

      if (tipo === "negra") {
        setBusy(null);
        setSel([]); setFactChoice(false);
        const fresh = await reload();
        router.refresh();
        const invNumber = fresh?.invoices.find((i) => i.id === invId)?.number ?? "Factura interna";
        const texto = `Hola ${first}! Te paso el detalle de tu factura de DA-DI Ferretería por ${fmtARS(total)} (agrupa ${count} remito${count > 1 ? "s" : ""}: ${nums}). Cualquier duda, escribime.`;
        setToast({
          kind: "negra",
          text: `${invNumber} creada ✓ · agrupó ${count} remito${count > 1 ? "s" : ""} por ${fmtARS(total)} · sin CAE`,
          wa: waBase ? `${waBase}?text=${encodeURIComponent(texto)}` : null,
          invId,
        });
        return;
      }

      // en blanco: emitir en ARCA (puede tardar unos segundos)
      const res2 = await emitInvoiceAction(customer.id, invId);
      setBusy(null);
      setSel([]); setFactChoice(false);
      await reload();
      router.refresh();
      if (!res2.ok) {
        setToast({
          kind: "err",
          text: `No se pudo emitir en ARCA: ${res2.error}${res2.detalle && res2.detalle.length ? " — " + res2.detalle.join(" · ") : ""}. La factura quedó como interna en «Facturación en negro»: desde ahí podés reintentar «Pasar a ARCA» o eliminar y volver a armar.`,
          wa: null,
          invId,
        });
        return;
      }
      const letra = res2.letra ? res2.letra.charAt(res2.letra.length - 1) : "";
      const nro = `${String(res2.ptoVta).padStart(4, "0")}-${String(res2.cbteNro).padStart(8, "0")}`;
      const texto = `Hola ${first}! Te paso la factura ${letra ? letra + " " : ""}N° ${nro} de DA-DI Ferretería por ${fmtARS(total)} (agrupa ${count} remito${count > 1 ? "s" : ""}). Cualquier duda, escribime.`;
      setToast({
        kind: "arca",
        text: `Factura ${letra ? letra + " " : ""}N° ${nro} emitida ✓ · CAE ${res2.cae} · agrupó ${count} remito${count > 1 ? "s" : ""} por ${fmtARS(total)}`,
        wa: waBase ? `${waBase}?text=${encodeURIComponent(texto)}` : null,
        invId,
      });
    });
  }

  function emitir(inv: FichaInvoice) {
    setErr("");
    setToast(null);
    setEmitBusy(inv.id);
    startTransition(async () => {
      const res = await emitInvoiceAction(customer.id, inv.id);
      setEmitBusy(null);
      if (!res.ok) {
        setErr(`${res.error}${res.detalle && res.detalle.length ? " — " + res.detalle.join(" · ") : ""}`);
        return;
      }
      await reload();
      router.refresh();
      const letra = res.letra ? res.letra.charAt(res.letra.length - 1) : "";
      const nro = `${String(res.ptoVta).padStart(4, "0")}-${String(res.cbteNro).padStart(8, "0")}`;
      setToast({
        kind: "arca",
        text: `Factura ${letra ? letra + " " : ""}N° ${nro} emitida ✓ · CAE ${res.cae} · ${inv.number} pasó a «Facturación ARCA»`,
        wa: null,
        invId: inv.id,
      });
    });
  }

  function remitoWaLink(d: FichaDelivery) {
    const base = waLink(customer.phone);
    if (!base) return null;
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

  // =================== paneles ===================
  // Contadores "pendientes" que se muestran como globito al costado de cada ícono del dock
  // Contadores "pendientes" que se muestran como globito al costado de cada ícono del dock
  const pending: Record<PanelKey, number> = {
    datos: 0,
    pedidos: orders.filter((o) => o.status !== "cancelado" && o.status !== "entregado").length,
    remitos: deliveries.filter((d) => d.status !== "entregado").length,
    facturas: selectable.length, // remitos listos para facturar
    negro: internas.length, // facturas internas sin pasar a ARCA
    nc: 0,
    notas: notes.length,
  };
  const PANELS_ALL: { key: PanelKey; label: string; icon: React.ReactNode; tile: string; badge: number; badgeTone?: "alert" | "info" }[] = [
    { key: "datos", label: "Datos del cliente", icon: <IdCard className="h-[17px] w-[17px]" />, tile: "t-yellow", badge: pending.datos },
    { key: "pedidos", label: "Pedidos", icon: <ClipboardList className="h-[17px] w-[17px]" />, tile: "t-dark", badge: pending.pedidos },
    { key: "remitos", label: "Remitos", icon: <Truck className="h-[17px] w-[17px]" />, tile: "t-white", badge: pending.remitos },
    { key: "facturas", label: "Facturación ARCA", icon: <ReceiptText className="h-[17px] w-[17px]" />, tile: "t-yellow", badge: pending.facturas },
    { key: "negro", label: "Facturación en negro", icon: <FileMinus2 className="h-[17px] w-[17px]" />, tile: "t-dark", badge: pending.negro },
    { key: "nc", label: "Notas de crédito", icon: <FileX className="h-[17px] w-[17px]" />, tile: "t-rose", badge: pending.nc },
    { key: "notas", label: "Anotaciones", icon: <StickyNote className="h-[17px] w-[17px]" />, tile: "t-bone", badge: pending.notas, badgeTone: "info" },
  ];
  // v28: sin la función "facturación" se ocultan los paneles de factura (ARCA, en negro y NC)
  const FAC_PANELS: PanelKey[] = ["facturas", "negro", "nc"];
  const PANELS = canFac ? PANELS_ALL : PANELS_ALL.filter((p) => !FAC_PANELS.includes(p.key));


  const levelChip = (e: string) => {
    if (e === "arca") return <span className="rounded-full bg-[#e8f0fe] px-2 py-0.5 text-[10px] font-extrabold text-[#1d4ed8]">ARCA · CAE ✓</span>;
    if (e === "negra") return <span className="rounded-full bg-navy px-2 py-0.5 text-[10px] font-extrabold text-yellow">En negro</span>;
    if (e === "anulada") return <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-extrabold text-gray-600">Anulada</span>;
    if (e === "facturado") return <span className="rounded-full bg-brand-light px-2 py-0.5 text-[10px] font-extrabold text-brand-dark">Facturado</span>;
    if (e === "pend") return <span className="rounded-full bg-yellow/30 px-2 py-0.5 text-[10px] font-extrabold text-ink">Sin facturar</span>;
    if (e === "ok") return <span className="rounded-full bg-brand-light px-2 py-0.5 text-[10px] font-extrabold text-brand-dark">Pagado</span>;
    if (e === "debe") return <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">Debe</span>;
    return null;
  };

  return (
    <div className="card overflow-visible ficha-enter" data-testid="ficha" id="ficha-cliente">
      {/* cabecera de la ficha: volver + nombre + DOCK (en el mismo renglón) */}
      <div className="ficha-enter-soft rounded-t-xl bg-gradient-to-b from-[#fbfaf8] to-white px-3 pb-2.5 pt-2.5 sm:px-4 sm:pb-[30px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
          <button
            type="button"
            onClick={closeFicha}
            data-testid="ficha-close"
            title="Volver al listado de clientes"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-bold text-gray-600 transition hover:border-amber hover:text-amber"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Volver al listado
          </button>
          <div className="min-w-0 flex-1 basis-[170px]">
            <div className="flex min-w-0 items-center gap-1.5">
              <h3 className="truncate text-base font-extrabold leading-tight text-gray-900" data-testid="ficha-title">{customer.name}</h3>
              {customer.cuit && (
                <span className="hidden shrink-0 rounded-full bg-gray-100 px-2 py-[3px] text-[10.5px] font-bold leading-none text-gray-600 sm:inline-block">CUIT {customer.cuit}</span>
              )}
              {ivaLabel && (
                <span className="hidden shrink-0 rounded-full bg-gray-100 px-2 py-[3px] text-[10.5px] font-bold leading-none text-gray-600 md:inline-block">{ivaLabel}</span>
              )}
            </div>
            <p className="truncate text-[11.5px] font-semibold text-gray-400">
              {customer.email} · Cliente desde {fmtDate(customer.created_at)}
            </p>
          </div>

          {/* DOCK sutil: en la cabecera, sin zoom grande; halo amarillo + elevación leve que siguen al mouse */}
          <div className="order-last w-full min-w-0 overflow-x-auto pb-1 thin-scroll sm:order-none sm:ml-auto sm:mr-[24px] sm:w-auto sm:flex-none sm:overflow-visible">
            <div
              ref={dockRef}
              data-testid="ficha-dock"
              onMouseMove={onDockMove}
              onMouseLeave={onDockLeave}
              className="dock-bar relative mx-auto flex w-max max-w-full items-center gap-[4px] rounded-[15px] border border-black/10 bg-[#fdfcf9] px-1.5 py-[6px] sm:w-max"
              style={{ boxShadow: "0 6px 16px -10px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.85)" }}
            >
              <span className="dock-spot pointer-events-none absolute inset-0 overflow-hidden rounded-[15px]">
                <span
                  ref={dockSpotRef}
                  className="pointer-events-none absolute left-0 top-0 h-[150px] w-[150px] rounded-full opacity-0 transition-opacity duration-200"
                  style={{ background: "radial-gradient(closest-side, rgba(253,214,19,.38), rgba(253,214,19,.14) 55%, transparent 75%)", willChange: "transform" }}
                />
              </span>
              <span ref={dockTipRef} className="dock-tip hidden sm:block" data-testid="dock-tip" aria-hidden="true" />
              {PANELS.slice(0, 1).map((p) => (
                <DockItem key={p.key} label={p.label} icon={p.icon} tile={p.tile} badge={p.badge} badgeTone={p.badgeTone} active={panel === p.key} onPick={() => go(p.key)} />
              ))}
              <span className="h-5 w-px shrink-0 bg-black/15" />
              {PANELS.slice(1).map((p) => (
                <DockItem key={p.key} label={p.label} icon={p.icon} tile={p.tile} badge={p.badge} badgeTone={p.badgeTone} active={panel === p.key} onPick={() => go(p.key)} />
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* panel activo (o el comprobante / pedido abierto adentro) */}
        <div className="min-h-[340px] px-[16px] pb-[22px] pt-1 sm:px-[22px]">
          {sub ? (
            <>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={backToPanel}
                  data-testid="ficha-back"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-bold text-gray-600 transition hover:border-amber hover:text-amber"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Volver a {panelLabel(sub.from)}
                </button>
                <span className="text-[11px] font-semibold text-gray-400">Viendo dentro de la ficha de {customer.name}</span>
              </div>
              {okMsg && (
                <p className="mb-2 rounded-lg bg-brand-light px-3 py-1.5 text-xs font-bold text-brand-dark">{okMsg}</p>
              )}
              {err && (
                <p className="mb-2 flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {err}
                </p>
              )}
              <div data-testid="ficha-sub">
                {sub.kind === "pedido" ? (
                  <PedidoInline orderId={sub.id} />
                ) : (
                  <ComprobanteInline
                    key={`${sub.kind}-${sub.id}`}
                    kind={sub.kind === "nc" ? "nota_credito" : "factura"}
                    id={sub.id}
                    customer={{ id: customer.id, name: customer.name, email: customer.email, phone: customer.phone }}
                    onOpenSub={(k, i) => openSub(k, i, sub.from)}
                    onChanged={async () => { await reload(); router.refresh(); }}
                    onAfterAnular={(ncId) => openSub("nc", ncId, sub.from)}
                  />
                )}
              </div>
            </>
          ) : (
          <div className="min-h-[300px] ficha-panel-in" key={`p-${panel}`} data-testid="ficha-panel">
          {okMsg && (
            <p className="mb-2 rounded-lg bg-brand-light px-3 py-1.5 text-xs font-bold text-brand-dark">{okMsg}</p>
          )}
          {err && (
            <p className="mb-2 flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {err}
            </p>
          )}

          {/* aviso de factura creada/emitida */}
          {toast && (
            <div className={`mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-3 ${toast.kind === "err" ? "border border-rose-200 bg-rose-50" : "bg-navy text-white"}`} data-testid="toast-factura">
              <div className="min-w-0 flex-1">
                <b className={`block text-[13px] font-extrabold ${toast.kind === "err" ? "text-rose-700" : toast.kind === "negra" ? "text-yellow" : "text-yellow"}`}>
                  {toast.kind === "arca" ? "Factura en blanco emitida ✓" : toast.kind === "negra" ? "Factura en negro creada ✓" : "No se pudo emitir en ARCA"}
                </b>
                <span className={`mt-0.5 block text-[11px] ${toast.kind === "err" ? "text-rose-700" : "text-gray-400"}`}>{toast.text}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {toast.wa ? (
                  <a href={toast.wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-[#25d366] px-3 py-2 text-xs font-extrabold text-white transition hover:brightness-95">
                    <MessageCircle className="h-3.5 w-3.5" /> Avisar por WhatsApp
                  </a>
                ) : null}
                {toast.invId ? (
                  <button type="button" onClick={() => { const inv = toast.invId ?? 0; setToast(null); if (inv) openSub("factura", inv, "remitos"); }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-extrabold transition ${toast.kind === "err" ? "border border-rose-300 bg-white text-rose-700 hover:border-rose-500" : "border border-white/20 text-white hover:bg-white/10"}`}>
                    <ReceiptText className="h-3.5 w-3.5" /> Ver factura
                  </button>
                ) : null}
                <button onClick={() => setToast(null)} title="Cerrar aviso" className={`rounded p-1.5 ${toast.kind === "err" ? "text-rose-400 hover:text-rose-700" : "text-gray-500 hover:text-white"}`}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}


          {/* ============ DATOS ============ */}
          {panel === "datos" && (
            <section className="rounded-xl border border-gray-100 p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-extrabold text-gray-900">
                  <IdCard className="h-5 w-5 text-amber" /> Datos del cliente
                </h3>
                {!editing ? (
                  canCli ? (
                    <button onClick={startEdit} className="btn gap-1.5 border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">
                      <Pencil className="h-3.5 w-3.5" /> Editar
                    </button>
                  ) : null
                ) : (
                  <div className="flex gap-2">
                    <button onClick={() => { setEditing(false); setArcaMsg(null); }} className="btn gap-1 border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-gray-600">
                      <X className="h-3.5 w-3.5" /> Cancelar
                    </button>
                    <button form="editcustomer" type="submit" className="btn-primary gap-1 px-3 py-1.5 text-xs">
                      <Check className="h-3.5 w-3.5" /> Guardar
                    </button>
                  </div>
                )}
              </div>

              {!editing ? (
                <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  <div><dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Nombre</dt><dd className="font-semibold text-gray-800">{customer.name}</dd></div>
                  <div><dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Correo</dt><dd className="font-semibold text-gray-800">{customer.email}</dd></div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Teléfono / WhatsApp</dt>
                    <dd className="flex flex-wrap items-center gap-1.5 font-semibold text-gray-800">
                      <span>{customer.phone || "—"}</span>
                      {customer.phone && wa && (
                        <a
                          href={`${wa}?text=${encodeURIComponent(`Hola ${first}! Te escribo de DA-DI Ferretería. ¿En qué te puedo ayudar?`)}`}
                          target="_blank" rel="noreferrer"
                          data-testid="datos-wa"
                          title="Escribir por WhatsApp"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#25d366] text-white transition hover:brightness-95"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {customer.phone && (
                        <a
                          href={`tel:+${customer.phone.replace(/\D/g, "")}`}
                          data-testid="datos-tel"
                          title={`Llamar al ${customer.phone}`}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-navy text-yellow transition hover:bg-black"
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </dd>
                  </div>
                  <div><dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">CUIT / CUIL</dt><dd className="font-semibold text-gray-800">{customer.cuit || "—"}</dd></div>
                  <div><dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Condición frente al IVA</dt><dd className="font-semibold text-gray-800">{ivaLabel}</dd></div>
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Dirección</dt>
                    <dd className="flex flex-wrap items-center gap-x-2 gap-y-1.5 font-semibold text-gray-800">
                      <span className="flex items-start gap-1.5">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber" /> {dirFull || "—"}
                      </span>
                      {dirFull && (
                        <>
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dirFull)}`}
                            target="_blank" rel="noreferrer"
                            data-testid="datos-mapa"
                            className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-bold text-gray-600 transition hover:border-amber hover:text-amber"
                          >
                            <MapPin className="h-3 w-3" /> Ver en Google Maps
                          </a>
                          <a
                            href={`https://wa.me/?text=${encodeURIComponent(`📍 Dirección: ${dirFull}\n🗺️ Cómo llegar: https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dirFull)}`)}`}
                            target="_blank" rel="noreferrer"
                            data-testid="datos-dir-wa"
                            title="Enviar la ubicación por WhatsApp"
                            className="inline-flex items-center gap-1 rounded-full bg-[#25d366]/10 px-2.5 py-1 text-[11px] font-bold text-[#128C4B] transition hover:bg-[#25d366]/20"
                          >
                            <MessageCircle className="h-3 w-3" /> Enviar ubicación
                          </a>
                        </>
                      )}
                    </dd>
                  </div>
                </dl>
              ) : (
                <form id="editcustomer" onSubmit={(e) => { e.preventDefault(); saveEdit(); }} className="grid gap-3 sm:grid-cols-2">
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
                        {arcaBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        Buscar en ARCA
                      </button>
                    </div>
                    {arcaMsg && (
                      <p className={`mt-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        arcaMsg.tone === "ok" ? "bg-brand-light text-brand-dark" : arcaMsg.tone === "warn" ? "bg-yellow/25 text-ink" : "bg-rose-50 text-rose-700"
                      }`}>{arcaMsg.text}</p>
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

              {canCli && (
              <div className="mt-4 border-t border-gray-100 pt-3">
                {!confirmDel ? (
                  <button onClick={() => setConfirmDel(true)} className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-500 hover:text-rose-700">
                    <Trash2 className="h-3.5 w-3.5" /> Eliminar cliente
                  </button>
                ) : (
                  <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-rose-700">
                    ¿Seguro? Solo se puede si no tiene pedidos.
                    <button
                      onClick={() => {
                        setErr("");
                        startTransition(async () => {
                          const res = await deleteCustomerAction(customer.id);
                          if (!res.ok) { setErr(res.error ?? "No se pudo eliminar el cliente."); return; }
                          onClose();
                        });
                      }}
                      className="rounded bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-700"
                    >Sí, eliminar</button>
                    <button onClick={() => setConfirmDel(false)} className="rounded border border-gray-300 px-2.5 py-1 font-bold text-gray-600">No</button>
                  </p>
                )}
              </div>
              )}
            </section>
          )}

          {/* ============ PEDIDOS ============ */}
          {panel === "pedidos" && (
            <section>
              <PanelHead title="Pedidos" count={orders.length} sub="Notas de pedido del cliente" />
              {orders.length === 0 ? (
                <Empty icon={<ShoppingBag className="h-5 w-5" />} title="Sin pedidos" sub="Los pedidos que haga el cliente aparecen acá." />
              ) : (
                <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100">
                  {orders.map((o: FichaOrder) => {
                    const cancelado = o.status === "cancelado";
                    return (
                      <div key={o.id} className="flex flex-wrap items-center gap-2 px-3.5 py-3 transition hover:bg-bone/40 sm:flex-nowrap">
                        <button type="button" onClick={() => openSub("pedido", o.id, "pedidos")} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-extrabold text-gray-900">#{o.id} <span className="font-semibold text-gray-500">· {fmtDate(o.created_at)}</span></span>
                            <span className="block truncate text-xs text-gray-500">
                              {o.items_count} ítem{o.items_count === 1 ? "" : "s"} · {o.delivery_method === "envio" ? "Envío" : "Retiro en local"}
                              {o.first_item ? ` · ${o.first_item}` : ""}
                            </span>
                          </span>
                          <span className={`hidden rounded-full px-2.5 py-0.5 text-[11px] font-bold md:inline ${ORDER_STATUS_STYLE[o.status as OrderStatus] ?? "bg-gray-100 text-gray-600"}`}>
                            {ORDER_STATUS_LABEL[o.status as OrderStatus] ?? o.status}
                          </span>
                          <span className="whitespace-nowrap text-sm font-extrabold text-gray-900">{fmtARS(o.total)}</span>
                        </button>
                        {!cancelado && canCli && (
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
                        <button type="button" onClick={() => openSub("pedido", o.id, "pedidos")} className="shrink-0 rounded p-1 text-gray-300 hover:text-amber" title="Ver pedido">
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ============ REMITOS ============ */}
          {panel === "remitos" && (
            <section>
              <div className="mb-3 flex items-center justify-between gap-2">
                <PanelHead title="Remitos" count={deliveries.length} sub="Tildá los remitos para armar una factura sola" noMargin />
                {canCli && (
                <button onClick={() => setDelivOpen((v) => !v)} className="btn-primary shrink-0 gap-1 px-3 py-1.5 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Nuevo remito
                </button>
                )}
              </div>
              {canCli && delivOpen && (
                <div className="mb-3 space-y-2 rounded-xl border border-gray-100 bg-bone/60 p-3">
                  <div className="grid gap-2 sm:grid-cols-[1fr_130px_170px]">
                    <input value={delivDesc} onChange={(e) => setDelivDesc(e.target.value)} className="input" placeholder="Qué lleva el remito (ej: cemento x 10 bolsas + ladrillos)" />
                    <input value={delivAmount} onChange={(e) => setDelivAmount(e.target.value)} type="number" min="0" className="input" placeholder="Monto $" />
                    <select value={delivOrder} onChange={(e) => setDelivOrder(e.target.value)} className="input">
                      <option value="">Pedido (opcional)</option>
                      {orders.map((o) => <option key={o.id} value={o.id}>Pedido #{o.id}</option>)}
                    </select>
                  </div>
                  <button
                    disabled={busy !== null}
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
                    {busy === "remito" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar remito
                  </button>
                </div>
              )}

              {deliveries.length === 0 ? (
                <Empty icon={<Truck className="h-5 w-5" />} title="Sin remitos" sub="Los remitos del cliente aparecen acá. Podés crear uno con «Nuevo remito»." />
              ) : (
                <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100">
                  {deliveries.map((d: FichaDelivery) => {
                    const canSelect = canFac && selectable.some((x) => x.id === d.id);
                    const isSel = sel.includes(d.id);
                    const inv = d.invoice_id ? invoiceById.get(d.invoice_id) : null;
                    const waR = remitoWaLink(d);
                    return (
                      <div
                        key={d.id}
                        onClick={() => { if (canSelect) toggleSel(d.id); }}
                        className={`flex flex-wrap items-center gap-2 px-3.5 py-3 sm:flex-nowrap ${canSelect ? "cursor-pointer select-none hover:bg-bone/40" : ""} ${isSel ? "bg-brand-soft" : ""}`}
                      >
                        {canSelect ? (
                          <span className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition ${isSel ? "border-brand bg-brand text-white" : "border-gray-300 bg-white text-transparent"}`}>
                            <Check className="h-3 w-3" strokeWidth={3.5} />
                          </span>
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bone"><FileText className="h-4 w-4 text-amber" /></span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-gray-800">
                            {d.number} {d.order_id ? `· Pedido #${d.order_id}` : ""}
                            {d.amount ? <span className="ml-2 text-amber">{fmtARS(d.amount)}</span> : <span className="ml-2 text-xs font-semibold text-gray-400">sin monto</span>}
                          </span>
                          <span className="block truncate text-xs text-gray-500">
                            {fmtDate(d.created_at)} · {d.description ?? "—"}
                            {inv && (
                              <button type="button" onClick={(e) => { e.stopPropagation(); openSub("factura", inv.id, "remitos"); }} className="ml-2 inline-flex items-center gap-1 rounded-full bg-brand-light px-2 py-0.5 text-[10px] font-bold text-brand-dark hover:underline">
                                <ReceiptText className="h-3 w-3" /> en {inv.number}
                              </button>
                            )}
                          </span>
                        </span>
                        {waR && (
                          <a href={waR} target="_blank" rel="noreferrer" title="Enviar el remito por WhatsApp" onClick={(e) => e.stopPropagation()}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white transition hover:brightness-95">
                            <MessageCircle className="h-4 w-4" />
                          </a>
                        )}
                        {canCli && (
                        <button
                          onClick={(e) => { e.stopPropagation(); run(() => toggleDeliveryNoteAction(customer.id, d.id, d.status)); }}
                          title="Cambiar estado"
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${d.status === "entregado" ? "bg-brand-light text-brand-dark" : "bg-yellow/30 text-ink"}`}
                        >
                          {d.status === "entregado" ? "✓ Entregado" : "Pendiente"}
                        </button>
                        )}
                        {canCli && (
                        <button onClick={(e) => { e.stopPropagation(); setSel((s) => s.filter((x) => x !== d.id)); run(() => deleteDeliveryNoteAction(customer.id, d.id)); }} title="Eliminar remito" className="rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                          <Trash2 className="h-4 w-4" />
                        </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* barra de selección */}
              {sel.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-navy px-3.5 py-3 text-white shadow-lg" data-testid="selbar">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold">
                      {sel.length} remito{sel.length > 1 ? "s" : ""} · Total <span className="text-yellow">{fmtARS(selTotal)}</span>
                    </p>
                    <p className="text-[11px] text-gray-400">Se van a agrupar en una sola factura</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setFactChoice(true)}
                      disabled={busy !== null}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-yellow px-3 py-2 text-xs font-extrabold text-ink transition hover:bg-yellow-dark disabled:opacity-60"
                    >
                      {busy === "fact" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ReceiptText className="h-3.5 w-3.5" />} Facturar
                    </button>
                    <button onClick={() => { setSel([]); setFactChoice(false); }} className="rounded-lg border border-white/20 px-2.5 py-2 text-xs font-bold text-gray-300 transition hover:bg-white/10">
                      Quitar selección
                    </button>
                  </div>
                </div>
              )}

              {/* elegir en blanco o en negro */}
              {factChoice && sel.length > 0 && (
                <div className="mt-2.5 rounded-xl border border-[#e7e3da] bg-[#fbfaf7] p-3.5" data-testid="dchoice">
                  <p className="text-sm font-extrabold text-gray-800">
                    ¿Cómo la facturamos? ({sel.length} remito{sel.length > 1 ? "s" : ""} · {fmtARS(selTotal)})
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-gray-400">
                    Elegí si la factura sale en blanco (ARCA, con CAE) o en negro (interna, sin CAE).
                  </p>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    <button
                      onClick={() => facturar("arca")}
                      disabled={busy !== null}
                      className="flex items-start gap-2.5 rounded-xl border-[1.5px] border-[#e2ded5] bg-white px-3 py-2.5 text-left transition hover:border-amber hover:shadow-md disabled:opacity-60"
                    >
                      <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-yellow text-ink"><ReceiptText className="h-4 w-4" /></span>
                      <span>
                        <b className="block text-[13px] font-extrabold text-gray-900">En blanco · ARCA</b>
                        <span className="mt-0.5 block text-[11px] leading-snug text-gray-500">Factura electrónica con CAE y QR. Se puede anular con NC.</span>
                      </span>
                    </button>
                    <button
                      onClick={() => facturar("negra")}
                      disabled={busy !== null}
                      className="flex items-start gap-2.5 rounded-xl border-[1.5px] border-[#e2ded5] bg-white px-3 py-2.5 text-left transition hover:border-amber hover:shadow-md disabled:opacity-60"
                    >
                      <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-navy text-yellow"><FileMinus2 className="h-4 w-4" /></span>
                      <span>
                        <b className="block text-[13px] font-extrabold text-gray-900">En negro · Interna</b>
                        <span className="mt-0.5 block text-[11px] leading-snug text-gray-500">Factura interna sin CAE. No se declara.</span>
                      </span>
                    </button>
                  </div>
                  {busy === "fact" && (
                    <p className="mt-2 flex items-center gap-1.5 text-[11.5px] font-bold text-amber">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Emitiendo en ARCA… puede tardar unos segundos.
                    </p>
                  )}
                  <button onClick={() => setFactChoice(false)} className="mt-2 text-[11.5px] font-bold text-gray-400 hover:text-gray-600">Cancelar</button>
                </div>
              )}

              {deliveries.length > 0 && (
                <p className="mt-2.5 text-[11px] text-gray-400">
                  Tildá los remitos con monto (por ejemplo los que retiró con nota de pedido) y tocá «Facturar»: se agrupan en una sola factura, en blanco o en negro.
                </p>
              )}
            </section>
          )}

          {/* ============ FACTURACIÓN ARCA ============ */}
          {panel === "facturas" && (
            <section>
              <PanelHead title="Facturación ARCA" count={emitidas.length} sub="Facturas emitidas con CAE" />
              {emitidas.length === 0 ? (
                <Empty icon={<ReceiptText className="h-5 w-5" />} title="Sin facturas en ARCA" sub="Cuando emitas una factura electrónica (en blanco), aparece acá con su CAE." />
              ) : (
                <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100">
                  {emitidas.map((inv) => {
                    const letra = inv.cbte_tipo ? LETRA[inv.cbte_tipo] ?? "" : "";
                    const anulada = !!inv.anulada_por;
                    return (
                      <div key={inv.id} className="flex flex-wrap items-center gap-2 px-3.5 py-3 sm:flex-nowrap">
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${anulada ? "bg-gray-200" : "bg-brand-light"}`}>
                          {anulada ? <X className="h-4 w-4 text-gray-500" /> : <Check className="h-4 w-4 text-brand-dark" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-gray-800">
                            {inv.number}
                            {letra && (
                              <span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-black ${anulada ? "bg-gray-200 text-gray-600" : "bg-brand-light text-brand-dark"}`}>
                                Factura {letra} · {String(inv.pto_vta ?? 0).padStart(4, "0")}-{String(inv.cbte_nro ?? 0).padStart(8, "0")}
                              </span>
                            )}
                            <span className="ml-2 text-amber">{fmtARS(inv.total)}</span>
                          </span>
                          <span className="block truncate text-xs text-gray-500">
                            {fmtDate(inv.created_at)} · {inv.items.length} remito{inv.items.length > 1 ? "s" : ""}: {inv.items.map((it) => it.remito_number).filter(Boolean).join(", ")}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          {anulada ? levelChip("anulada") : <span className="rounded-full bg-[#e8f0fe] px-2 py-0.5 text-[10px] font-extrabold text-[#1d4ed8]">ARCA · CAE ✓</span>}
                          <span className="text-[10px] font-semibold text-gray-400">CAE {inv.cae}</span>
                        </span>
                        <button type="button" onClick={() => openSub("factura", inv.id, "facturas")} className="btn shrink-0 gap-1.5 border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">
                          <ReceiptText className="h-3.5 w-3.5" /> Ver
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              <p className="mt-2.5 text-[11px] text-gray-400">
                «Ver» abre la factura acá mismo: podés bajar el PDF A4 o el ticket de 80 mm, compartir por WhatsApp y anular con nota de crédito.
              </p>
            </section>
          )}

          {/* ============ FACTURACIÓN EN NEGRO ============ */}
          {panel === "negro" && (
            <section>
              <PanelHead title="Facturación en negro" count={internas.length} sub="Facturas internas, sin CAE (no declaradas)" />
              {internas.length === 0 ? (
                <Empty icon={<FileMinus2 className="h-5 w-5" />} title="Sin facturas internas" sub="Las facturas armadas sin emitir en ARCA aparecen acá." />
              ) : (
                <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100">
                  {internas.map((inv) => (
                    <div key={inv.id} className="flex flex-wrap items-center gap-2 px-3.5 py-3 sm:flex-nowrap">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy">
                        <FileMinus2 className="h-4 w-4 text-yellow" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-gray-800">
                          {inv.number}
                          <span className="ml-2 rounded-full bg-navy px-2 py-0.5 text-[10px] font-extrabold text-yellow">En negro</span>
                          <span className="ml-2 text-amber">{fmtARS(inv.total)}</span>
                        </span>
                        <span className="block truncate text-xs text-gray-500">
                          {fmtDate(inv.created_at)} · Interna · {inv.items.length} remito{inv.items.length > 1 ? "s" : ""}: {inv.items.map((it) => it.remito_number).filter(Boolean).join(", ")}
                        </span>
                      </span>
                      <button
                        onClick={() => emitir(inv)}
                        disabled={emitBusy === inv.id}
                        title="Emitir la factura electrónica en ARCA (CAE + QR) — pasa a «Facturación ARCA»"
                        className="btn-primary shrink-0 gap-1.5 px-3 py-1.5 text-xs"
                      >
                        {emitBusy === inv.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ReceiptText className="h-3.5 w-3.5" />}
                        Pasar a ARCA
                      </button>
                      <button type="button" onClick={() => openSub("factura", inv.id, "negro")} className="btn shrink-0 gap-1.5 border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 hover:border-amber hover:text-amber">
                        <ReceiptText className="h-3.5 w-3.5" /> Ver
                      </button>
                      {confirmInv === inv.id ? (
                        <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold text-rose-700">
                          ¿Eliminar?
                          <button onClick={() => { setConfirmInv(null); run(() => deleteInvoiceAction(customer.id, inv.id)); }} className="rounded bg-rose-600 px-2 py-1 text-white hover:bg-rose-700">Sí</button>
                          <button onClick={() => setConfirmInv(null)} className="rounded border border-gray-300 px-2 py-1 text-gray-600">No</button>
                        </span>
                      ) : (
                        <button onClick={() => setConfirmInv(inv.id)} title="Eliminar factura (los remitos se liberan)" className="shrink-0 rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-2.5 text-[11px] text-gray-400">
                «Pasar a ARCA» emite esta factura interna como factura electrónica real (con CAE) y pasa al panel «Facturación ARCA». «Ver» la abre acá mismo. Una factura ya emitida no se puede eliminar.
              </p>
            </section>
          )}

          {/* ============ NOTAS DE CRÉDITO ============ */}
          {panel === "nc" && (
            <section>
              <div className="mb-3 flex items-center justify-between gap-2">
                <PanelHead title="Notas de crédito" count={credits.length} sub="Descuentos, devoluciones y anulaciones" noMargin />
                {canCli && (
                <button onClick={() => setCreditOpen((v) => !v)} className="btn-primary shrink-0 gap-1 px-3 py-1.5 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Nueva nota de crédito
                </button>
                )}
              </div>
              {canCli && creditOpen && (
                <div className="mb-3 space-y-2 rounded-xl border border-gray-100 bg-bone/60 p-3">
                  <div className="grid gap-2 sm:grid-cols-[140px_1fr_180px]">
                    <input value={creditAmount} onChange={(e) => setCreditAmount(e.target.value)} type="number" min="0" className="input" placeholder="Monto $" />
                    <input value={creditReason} onChange={(e) => setCreditReason(e.target.value)} className="input" placeholder="Motivo (ej: devolución de mercadería)" />
                    <select value={creditOrder} onChange={(e) => setCreditOrder(e.target.value)} className="input">
                      <option value="">Pedido (opcional)</option>
                      {orders.map((o) => <option key={o.id} value={o.id}>Pedido #{o.id}</option>)}
                    </select>
                  </div>
                  <button
                    onClick={() =>
                      run(
                        () => addCreditNoteAction({ userId: customer.id, orderId: creditOrder ? Number(creditOrder) : null, amount: Number(creditAmount), reason: creditReason }),
                        () => { setCreditAmount(""); setCreditReason(""); setCreditOrder(""); setCreditOpen(false); },
                        "Nota de crédito creada ✓"
                      )
                    }
                    className="btn-primary gap-1.5 px-4 py-2 text-sm"
                  >
                    <Check className="h-4 w-4" /> Guardar nota de crédito
                  </button>
                </div>
              )}
              {credits.length === 0 ? (
                <Empty icon={<FileX className="h-5 w-5" />} title="Sin notas de crédito" sub="Este cliente no tiene notas de crédito por ahora." />
              ) : (
                <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100">
                  {credits.map((c: FichaCredit) => (
                    <div key={c.id} className="flex items-center gap-3 px-3.5 py-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50"><FileX className="h-4 w-4 text-rose-600" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-gray-800">
                          {c.number} {c.order_id ? `· Pedido #${c.order_id}` : ""}
                          {c.cae && (
                            <button type="button" onClick={() => openSub("nc", c.id, "nc")} className="ml-2 inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:underline">
                              NC electrónica · ver comprobante
                            </button>
                          )}
                        </span>
                        <span className="block truncate text-xs text-gray-500">{c.reason ?? "—"} · {fmtDate(c.created_at)}</span>
                      </span>
                      <span className="text-sm font-extrabold text-rose-600">−{fmtARS(c.amount)}</span>
                      {c.cae ? (
                        <button type="button" onClick={() => openSub("nc", c.id, "nc")} title="Ver nota de crédito" className="rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                          <FileText className="h-4 w-4" />
                        </button>
                      ) : canCli ? (
                        <button onClick={() => run(() => deleteCreditNoteAction(customer.id, c.id))} title="Eliminar nota" className="rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ============ ANOTACIONES ============ */}
          {panel === "notas" && (
            <section>
              <PanelHead title="Anotaciones" count={notes.length} sub="Notas internas del equipo" />
              {canCli && (
              <div className="mb-3 flex gap-2">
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
                  disabled={noteText.trim().length < 2}
                  onClick={() => run(() => addNoteAction(customer.id, noteText), () => setNoteText(""), "Anotación guardada ✓")}
                  className="btn-primary gap-1.5 px-4 py-2 text-sm"
                >
                  <Plus className="h-4 w-4" /> Agregar
                </button>
              </div>
              )}
              {notes.length === 0 ? (
                <Empty icon={<StickyNote className="h-5 w-5" />} title="Sin anotaciones" sub="Cuando alguien escriba una nota para este cliente, aparece acá." />
              ) : (
                <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100">
                  {notes.map((n) => (
                    <div key={n.id} className="flex items-start gap-3 px-3.5 py-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-yellow/30"><StickyNote className="h-4 w-4 text-amber" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block whitespace-pre-wrap text-sm text-gray-800">{n.body}</span>
                        <span className="block text-xs text-gray-400">{fmtDate(n.created_at)}</span>
                      </span>
                      {canCli && (
                      <button onClick={() => run(() => deleteNoteAction(customer.id, n.id))} title="Eliminar anotación" className="rounded p-1.5 text-gray-300 hover:bg-rose-50 hover:text-rose-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
          </div>
          )}
        </div>
    </div>
  );
}

/* ---------- helpers internos ---------- */

function PanelHead({ title, count, sub, noMargin }: { title: string; count: number; sub: string; noMargin?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 ${noMargin ? "" : "mb-3"}`}>
      <h3 className="flex items-center gap-2 text-base font-extrabold text-gray-900">
        {title}
        <span className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-gray-100 px-1.5 text-[11.5px] font-black text-gray-500">{count}</span>
      </h3>
      <span className="text-xs font-semibold text-gray-400">{sub}</span>
    </div>
  );
}

function Empty({ icon, title, sub }: { icon: React.ReactNode; title: string; sub: string }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-[#e5e0d4] bg-[#fdfcf9] px-5 py-8 text-center">
      <span className="flex h-[46px] w-[46px] items-center justify-center rounded-full bg-[#f4f1ea] text-[#a8a29e]">{icon}</span>
      <b className="mt-2.5 text-sm text-[#57534e]">{title}</b>
      <span className="mt-1 max-w-[340px] text-xs text-[#a8a29e]">{sub}</span>
    </div>
  );
}

function DockItem({
  label, icon, tile, badge = 0, badgeTone = "alert", active, onPick,
}: {
  label: string;
  icon: React.ReactNode;
  tile: string;
  badge?: number;
  badgeTone?: "alert" | "info";
  active: boolean;
  onPick: () => void;
}) {
  const tileBg: Record<string, string> = {
    "t-yellow": "bg-gradient-to-b from-[#ffe14d] to-[#f5c400] text-ink",
    "t-dark": "bg-gradient-to-b from-[#2c2c2c] to-[#131313] text-yellow",
    "t-green": "bg-gradient-to-b from-[#38c324] to-[#1b7d0f] text-white",
    "t-white": "bg-gradient-to-b from-white to-[#eceae3] text-amber border border-black/5",
    "t-amber": "bg-gradient-to-b from-[#c07a09] to-[#8a5406] text-white",
    "t-rose": "bg-gradient-to-b from-[#fb7185] to-[#e11d48] text-white",
    "t-bone": "bg-gradient-to-b from-[#fff8e6] to-[#fdeec2] text-amber border border-black/5",
  };
  return (
    <button
      type="button"
      onClick={onPick}
      data-dock={label}
      style={{ transformOrigin: "50% 100%", transition: "transform .18s ease-out", ["--k" as string]: "1", ["--halo" as string]: "0" }}
      className="dock-item group relative flex h-[37px] w-[36px] shrink-0 flex-col items-center justify-end"
    >
      <span
        className={`flex h-[33px] w-[33px] items-center justify-center rounded-[10px] transition-[box-shadow] duration-150 ${tileBg[tile] ?? tileBg["t-white"]}`}
        style={{
          boxShadow: active
            ? "0 0 0 2.5px #fdd613, 0 2px 4px rgba(0,0,0,.22)"
            : "0 0 0 calc(var(--halo, 0) * 2.5px) rgba(253,214,19, calc(var(--halo, 0) * 0.95)), 0 0 calc(var(--halo, 0) * 14px) rgba(253,214,19, calc(var(--halo, 0) * 0.6)), 0 2px 4px rgba(0,0,0,.22), inset 0 1px 0 rgba(255,255,255,.35)",
        }}
      >
        {icon}
      </span>
      {badge > 0 && (
        <span
          data-badge={badge}
          data-tone={badgeTone}
          className={`pointer-events-none absolute -right-[5px] -top-[4px] z-10 flex h-[15px] min-w-[15px] items-center justify-center rounded-full px-[3px] text-[9px] font-black leading-none shadow-[0_1px_3px_rgba(0,0,0,.35)] ring-2 ring-white ${badgeTone === "info" ? "bg-amber text-white" : "bg-[#e11d48] text-white"}`}
          style={{ transform: "scale(calc(1 / var(--k, 1)))", transformOrigin: "50% 100%" }}
        >
          {badge > 99 ? "99+" : badge}
        </span>
      )}
      <span className={`absolute -bottom-[5px] left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-ink ${active ? "opacity-100" : "opacity-0"}`} />
    </button>
  );
}
