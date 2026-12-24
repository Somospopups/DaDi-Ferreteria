"use client";

/**
 * Panel de facturación (simulado) con el dock de pestañas.
 *
 * Sigue el mismo criterio que la ficha de Clientes: una barra de botones
 * arriba y el contenido abajo, sin sub-páginas ni recargas. Todo lo que se
 * emite queda guardado en ESTE navegador (localStorage): no se manda nada a
 * la base, a Turso ni a ARCA.
 */

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  BarChart3,
  Ban,
  Calculator,
  Check,
  ChevronDown,
  FileMinus2,
  FileText,
  Package,
  Printer,
  ReceiptText,
  ShoppingCart,
  Trash2,
  Truck,
} from "lucide-react";
import Mostrador, { type CliLite, type PedidoLite, type ProdLite } from "./Mostrador";
import { useFacturacion } from "./almacen";
import { imprimir, type Emisor } from "./impresion";
import {
  COND_IVA,
  cuitValido,
  fechaCorta,
  fechaHoraCorta,
  hoyISO,
  nombreComprobante,
  plata,
  type Doc,
  type Letra,
} from "./tipos";

type TabId = "mostrador" | "pedidos" | "remitos" | "comprobantes" | "notas" | "resumen";

const ESTADOS_PEDIDO = ["todos", "pendiente", "enviado", "entregado"] as const;

function Chip({ children, tone = "gris" }: { children: React.ReactNode; tone?: "gris" | "verde" | "rojo" | "amarillo" }) {
  const cls =
    tone === "verde"
      ? "bg-brand-light text-brand-dark"
      : tone === "rojo"
        ? "bg-red-50 text-red-700"
        : tone === "amarillo"
          ? "bg-yellow/30 text-ink"
          : "bg-[#f1ede2] text-gray-600";
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold ${cls}`}>{children}</span>;
}

function BotonChico({
  children,
  onClick,
  tone = "gris",
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  tone?: "gris" | "tinta" | "rojo";
  title?: string;
}) {
  const cls =
    tone === "tinta"
      ? "border-ink bg-ink text-white hover:bg-black"
      : tone === "rojo"
        ? "border-red-200 bg-white text-red-600 hover:bg-red-50"
        : "border-[#e0dbcd] bg-white text-gray-700 hover:border-ink hover:text-ink";
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11.5px] font-bold transition ${cls}`}
    >
      {children}
    </button>
  );
}

/* ------------------------------- documentos ------------------------------- */

