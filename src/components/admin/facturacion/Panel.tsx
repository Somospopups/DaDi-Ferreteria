"use client";

/**
 * Panel de facturación (simulado) con el dock de pestañas.
 *
 * Sigue el mismo criterio que la ficha de Clientes: una barra de botones
 * arriba y el contenido abajo, sin sub-páginas ni recargas. Todo lo que se
 * emite queda guardado en ESTE navegador (localStorage): no se manda nada a
 * la base, a Turso ni a ARCA.
 */

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  BarChart3,
  Ban,
  Calculator,
  Check,
  ChevronDown,
  Download,
  FileMinus2,
  FileText,
  MessageCircle,
  Package,
  Plus,
  Printer,
  ReceiptText,
  ShoppingCart,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import Mostrador, { borradorVacio, type BorradorDatos, type CliLite, type PedidoLite, type ProdLite } from "./Mostrador";
import Dialogo, { DialogoTexto } from "./Dialogo";
import { EstilosMovimiento } from "./movimiento";
import { useFacturacion } from "./almacen";
import { descargarComprobante, imprimir, linkWa, mensajeWa, waNumero, type Emisor } from "./impresion";
import {
  COND_IVA,
  cuitValido,
  fechaCorta,
  fechaHoraCorta,
  hoyISO,
  nombreComprobante,
  plata,
  textoEntrega,
  type Doc,
  type Letra,
} from "./tipos";

type TabId = "mostrador" | "pedidos" | "remitos" | "comprobantes" | "notas" | "resumen";

const ESTADOS_PEDIDO = ["todos", "pendiente", "enviado", "entregado"] as const;

/* ---------------------------------------------------------------------------
   Ventas en proceso
   El mostrador puede tener varias abiertas a la vez: si el cliente dice
   "esperame", se abre otra con el botón + y la primera queda como solapa
   esperando. Todo vive en este navegador (localStorage), igual que los
   comprobantes: no se escribe nada en la base.
--------------------------------------------------------------------------- */
const VENTAS_KEY = "dadi-facturacion-ventas";

type Venta = { id: string; numero: number; datos: BorradorDatos };

function idVenta() {
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function ventaNueva(numero: number, ptoVta = 1): Venta {
  return { id: idVenta(), numero, datos: borradorVacio(ptoVta) };
}

function nombreVenta(v: Venta) {
  const n = v.datos?.cliente?.name?.trim();
  return v.datos?.cliente?.id != null && n ? n : `Venta ${v.numero}`;
}

function leerVentas(): Venta[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(VENTAS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as Venta[];
    if (!Array.isArray(arr)) return [];
    // si una venta guardada viene de una versión anterior, se completa con los valores por defecto
    return arr
      .filter((v) => v && typeof v.id === "string" && v.datos)
      .map((v) => ({ ...v, datos: { ...borradorVacio(), ...v.datos } }));
  } catch {
    return [];
  }
}

function guardarVentas(lista: Venta[]) {
  try {
    window.localStorage.setItem(VENTAS_KEY, JSON.stringify(lista));
  } catch {
    /* si el navegador no deja, seguimos igual */
  }
}

/** Título de paso, igual que en el mostrador. */
function Paso({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center gap-2">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[12px] font-black text-yellow">
        {n}
      </span>
      <h3 className="text-[15px] font-extrabold leading-tight text-ink">{children}</h3>
    </div>
  );
}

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
  tone?: "gris" | "tinta" | "rojo" | "wa";
  title?: string;
}) {
  const cls =
    tone === "tinta"
      ? "border-ink bg-ink text-white hover:bg-black"
      : tone === "wa"
        ? "border-[#1da851] bg-[#25d366] text-white hover:bg-[#1da851]"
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

/** Manda el comprobante por WhatsApp. Si el cliente no tiene teléfono
 *  cargado, despliega un campo al lado para escribirlo sin salir de la lista. */
function EnviarWa({ doc, emisor }: { doc: Doc; emisor: Emisor }) {
  const [pidiendo, setPidiendo] = useState(false);
  const [tel, setTel] = useState(doc.cliente.phone ?? "");
  const destino = waNumero(tel);

  const mandar = () => {
    if (!destino) {
      setPidiendo(true);
      return;
    }
    window.open(linkWa(destino, mensajeWa(doc, emisor)), "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <BotonChico
        tone="wa"
        onClick={mandar}
        title={destino ? `Mandar el comprobante a ${tel}` : "El cliente no tiene teléfono cargado: escribilo acá"}
      >
        <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
      </BotonChico>
      {pidiendo && (
        <span className="mv-subir flex w-full items-center gap-1.5 rounded-lg border border-[#cfe8d8] bg-[#f3fbf6] p-1.5">
          <MessageCircle className="ml-1 h-3.5 w-3.5 shrink-0 text-[#128C4B]" />
          <input
            autoFocus
            value={tel}
            onChange={(e) => setTel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && destino) mandar();
              if (e.key === "Escape") setPidiendo(false);
            }}
            placeholder="WhatsApp del cliente (ej. 3538 555123)"
            inputMode="tel"
            aria-label="WhatsApp del cliente"
            className="h-7 min-w-0 flex-1 rounded-md border border-[#d8d2c4] bg-white px-2 text-[12px] outline-none focus:border-[#25d366]"
          />
          <button
            type="button"
            onClick={mandar}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11.5px] font-extrabold text-white transition ${
              destino ? "bg-[#25d366] hover:bg-[#1da851] active:scale-95" : "cursor-not-allowed bg-gray-300"
            }`}
          >
            Enviar
          </button>
          <button
            type="button"
            onClick={() => setPidiendo(false)}
            className="mr-0.5 rounded-md p-1 text-gray-400 transition hover:bg-white hover:text-ink"
            aria-label="Cerrar"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      )}
    </>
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
            {doc.entrega && (
              <p className="sm:col-span-2">
                Entrega: <b className="text-ink">{textoEntrega(doc.entrega)}</b>
              </p>
            )}
            {doc.pagaConCents && doc.pagaConCents > doc.totalCents && (
              <p>
                Pagó con {plata(doc.pagaConCents)} · vuelto {plata(doc.pagaConCents - doc.totalCents)}
              </p>
            )}
            {doc.observaciones && <p className="sm:col-span-2">Obs.: {doc.observaciones}</p>}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <BotonChico tone="tinta" onClick={() => imprimir(doc, emisor, "a4")}>
              <Printer className="h-3.5 w-3.5" /> Imprimir
            </BotonChico>
            <EnviarWa doc={doc} emisor={emisor} />
            {onFacturar && doc.kind === "remito" && (
              <BotonChico tone="tinta" onClick={() => onFacturar(doc)}>
                <ReceiptText className="h-3.5 w-3.5" /> Facturar
              </BotonChico>
            )}
            <details className="inline-block">
              <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1 rounded-lg border border-[#e0dbcd] bg-white px-2 text-[11.5px] font-bold text-gray-600 hover:border-ink hover:text-ink">
                Más
              </summary>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <BotonChico onClick={() => imprimir(doc, emisor, "ticket")}>
                  <Printer className="h-3.5 w-3.5" /> Ticket 80
                </BotonChico>
                <BotonChico onClick={() => descargarComprobante(doc, emisor, "a4")}>
                  <Download className="h-3.5 w-3.5" /> Descargar
                </BotonChico>
                {onRemito && doc.kind === "factura" && !anulado && (
                  <BotonChico onClick={() => onRemito(doc)}>
                    <Truck className="h-3.5 w-3.5" /> Hacer remito
                  </BotonChico>
                )}
                {onAnular && doc.kind === "factura" && !anulado && (
                  <BotonChico tone="rojo" onClick={() => onAnular(doc)}>
                    <Ban className="h-3.5 w-3.5" /> Anular con nota de crédito
                  </BotonChico>
                )}
                {onBorrar && (
                  <BotonChico tone="rojo" onClick={() => onBorrar(doc)} title="Saca el documento de la simulación">
                    <Trash2 className="h-3.5 w-3.5" /> Borrar
                  </BotonChico>
                )}
              </div>
            </details>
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
  const [importe, setImporte] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  const disponibles = facturas.filter((d) => d.estado !== "anulado");
  const sel = disponibles.find((d) => d.id === docId) ?? null;

  function anularTodo() {
    if (!sel) return;
    onTotal(sel.id, motivo.trim() || "Anulación total");
    setAviso(`${sel.numeroFmt} quedó anulada.`);
  }

  function ajustar() {
    if (!sel) return;
    const cents = Math.round(Number(importe.replace(",", ".")) * 100);
    if (!cents || cents <= 0) {
      setAviso("Poné un importe mayor a cero.");
      return;
    }
    if (cents > sel.totalCents) {
      setAviso(`No puede ser más que el total de la factura (${plata(sel.totalCents)}).`);
      return;
    }
    onParcial(sel.id, cents, motivo.trim() || "Ajuste");
    setAviso(`Ajuste de ${plata(cents)} hecho sobre ${sel.numeroFmt}. La factura sigue valiendo.`);
    setImporte("");
  }

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <Paso n={1}>Elegí la factura</Paso>

        {disponibles.length === 0 ? (
          <p className="rounded-lg bg-yellow/20 px-3 py-2 text-[12px] font-semibold text-ink">
            Todavía no hay facturas. Emití una en el Mostrador y volvé.
          </p>
        ) : (
          <select value={docId} onChange={(e) => setDocId(e.target.value)} className="input h-12 text-[14px]">
            <option value="">— elegí una factura —</option>
            {disponibles.map((d) => (
              <option key={d.id} value={d.id}>
                {nombreComprobante(d.kind, d.letra)} {d.numeroFmt} · {d.cliente.name} · {plata(d.totalCents)}
              </option>
            ))}
          </select>
        )}

        {sel && (
          <>
            <div className="mt-3 flex items-end justify-between border-t border-[#eae5da] pt-3">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-gray-500">Total de esa factura</span>
              <span className="font-mono text-[20px] font-extrabold text-ink">{plata(sel.totalCents)}</span>
            </div>

            <label className="mt-3 block">
              <span className="label">Motivo</span>
              <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className="input text-[13px]" />
            </label>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={anularTodo} className="btn-primary h-11 bg-ink text-white hover:bg-black">
                <Ban className="h-4 w-4" /> Anular la factura
              </button>
              <div className="flex items-center gap-1.5">
                <input
                  value={importe}
                  onChange={(e) => setImporte(e.target.value)}
                  placeholder="Importe a devolver"
                  className="input h-11 flex-1 font-mono text-[13px]"
                  inputMode="decimal"
                  aria-label="Importe del ajuste"
                />
                <button type="button" onClick={ajustar} className="btn-outline h-11 shrink-0" title="Nota de crédito parcial">
                  Ajustar
                </button>
              </div>
            </div>

            <p className="mt-2 text-[11px] leading-snug text-gray-500">
              <b>Anular</b> hace una nota por el total y deja la factura sin efecto. <b>Ajustar</b> devuelve sólo una parte:
              la factura sigue valiendo.
            </p>

            <details className="mt-2">
              <summary className="cursor-pointer text-[11.5px] font-semibold text-gray-500 hover:text-ink">
                Ver la factura original
              </summary>
              <div className="mt-1.5 flex gap-1.5">
                <BotonChico onClick={() => imprimir(sel, emisor, "a4")}>
                  <FileText className="h-3.5 w-3.5" /> A4
                </BotonChico>
                <BotonChico onClick={() => imprimir(sel, emisor, "ticket")}>
                  <Printer className="h-3.5 w-3.5" /> Ticket 80
                </BotonChico>
              </div>
            </details>
            <p className="mt-1.5 font-mono text-[10.5px] text-gray-400">punto de venta {String(ptoVta).padStart(4, "0")}</p>
          </>
        )}

        {aviso && (
          <p className="mt-2 rounded-lg bg-brand-soft px-2.5 py-1.5 text-[12px] font-semibold text-brand-dark">{aviso}</p>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-[13px] font-extrabold uppercase tracking-[0.1em] text-gray-500">
          Notas hechas ({notas.length})
        </h3>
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

  /* diálogos de la app (estilo iOS): nunca window.confirm ni window.prompt */
  type DialogoAbierto =
    | { tipo: "descartar"; venta: Venta }
    | { tipo: "anular"; doc: Doc }
    | { tipo: "borrar"; doc: Doc }
    | null;
  const [dialogo, setDialogo] = useState<DialogoAbierto>(null);
  const [motivo, setMotivo] = useState("Anulación total");

  /* ventas abiertas en el mostrador: la activa y las que quedaron esperando */
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [activa, setActiva] = useState("");
  /* animaciones de las solapas: la que nace hace pop y la que se va se desarma */
  const [nuevaId, setNuevaId] = useState<string | null>(null);
  const [ventaSaliendo, setVentaSaliendo] = useState<string | null>(null);

  /* cada vez que cambiás de pestaña el contenido entra de nuevo */
  const [animTab, setAnimTab] = useState(false);
  useEffect(() => {
    setAnimTab(false);
    const raf = window.requestAnimationFrame(() => setAnimTab(true));
    return () => window.cancelAnimationFrame(raf);
  }, [tab]);
  useEffect(() => {
    const guardadas = leerVentas();
    if (guardadas.length > 0) {
      setVentas(guardadas);
      setActiva(guardadas[0].id);
    } else {
      const v = ventaNueva(1);
      setVentas([v]);
      setActiva(v.id);
    }
  }, []);

  const ventaActiva = ventas.find((v) => v.id === activa) ?? null;

  const actualizarVenta = useCallback((id: string, datos: BorradorDatos) => {
    setVentas((prev) => {
      const i = prev.findIndex((v) => v.id === id);
      if (i < 0) return prev;
      const copia = [...prev];
      copia[i] = { ...copia[i], datos };
      guardarVentas(copia);
      return copia;
    });
  }, []);
  const cambiarVenta = useCallback((datos: BorradorDatos) => actualizarVenta(activa, datos), [activa, actualizarVenta]);

  function numeroProximo() {
    return ventas.reduce((m, v) => Math.max(m, v.numero), 0) + 1;
  }
  function guardarLista(lista: Venta[]) {
    setVentas(lista);
    guardarVentas(lista);
  }

  /** el botón + del dock: abre otra venta sin cerrar la que está en curso */
  function abrirVenta() {
    const v = ventaNueva(numeroProximo(), emisor.ptoVta || 1);
    guardarLista([...ventas, v]);
    setActiva(v.id);
    setNuevaId(v.id);
    setPedido(null);
    setTab("mostrador");
    setAviso(null);
  }

  function irAVenta(id: string) {
    setActiva(id);
    setTab("mostrador");
  }

  /** la cruz de la solapa: primero pregunta con el diálogo de la app */
  function descartarVenta(v: Venta) {
    setDialogo({ tipo: "descartar", venta: v });
  }

  function descartarDeVerdad(v: Venta) {
    const nombre = nombreVenta(v);
    const esActiva = v.id === activa;
    let resto = ventas.filter((x) => x.id !== v.id);
    if (resto.length === 0) resto = [ventaNueva(numeroProximo(), emisor.ptoVta || 1)];
    guardarLista(resto);
    if (esActiva) setActiva(resto[0].id);
    setAviso(`Descartaste "${nombre}".`);
  }

  const { factura, remito, nc } = store.porTipo;
  const pendientes = pedidos.filter((p) => p.status === "pendiente").length;

  // mismo repertorio de colores que la ficha del cliente: sólo se pinta la pestaña elegida
  const TONOS = {
    amarillo: "bg-gradient-to-b from-[#ffe14d] to-[#f5c400] text-ink",
    oscuro: "bg-gradient-to-b from-[#2c2c2c] to-[#131313] text-yellow",
    verde: "bg-gradient-to-b from-[#38c324] to-[#1b7d0f] text-white",
    blanco: "bg-gradient-to-b from-white to-[#eceae3] text-amber border border-black/5",
    rosa: "bg-gradient-to-b from-[#fb7185] to-[#e11d48] text-white",
  } as const;

  const tabs: { id: TabId; label: string; icon: React.ReactNode; badge: number; tone: string }[] = [
    { id: "mostrador", label: "Mostrador", icon: <ShoppingCart className="h-[17px] w-[17px]" />, badge: 0, tone: TONOS.amarillo },
    { id: "pedidos", label: "Pedidos", icon: <Package className="h-[17px] w-[17px]" />, badge: pendientes, tone: TONOS.oscuro },
    { id: "remitos", label: "Remitos", icon: <Truck className="h-[17px] w-[17px]" />, badge: remito.length, tone: TONOS.blanco },
    { id: "comprobantes", label: "Facturas", icon: <ReceiptText className="h-[17px] w-[17px]" />, badge: factura.length, tone: TONOS.amarillo },
    { id: "notas", label: "Notas de crédito", icon: <FileMinus2 className="h-[17px] w-[17px]" />, badge: nc.length, tone: TONOS.rosa },
    { id: "resumen", label: "Resumen del día", icon: <BarChart3 className="h-[17px] w-[17px]" />, badge: 0, tone: TONOS.verde },
  ];

  function traerPedido(p: PedidoLite) {
    // el pedido entra en una venta nueva, así no pisa la que está en curso
    const v = ventaNueva(numeroProximo(), emisor.ptoVta || 1);
    guardarLista([...ventas, v]);
    setActiva(v.id);
    setNuevaId(v.id);
    setPedido(p);
    setTab("mostrador");
    setAviso(`Pedido #${p.id} cargado en una venta nueva.`);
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
    setMotivo("Anulación total");
    setDialogo({ tipo: "anular", doc: d });
  }

  function anularDeVerdad(d: Doc) {
    store.anularConNota(d.id, motivo.trim() || "Anulación total", emisor.ptoVta || 1);
    setAviso(`Nota de crédito por el total emitida. ${d.numeroFmt} quedó anulada.`);
    setTab("notas");
  }

  function borrar(d: Doc) {
    setDialogo({ tipo: "borrar", doc: d });
  }

  function borrarDeVerdad(d: Doc) {
    store.borrar(d.id);
    setAviso(`${nombreComprobante(d.kind, d.letra)} ${d.numeroFmt} borrada.`);
  }

  /** qué contesta el diálogo según lo que esté abierto */
  function confirmarDialogo() {
    if (!dialogo) return;
    const d = dialogo;
    setDialogo(null);
    if (d.tipo === "descartar") {
      setVentaSaliendo(d.venta.id);
      window.setTimeout(() => {
        descartarDeVerdad(d.venta);
        setVentaSaliendo(null);
      }, 220);
    }
    if (d.tipo === "anular") anularDeVerdad(d.doc);
    if (d.tipo === "borrar") borrarDeVerdad(d.doc);
  }

  return (
    <div className="space-y-4">
      <EstilosMovimiento />
      {/* dock */}
      {/* dock: mismo dibujo que el de la ficha del cliente */}
      <div className="min-w-0 flex-1 overflow-x-auto pb-1 thin-scroll">
        <div
          data-testid="facturacion-dock"
          role="tablist"
          aria-label="Secciones de facturación"
          className="dock-bar mx-auto flex w-max min-w-full items-center justify-between gap-[4px] rounded-[15px] border border-black/10 bg-[#fdfcf9] px-1.5 py-[6px]"
          style={{ boxShadow: "0 6px 16px -10px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.85)" }}
        >
          {tabs.map((t) => {
            const activo = tab === t.id;
            const boton = (
              <button
                type="button"
                role="tab"
                aria-selected={activo}
                data-dock={t.label}
                onClick={() => setTab(t.id)}
                title={t.label}
                style={{ transformOrigin: "50% 100%" }}
                className={`dock-item group relative flex shrink-0 items-center gap-[7px] px-[9px] py-[5px] transition-[transform,background-color,color] duration-150 hover:[transform:scale(1.04)] ${
                  t.id === "mostrador" ? "rounded-l-[11px] rounded-r-none" : "rounded-[11px]"
                } ${
                  activo ? "bg-navy text-white shadow-[0_2px_6px_rgba(0,0,0,.25)]" : "text-gray-600 hover:bg-black/[0.055] hover:text-gray-900"
                }`}
              >
                <span
                  className={`relative flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[8px] ${
                    activo ? `mv-pop ${t.tone}` : "bg-gradient-to-b from-[#f4f1ea] to-[#e7e3d8] text-[#a8a29e]"
                  } ${activo ? "" : "shadow-[0_1px_3px_rgba(0,0,0,.18),inset_0_1px_0_rgba(255,255,255,.35)]"}`}
                >
                  {t.icon}
                  {t.badge > 0 && (
                    <span
                      data-badge={t.badge}
                      className="pointer-events-none absolute -right-[7px] -top-[6px] z-10 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#e11d48] px-[3px] text-[9px] font-black leading-none text-white shadow-[0_1px_3px_rgba(0,0,0,.35)] ring-2 ring-white"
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

            // el + sale del borde derecho de Mostrador, como una sola pieza con el botón
            if (t.id !== "mostrador") return <Fragment key={t.id}>{boton}</Fragment>;

            return (
              <div key={t.id} className="flex shrink-0 items-stretch">
                {boton}
                <button
                  type="button"
                  onClick={abrirVenta}
                  title="Abrir otra venta sin cerrar esta"
                  aria-label="Abrir otra venta"
                  className={`dock-item ml-0 flex w-[27px] shrink-0 items-center justify-center rounded-r-[11px] border-l transition-all duration-200 hover:bg-yellow hover:text-ink active:scale-95 ${
                    activo
                      ? "border-white/25 bg-navy text-white/85 hover:border-yellow"
                      : "border-black/10 text-gray-500 hover:border-ink"
                  }`}
                >
                  <Plus className="h-[15px] w-[15px]" strokeWidth={3} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* todo lo de abajo entra animado al cambiar de pestaña */}
      <div className={`space-y-4 ${animTab ? "mv-subir" : ""}`}>
      {aviso && (
        <div className="mv-bajar flex items-start gap-2 rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-[12px] font-semibold text-brand-dark">
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="flex-1">{aviso}</p>
          <button type="button" onClick={() => setAviso(null)} className="text-[11px] underline">
            cerrar
          </button>
        </div>
      )}

      {/* solapas de las ventas en proceso: sólo aparecen cuando hay más de una
          (o sea, cuando tocaste el +). Con una sola venta no se muestra nada. */}
      {tab === "mostrador" && ventas.length > 1 && (
        <div
          role="tablist"
          aria-label="Ventas en proceso"
          style={{ marginTop: aviso ? 0 : -15 }}
          className="flex items-start gap-1 overflow-x-auto pb-0 pl-2 thin-scroll"
        >
          {ventas.map((v) => {
            const on = v.id === activa;
            const nombre = nombreVenta(v);
            return (
              <div
                key={v.id}
                data-venta={nombre}
                className={`flex shrink-0 items-center gap-1.5 rounded-b-[10px] border border-t-0 px-2 pb-1.5 pt-1 transition-[background-color,color,transform] duration-200 ${
                  on
                    ? "border-brand bg-brand text-white shadow-[0_3px_8px_-5px_rgba(0,0,0,.45)]"
                    : "border-black/10 bg-[#f1eee5] text-gray-500 hover:translate-y-[1px] hover:bg-[#f7f4ec]"
                } ${v.id === ventaSaliendo ? "mv-colapsa" : v.id === nuevaId ? "mv-desplegar" : ""}`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => irAVenta(v.id)}
                  title={on ? `${nombre} — la que estás usando` : `Seguir con ${nombre}`}
                  className="flex max-w-[200px] items-center gap-1.5"
                >
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${on ? "bg-white" : "bg-gray-400"}`} />
                  <span className={`truncate text-[11.5px] leading-none ${on ? "font-extrabold text-white" : "font-bold"}`}>
                    {nombre}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-[2px] font-mono text-[9px] font-bold ${
                      on ? "bg-white/25 text-white" : "bg-black/[0.06] text-gray-500"
                    }`}
                  >
                    {v.datos.items.length} art.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => descartarVenta(v)}
                  title={`Descartar ${nombre}`}
                  aria-label={`Descartar ${nombre}`}
                  className={`flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full transition ${
                    on ? "text-white/80 hover:bg-white hover:text-brand-dark" : "text-gray-400 hover:bg-[#e11d48] hover:text-white"
                  }`}
                >
                  <X className="h-3 w-3" strokeWidth={3} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* el mostrador queda montado siempre: si cambiás de pestaña no se pierde la carga */}
      <div className={tab === "mostrador" ? "" : "hidden"}>
        {ventaActiva ? (
          <Mostrador
            key={ventaActiva.id}
            productos={productos}
            clientes={clientes}
            emisor={emisor}
            store={store}
            pedidoInicial={pedido}
            onLimpiarPedido={() => setPedido(null)}
            onIrA={(t) => setTab(t as TabId)}
            borrador={ventaActiva.datos}
            onCambio={cambiarVenta}
          />
        ) : null}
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
          <Vacio>Todavía no hay facturas. Hacé la primera en el Mostrador.</Vacio>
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

      {/* diálogos de la app (estilo iOS): nada de popups del navegador */}
      <Dialogo
        abierto={dialogo?.tipo === "descartar"}
        titulo={dialogo?.tipo === "descartar" ? `Descartar "${nombreVenta(dialogo.venta)}"` : ""}
        mensaje={
          dialogo?.tipo === "descartar"
            ? dialogo.venta.id === activa
              ? "Es la venta que estás usando: se pierde lo que tenías cargado."
              : "Se pierde lo cargado en esa venta. La que estás usando no se toca."
            : ""
        }
        textoOk="Descartar"
        peligro
        onOk={confirmarDialogo}
        onCancel={() => setDialogo(null)}
      />

      <Dialogo
        abierto={dialogo?.tipo === "borrar"}
        titulo={dialogo?.tipo === "borrar" ? `¿Borrar ${nombreComprobante(dialogo.doc.kind, dialogo.doc.letra)}?` : ""}
        mensaje={
          dialogo?.tipo === "borrar"
            ? `${dialogo.doc.numeroFmt} se saca de la simulación. Esto no toca la base.`
            : ""
        }
        textoOk="Borrar"
        peligro
        onOk={confirmarDialogo}
        onCancel={() => setDialogo(null)}
      />

      <DialogoTexto
        abierto={dialogo?.tipo === "anular"}
        titulo={dialogo?.tipo === "anular" ? `Anular ${dialogo.doc.numeroFmt}` : ""}
        mensaje="Se emite una nota de crédito por el total. Escribí el motivo."
        valor={motivo}
        onCambio={setMotivo}
        placeholder="Anulación total"
        textoOk="Emitir nota"
        onOk={confirmarDialogo}
        onCancel={() => setDialogo(null)}
      />
    </div>
  );
}