function Renglones({ doc }: { doc: Doc }) {
  return (
    <table className="mt-2 w-full border-collapse text-[12px]">
      <tbody>
        {doc.items.map((it) => (
          <tr key={it.key} className="border-t border-[#f0ece1]">
            <td className="py-1 pr-2 text-gray-700">
              {it.qty} × {it.name}
            </td>
            <td className="py-1 pl-2 text-right font-mono text-[11.5px] text-gray-600">
              {plata(Math.round(it.precioCents * it.qty * (1 - it.descPct / 100)))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function FichaDoc({
  doc,
  emisor,
  onRemito,
  onFacturar,
  onAnular,
  onBorrar,
}: {
  doc: Doc;
  emisor: Emisor;
  onRemito?: (d: Doc) => void;
  onFacturar?: (d: Doc) => void;
  onAnular?: (d: Doc) => void;
  onBorrar?: (d: Doc) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const anulado = doc.estado === "anulado";

  return (
    <div className={`card overflow-hidden ${anulado ? "opacity-70" : ""}`}>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          aria-expanded={abierto}
        >
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[13px] font-black ${
              doc.kind === "remito" ? "bg-[#eef2ff] text-[#4338ca]" : doc.kind === "nc" ? "bg-[#fdf2f8] text-[#9d174d]" : "bg-yellow text-ink"
            }`}
          >
            {doc.kind === "remito" ? <Truck className="h-4 w-4" /> : doc.kind === "nc" ? <FileMinus2 className="h-4 w-4" /> : doc.letra}
          </span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-[13px] font-extrabold text-ink">
                {nombreComprobante(doc.kind, doc.letra)} {doc.numeroFmt}
              </span>
              {anulado && <Chip tone="rojo">anulada</Chip>}
              {doc.cae && <Chip tone="verde">CAE simulado</Chip>}
              {doc.origen && <Chip>desde {doc.origen.label}</Chip>}
            </span>
            <span className="block truncate text-[11.5px] text-gray-500">
              {doc.cliente.name} · {fechaCorta(doc.fecha)} · {doc.items.length} renglón(es)
            </span>
          </span>
        </button>

        <span className="ml-auto font-mono text-[14px] font-extrabold text-ink">{plata(doc.totalCents)}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition ${abierto ? "rotate-180" : ""}`} />
      </div>

      {abierto && (
        <div className="border-t border-[#eae5da] bg-[#fffdf7] px-3 pb-3 pt-2">
          <Renglones doc={doc} />

          <div className="mt-2 grid gap-1 text-[11.5px] text-gray-600 sm:grid-cols-2">
            <p>
              Cliente: <b className="text-ink">{doc.cliente.name}</b>
              {doc.cliente.doc ? ` · ${doc.cliente.doc}` : ""} · {COND_IVA[doc.cliente.condIva] ?? ""}
            </p>
            <p>
              Emitido: <b className="text-ink">{fechaHoraCorta(doc.creado)}</b>
              {doc.medioPago ? ` · ${doc.medioPago}` : ""}
            </p>
            {doc.cae && (
              <p className="font-mono">
                CAE <b className="text-ink">{doc.cae}</b> · vto. {fechaCorta(doc.caeVto)}
              </p>
            )}
            {doc.ajustaA && (
              <p>
                Ajusta a: <b className="text-ink">{doc.ajustaA}</b> {doc.motivo ? `· ${doc.motivo}` : ""}
              </p>
            )}
            {doc.anuladaPor && (
              <p>
                Anulada por: <b className="text-ink">{doc.anuladaPor}</b>
              </p>
            )}
            {doc.observaciones && <p className="sm:col-span-2">Obs.: {doc.observaciones}</p>}
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <BotonChico onClick={() => imprimir(doc, emisor, "ticket")}>
              <Printer className="h-3.5 w-3.5" /> Ticket
            </BotonChico>
            <BotonChico onClick={() => imprimir(doc, emisor, "a4")}>
              <FileText className="h-3.5 w-3.5" /> A4
            </BotonChico>
            {onRemito && doc.kind === "factura" && !anulado && (
              <BotonChico tone="tinta" onClick={() => onRemito(doc)}>
                <Truck className="h-3.5 w-3.5" /> Hacer remito
              </BotonChico>
            )}
            {onFacturar && doc.kind === "remito" && (
              <BotonChico tone="tinta" onClick={() => onFacturar(doc)}>
                <ReceiptText className="h-3.5 w-3.5" /> Facturar
              </BotonChico>
            )}
            {onAnular && doc.kind === "factura" && !anulado && (
              <BotonChico tone="rojo" onClick={() => onAnular(doc)}>
                <Ban className="h-3.5 w-3.5" /> Anular con NC
              </BotonChico>
            )}
            {onBorrar && (
              <BotonChico tone="rojo" onClick={() => onBorrar(doc)} title="Borra el documento de la simulación">
                <Trash2 className="h-3.5 w-3.5" /> Borrar
              </BotonChico>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Vacio({ children }: { children: React.ReactNode }) {
  return (
    <div className="card px-4 py-10 text-center">
      <ReceiptText className="mx-auto h-8 w-8 text-gray-300" />
      <p className="mt-2 text-[13px] font-semibold text-gray-500">{children}</p>
    </div>
  );
}

/* --------------------------------- pedidos -------------------------------- */

function PedidosPanel({ pedidos, onTraer }: { pedidos: PedidoLite[]; onTraer: (p: PedidoLite) => void }) {
  const [estado, setEstado] = useState<(typeof ESTADOS_PEDIDO)[number]>("todos");
  const [abierto, setAbierto] = useState<number | null>(null);

  const lista = pedidos.filter((p) => estado === "todos" || p.status === estado);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {ESTADOS_PEDIDO.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => setEstado(e)}
            className={`rounded-full border px-3 py-1.5 text-[11.5px] font-bold capitalize transition ${
              estado === e ? "border-ink bg-ink text-white" : "border-[#e0dbcd] bg-white text-gray-600 hover:border-ink"
            }`}
          >
            {e === "todos" ? "Todos" : e}
            <span className="ml-1.5 opacity-60">
              {e === "todos" ? pedidos.length : pedidos.filter((p) => p.status === e).length}
            </span>
          </button>
        ))}
      </div>

      {lista.length === 0 ? (
        <Vacio>No hay pedidos {estado === "todos" ? "cargados" : `en estado ${estado}`}.</Vacio>
      ) : (
        lista.map((p) => (
          <div key={p.id} className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <button type="button" onClick={() => setAbierto(abierto === p.id ? null : p.id)} className="min-w-0 flex-1 text-left">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-extrabold text-ink">Pedido #{p.id}</span>
                  <Chip tone={p.status === "entregado" ? "verde" : p.status === "enviado" ? "amarillo" : "gris"}>{p.status}</Chip>
                  <Chip>{p.items.length} renglón(es)</Chip>
                </span>
                <span className="block truncate text-[11.5px] text-gray-500">
                  {p.cliente} · {fechaCorta(p.createdAt)}
                </span>
              </button>
              <span className="font-mono text-[14px] font-extrabold text-ink">{plata(Math.round(p.total * 100))}</span>
              <BotonChico tone="tinta" onClick={() => onTraer(p)}>
                <ArrowRightLeft className="h-3.5 w-3.5" /> Traer al mostrador
              </BotonChico>
            </div>
            {abierto === p.id && (
              <div className="border-t border-[#eae5da] bg-[#fffdf7] px-3 py-2">
                <table className="w-full text-[12px]">
                  <tbody>
                    {p.items.map((it, i) => (
                      <tr key={i} className="border-t border-[#f0ece1] first:border-0">
                        <td className="py-1 text-gray-700">
                          {it.qty} × {it.name}
                        </td>
                        <td className="py-1 text-right font-mono text-[11.5px] text-gray-600">
                          {plata(Math.round(it.price * it.qty * 100))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

/* --------------------------- notas de crédito ----------------------------- */

function NotasPanel({
  facturas,
  notas,
  emisor,
  ptoVta,
  onTotal,
  onParcial,
  onBorrar,
}: {
  facturas: Doc[];
  notas: Doc[];
  emisor: Emisor;
  ptoVta: number;
  onTotal: (docId: string, motivo: string) => void;
  onParcial: (docId: string, importe: number, motivo: string) => void;
  onBorrar: (d: Doc) => void;
}) {
  const [docId, setDocId] = useState("");
  const [motivo, setMotivo] = useState("Devolución de mercadería");
  const [tipo, setTipo] = useState<"total" | "parcial">("total");
  const [importe, setImporte] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  const disponibles = facturas.filter((d) => d.estado !== "anulado");
  const sel = disponibles.find((d) => d.id === docId) ?? null;

  function emitir() {
    if (!sel) return;
    if (!motivo.trim()) {
      setAviso("Poné el motivo de la nota de crédito.");
      return;
    }
    if (tipo === "total") {
      onTotal(sel.id, motivo.trim());
      setAviso(`Nota de crédito por el total de ${sel.numeroFmt}. La factura quedó anulada.`);
    } else {
      const cents = Math.round(Number(importe.replace(",", ".")) * 100);
      if (!cents || cents <= 0) {
        setAviso("El importe del ajuste tiene que ser mayor a cero.");
        return;
      }
      if (cents > sel.totalCents) {
        setAviso(`El ajuste no puede superar el total de la factura (${plata(sel.totalCents)}).`);
        return;
      }
      onParcial(sel.id, cents, motivo.trim());
      setAviso(`Nota de crédito parcial por ${plata(cents)} sobre ${sel.numeroFmt}.`);
    }
    setImporte("");
  }

  return (
    <div className="space-y-4">
      <div className="card p-3">
        <h3 className="text-[15px] font-extrabold text-ink">Nueva nota de crédito</h3>
        <p className="text-[11.5px] text-gray-500">
          Se hace siempre sobre una factura emitida. Por el total la anula; parcial ajusta el importe.
        </p>

        {disponibles.length === 0 ? (
          <p className="mt-3 rounded-lg bg-yellow/20 px-3 py-2 text-[12px] font-semibold text-ink">
            Todavía no hay facturas emitidas en esta simulación. Emití una en el Mostrador y volvé.
          </p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="nc-factura">
                Factura
              </label>
              <select id="nc-factura" value={docId} onChange={(e) => setDocId(e.target.value)} className="input text-[13px]">
                <option value="">— elegí una factura —</option>
                {disponibles.map((d) => (
                  <option key={d.id} value={d.id}>
                    {nombreComprobante(d.kind, d.letra)} {d.numeroFmt} · {d.cliente.name} · {plata(d.totalCents)}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="label" htmlFor="nc-motivo">
                Motivo
              </label>
              <input id="nc-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} className="input text-[13px]" />
            </div>

            <div>
              <span className="label">Alcance</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(["total", "parcial"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTipo(t)}
                    className={`rounded-lg border py-1.5 text-[12px] font-bold capitalize ${
                      tipo === t ? "border-ink bg-ink text-white" : "border-[#e0dbcd] bg-white text-gray-600"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label" htmlFor="nc-importe">
                Importe del ajuste
              </label>
              <input
                id="nc-importe"
                value={importe}
                onChange={(e) => setImporte(e.target.value)}
                disabled={tipo === "total"}
                placeholder={sel ? plata(sel.totalCents) : "$ 0,00"}
                className="input font-mono text-[13px] disabled:bg-[#f5f2ea] disabled:text-gray-400"
                inputMode="decimal"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
              <button type="button" onClick={emitir} className="btn-primary h-10">
                <FileMinus2 className="h-4 w-4" /> Emitir nota de crédito
              </button>
              <button
                type="button"
                disabled={!sel}
                onClick={() => sel && imprimir(sel, emisor, "a4")}
                className="btn-outline h-10"
              >
                <Printer className="h-4 w-4" /> Ver la factura
              </button>
              <span className="text-[11px] text-gray-400">punto de venta {String(ptoVta).padStart(4, "0")}</span>
            </div>

            {aviso && (
              <p className="sm:col-span-2 rounded-lg bg-brand-soft px-2.5 py-1.5 text-[12px] font-semibold text-brand-dark">{aviso}</p>
            )}
          </div>
        )}
      </div>

      {notas.length === 0 ? (
        <Vacio>Todavía no hay notas de crédito.</Vacio>
      ) : (
        <div className="space-y-2">
          {notas.map((n) => (
            <FichaDoc key={n.id} doc={n} emisor={emisor} onBorrar={onBorrar} />
          ))}
        </div>
      )}
    </div>
  );
}

/* --------------------------------- resumen -------------------------------- */

function ResumenPanel({ docs, onVaciar }: { docs: Doc[]; onVaciar: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const hoy = hoyISO();

  const deHoy = docs.filter((d) => d.fecha === hoy && d.estado !== "anulado");
  const facturasHoy = deHoy.filter((d) => d.kind === "factura");
  const totalFacturado = facturasHoy.reduce((s, d) => s + d.totalCents, 0);
  const totalIva = facturasHoy.reduce((s, d) => s + d.ivaCents, 0);
  const ncHoy = deHoy.filter((d) => d.kind === "nc").reduce((s, d) => s + d.totalCents, 0);
  const remitosHoy = deHoy.filter((d) => d.kind === "remito");

  const porPago = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of facturasHoy) {
      const k = f.medioPago || "sin especificar";
      m.set(k, (m.get(k) ?? 0) + f.totalCents);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [facturasHoy]);

  const porLetra = (["A", "B", "C"] as Letra[]).map((l) => ({
    letra: l,
    cant: facturasHoy.filter((f) => f.letra === l).length,
    total: facturasHoy.filter((f) => f.letra === l).reduce((s, f) => s + f.totalCents, 0),
  }));

  const topProductos = useMemo(() => {
    const m = new Map<string, { qty: number; total: number }>();
    for (const d of deHoy) {
      if (d.kind !== "factura") continue;
      for (const it of d.items) {
        const acc = m.get(it.name) ?? { qty: 0, total: 0 };
        m.set(it.name, { qty: acc.qty + it.qty, total: acc.total + Math.round(it.precioCents * it.qty) });
      }
    }
    return [...m.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 6);
  }, [deHoy]);

  const kpi = (label: string, valor: string, detalle?: string, tone?: "amarillo") => (
    <div className={`card p-3 ${tone === "amarillo" ? "border-yellow bg-[#fffbe8]" : ""}`}>
      <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-gray-500">{label}</p>
      <p className="mt-1 font-mono text-[20px] font-extrabold leading-none text-ink">{valor}</p>
      {detalle && <p className="mt-1 text-[11px] text-gray-500">{detalle}</p>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpi("Facturado hoy", plata(totalFacturado), `${facturasHoy.length} factura(s)`, "amarillo")}
        {kpi("IVA de hoy", plata(totalIva), "discriminado en las A")}
        {kpi("Notas de crédito", plata(ncHoy), `${deHoy.filter((d) => d.kind === "nc").length} en el día`)}
        {kpi("Remitos", String(remitosHoy.length), `${plata(remitosHoy.reduce((s, d) => s + d.totalCents, 0))} en mercadería`)}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="card p-3">
          <h3 className="flex items-center gap-2 text-[14px] font-extrabold text-ink">
            <Calculator className="h-4 w-4" /> Por letra
          </h3>
          <table className="mt-2 w-full text-[12.5px]">
            <tbody>
              {porLetra.map((l) => (
                <tr key={l.letra} className="border-t border-[#f0ece1]">
                  <td className="py-1.5 font-bold text-ink">Factura {l.letra}</td>
                  <td className="py-1.5 text-gray-600">{l.cant}</td>
                  <td className="py-1.5 text-right font-mono text-ink">{plata(l.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card p-3">
          <h3 className="flex items-center gap-2 text-[14px] font-extrabold text-ink">
            <BarChart3 className="h-4 w-4" /> Medios de pago
          </h3>
          {porPago.length === 0 ? (
            <p className="mt-2 text-[12px] text-gray-500">Sin cobros registrados hoy.</p>
          ) : (
            <table className="mt-2 w-full text-[12.5px]">
              <tbody>
                {porPago.map(([k, v]) => (
                  <tr key={k} className="border-t border-[#f0ece1]">
                    <td className="py-1.5 text-gray-700">{k}</td>
                    <td className="py-1.5 text-right font-mono text-ink">{plata(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="card p-3">
        <h3 className="text-[14px] font-extrabold text-ink">Lo más vendido hoy</h3>
        {topProductos.length === 0 ? (
          <p className="mt-2 text-[12px] text-gray-500">Todavía no facturaste nada hoy.</p>
        ) : (
          <table className="mt-2 w-full text-[12.5px]">
            <tbody>
              {topProductos.map(([nombre, v]) => (
                <tr key={nombre} className="border-t border-[#f0ece1]">
                  <td className="py-1.5 pr-2 text-gray-700">{nombre}</td>
                  <td className="py-1.5 text-right text-gray-500">{v.qty} u.</td>
                  <td className="py-1.5 pl-3 text-right font-mono text-ink">{plata(v.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card border-red-200 p-3">
        <h3 className="flex items-center gap-2 text-[13.5px] font-extrabold text-red-700">
          <AlertTriangle className="h-4 w-4" /> Vaciar la simulación
        </h3>
        <p className="mt-1 text-[11.5px] text-gray-600">
          Borra todos los comprobantes y vuelve los números a cero. No toca la base ni los pedidos: sólo los documentos
          guardados en este navegador.
        </p>
        {confirmar ? (
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                onVaciar();
                setConfirmar(false);
              }}
              className="btn-primary h-9 bg-red-600 text-white hover:bg-red-700"
            >
              Sí, borrar todo
            </button>
            <button type="button" onClick={() => setConfirmar(false)} className="btn-outline h-9">
              Mejor no
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmar(true)} className="btn-outline mt-2 h-9 border-red-200 text-red-700">
            <Trash2 className="h-4 w-4" /> Vaciar
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------- panel --------------------------------- */

export default function FacturacionPanel({
  productos,
  clientes,
  pedidos,
  emisor,
}: {
  productos: ProdLite[];
  clientes: CliLite[];
  pedidos: PedidoLite[];
  emisor: Emisor;
}) {
  const store = useFacturacion();
  const [tab, setTab] = useState<TabId>("mostrador");
  const [pedido, setPedido] = useState<PedidoLite | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const { factura, remito, nc } = store.porTipo;
  const pendientes = pedidos.filter((p) => p.status === "pendiente").length;

  const tabs: { id: TabId; label: string; icon: React.ReactNode; badge: number; tone: string }[] = [
    { id: "mostrador", label: "Mostrador", icon: <ShoppingCart className="h-4 w-4" />, badge: 0, tone: "bg-yellow text-ink" },
    { id: "pedidos", label: "Pedidos", icon: <Package className="h-4 w-4" />, badge: pendientes, tone: "bg-[#eef2ff] text-[#4338ca]" },
    { id: "remitos", label: "Remitos", icon: <Truck className="h-4 w-4" />, badge: remito.length, tone: "bg-[#ecfdf5] text-[#047857]" },
    { id: "comprobantes", label: "Documentos", icon: <ReceiptText className="h-4 w-4" />, badge: factura.length, tone: "bg-[#fff7ed] text-[#c2410c]" },
    { id: "notas", label: "Notas de crédito", icon: <FileMinus2 className="h-4 w-4" />, badge: nc.length, tone: "bg-[#fdf2f8] text-[#9d174d]" },
    { id: "resumen", label: "Resumen del día", icon: <BarChart3 className="h-4 w-4" />, badge: 0, tone: "bg-[#f1ede2] text-ink" },
  ];

  function traerPedido(p: PedidoLite) {
    setPedido(p);
    setTab("mostrador");
    setAviso(`Pedido #${p.id} cargado en el mostrador.`);
  }

  function facturarRemito(d: Doc) {
    const letra: Letra = d.cliente.condIva === 1 && cuitValido(d.cliente.doc) ? "A" : "B";
    const doc = store.emitir({
      kind: "factura",
      letra,
      ptoVta: emisor.ptoVta || 1,
      cliente: d.cliente,
      items: d.items,
      medioPago: "Cuenta corriente",
      origen: { tipo: "remito", ref: d.id, label: d.numeroFmt },
    });
    setAviso(`Factura ${letra} ${doc.numeroFmt} emitida desde el remito ${d.numeroFmt}.`);
    setTab("comprobantes");
  }

  function anular(d: Doc) {
    const motivo = window.prompt(`Motivo de la nota de crédito que anula ${d.numeroFmt}:`, "Anulación total");
    if (motivo === null) return;
    store.anularConNota(d.id, motivo || "Anulación total", emisor.ptoVta || 1);
    setAviso(`Nota de crédito por el total emitida. ${d.numeroFmt} quedó anulada.`);
    setTab("notas");
  }

  function borrar(d: Doc) {
    if (!window.confirm(`¿Borrar ${nombreComprobante(d.kind, d.letra)} ${d.numeroFmt} de la simulación?`)) return;
    store.borrar(d.id);
    setAviso(`${nombreComprobante(d.kind, d.letra)} ${d.numeroFmt} borrada.`);
  }

  return (
    <div className="space-y-4">
      {/* cartel de simulación */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-yellow bg-[#fffbe8] px-3 py-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-yellow">
          <Check className="h-3 w-3" /> simulado
        </span>
        <p className="min-w-0 flex-1 text-[11.5px] font-semibold leading-snug text-ink">
          Todo el circuito es de prueba: los comprobantes llevan CAE inventado y la leyenda <b>SIN VALIDEZ FISCAL</b>. Se
          guardan en este navegador, no se envían a ARCA y no entran a la base.
        </p>
        {store.listo && (
          <span className="font-mono text-[10.5px] text-gray-500">
            {store.docs.length} documento(s) guardado(s)
          </span>
        )}
      </div>

      {/* dock */}
      <div className="dock-bar -mx-1 flex w-full items-center gap-1 overflow-x-auto rounded-[15px] border border-black/10 bg-[#fdfcf9] px-1.5 py-1.5">
        {tabs.map((t) => {
          const activo = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activo}
              data-dock={t.label}
              onClick={() => setTab(t.id)}
              title={t.label}
              className={`dock-item flex shrink-0 items-center gap-1.5 rounded-[11px] px-2 py-1.5 transition ${
                activo ? "bg-navy text-white shadow-[0_2px_6px_rgba(0,0,0,.25)]" : "text-gray-600 hover:bg-black/[0.055]"
              }`}
            >
              <span className={`relative flex h-[26px] w-[26px] items-center justify-center rounded-[8px] ${t.tone}`}>
                {t.icon}
                {t.badge > 0 && (
                  <span
                    data-badge={t.badge}
                    className="pointer-events-none absolute -right-[6px] -top-[5px] flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#e11d48] px-[3px] text-[9px] font-black leading-none text-white ring-2 ring-white"
                  >
                    {t.badge > 99 ? "99+" : t.badge}
                  </span>
                )}
              </span>
              <span className={`whitespace-nowrap text-[12px] leading-none ${activo ? "font-extrabold" : "font-bold"}`}>
                {t.label}
              </span>
            </button>
          );
        })}
      </div>

      {aviso && (
        <div className="flex items-start gap-2 rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-[12px] font-semibold text-brand-dark">
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="flex-1">{aviso}</p>
          <button type="button" onClick={() => setAviso(null)} className="text-[11px] underline">
            cerrar
          </button>
        </div>
      )}

      {/* el mostrador queda montado siempre: si cambiás de pestaña no se pierde la carga */}
      <div className={tab === "mostrador" ? "" : "hidden"}>
        <Mostrador
          productos={productos}
          clientes={clientes}
          emisor={emisor}
          store={store}
          pedidoInicial={pedido}
          onLimpiarPedido={() => setPedido(null)}
          onIrA={(t) => setTab(t as TabId)}
        />
      </div>

      {tab === "pedidos" && <PedidosPanel pedidos={pedidos} onTraer={traerPedido} />}

      {tab === "remitos" &&
        (remito.length === 0 ? (
          <Vacio>Todavía no hay remitos. Se hacen desde el Mostrador o desde una factura.</Vacio>
        ) : (
          <div className="space-y-2">
            {remito.map((d) => (
              <FichaDoc key={d.id} doc={d} emisor={emisor} onFacturar={facturarRemito} onBorrar={borrar} />
            ))}
          </div>
        ))}

      {tab === "comprobantes" &&
        (factura.length === 0 ? (
          <Vacio>Todavía no hay comprobantes. Emití el primero en el Mostrador.</Vacio>
        ) : (
          <div className="space-y-2">
            {factura.map((d) => (
              <FichaDoc
                key={d.id}
                doc={d}
                emisor={emisor}
                onRemito={(x) => {
                  store.remitoDesde(x.id, emisor.ptoVta || 1);
                  setAviso(`Remito generado con las líneas de ${x.numeroFmt}.`);
                  setTab("remitos");
                }}
                onAnular={anular}
                onBorrar={borrar}
              />
            ))}
          </div>
        ))}

      {tab === "notas" && (
        <NotasPanel
          facturas={factura}
          notas={nc}
          emisor={emisor}
          ptoVta={emisor.ptoVta || 1}
          onTotal={(id, motivo) => store.anularConNota(id, motivo, emisor.ptoVta || 1)}
          onParcial={(id, cents, motivo) => store.notaParcial(id, cents, motivo, emisor.ptoVta || 1)}
          onBorrar={borrar}
        />
      )}

      {tab === "resumen" && <ResumenPanel docs={store.docs} onVaciar={() => store.vaciar()} />}
    </div>
  );
}
