"use client";

/**
 * Mostrador (versión simple).
 *
 * La idea es que se entienda de una: tres pasos, un solo campo y un solo
 * botón grande al final.
 *
 *   1. Cargá los productos   → un campo que sirve para escanear Y para buscar
 *   2. ¿Para quién es?       → consumidor final por defecto
 *   3. Emitir                → tipo, letra, total y listo
 *
 * Lo que casi no se usa (fecha, punto de venta, medio de pago, observaciones,
 * precio/descuento/IVA de cada renglón) está plegado en "Más opciones", así
 * no compite con lo importante.
 */

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Pencil, Plus, Printer, ScanLine, Trash2, X } from "lucide-react";
import { BotonCamara, usePistola } from "./LectorCodigos";
import { imprimir, type Emisor } from "./impresion";
import type { FacturacionStore } from "./almacen";
import {
  ALICUOTAS,
  COND_IVA,
  CONSUMIDOR_FINAL,
  MEDIOS_PAGO,
  cuitValido,
  fechaCorta,
  hoyISO,
  lineaCents,
  nombreComprobante,
  nuevoId,
  plata,
  precioACents,
  revisarAntesDeEmitir,
  totalesDe,
  type Alicuota,
  type Cliente,
  type Doc,
  type DocKind,
  type Item,
  type Letra,
} from "./tipos";

export type ProdLite = {
  id: number;
  sku: string | null;
  name: string;
  price: number;
  unit: string;
  brand: string | null;
  stock: number;
};

export type CliLite = {
  id: number;
  name: string;
  cuit: string | null;
  ivaCond: number | null;
  email: string;
  phone: string | null;
  city: string | null;
  address: string | null;
};

export type PedidoLite = {
  id: number;
  userId: number;
  cliente: string;
  status: string;
  total: number;
  createdAt: string;
  items: { productId: number | null; name: string; unit: string | null; price: number; qty: number }[];
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const soloDigitos = (s: string) => s.replace(/\D/g, "");

function clienteDesde(c: CliLite): Cliente {
  const doc = (c.cuit ?? "").replace(/\D/g, "");
  return {
    id: c.id,
    name: c.name,
    doc,
    docTipo: doc.length === 11 ? 80 : doc.length > 0 ? 96 : 99,
    condIva: c.ivaCond ?? (doc.length === 11 ? 1 : 5),
    email: c.email || null,
    phone: c.phone,
    address: [c.address, c.city].filter(Boolean).join(", ") || null,
  };
}

/** Título de paso: número chico + texto grande. */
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

export default function Mostrador({
  productos,
  clientes,
  emisor,
  store,
  pedidoInicial,
  onLimpiarPedido,
  onIrA,
}: {
  productos: ProdLite[];
  clientes: CliLite[];
  emisor: Emisor;
  store: FacturacionStore;
  pedidoInicial: PedidoLite | null;
  onLimpiarPedido: () => void;
  onIrA: (tab: string) => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [cliente, setCliente] = useState<Cliente>(CONSUMIDOR_FINAL);
  const [entrada, setEntrada] = useState("");
  const [eligiendoCliente, setEligiendoCliente] = useState(false);
  const [buscaCliente, setBuscaCliente] = useState("");
  const [kind, setKind] = useState<DocKind>("factura");
  const [letra, setLetra] = useState<Letra>("B");
  const [fecha, setFecha] = useState(hoyISO());
  const [ptoVta, setPtoVta] = useState(emisor.ptoVta || 1);
  const [medioPago, setMedioPago] = useState(MEDIOS_PAGO[0]);
  const [obs, setObs] = useState("");
  const [formato, setFormato] = useState<"ticket" | "a4">("a4");
  const [editando, setEditando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [ultimo, setUltimo] = useState<Doc | null>(null);
  const [origenPedido, setOrigenPedido] = useState<number | null>(null);

  /* -------- un pedido del sitio entra cargado al mostrador -------- */
  useEffect(() => {
    if (!pedidoInicial) return;
    const cli = clientes.find((c) => c.id === pedidoInicial.userId);
    if (cli) setCliente(clienteDesde(cli));
    setItems(
      pedidoInicial.items.map((it) => ({
        key: nuevoId("it"),
        productId: it.productId,
        sku: productos.find((p) => p.id === it.productId)?.sku ?? null,
        name: it.name,
        unit: it.unit ?? "unidad",
        qty: it.qty,
        precioCents: Math.round(it.price * 100),
        iva: 21,
        descPct: 0,
      })),
    );
    setOrigenPedido(pedidoInicial.id);
    setAviso({ tipo: "ok", texto: `Listo: el pedido #${pedidoInicial.id} ya está cargado abajo.` });
    onLimpiarPedido();
  }, [pedidoInicial, clientes, productos, onLimpiarPedido]);

  const totales = useMemo(() => totalesDe(items, letra), [items, letra]);
  const faltan = useMemo(() => revisarAntesDeEmitir(kind, letra, items, cliente), [kind, letra, items, cliente]);

  const sugerencias = useMemo(() => {
    const q = norm(entrada.trim());
    if (q.length < 2) return [];
    return productos
      .filter((p) => norm(p.name).includes(q) || norm(p.sku ?? "").includes(q) || norm(p.brand ?? "").includes(q))
      .slice(0, 6);
  }, [entrada, productos]);

  const clientesFiltrados = useMemo(() => {
    const q = norm(buscaCliente.trim());
    if (!q) return clientes.slice(0, 6);
    return clientes.filter((c) => norm(c.name).includes(q) || norm(c.cuit ?? "").includes(q)).slice(0, 6);
  }, [buscaCliente, clientes]);

  /* ------------------------------ productos ------------------------------ */
  function agregar(p: ProdLite, cant = 1) {
    setAviso(null);
    setUltimo(null);
    setItems((prev) => {
      const i = prev.findIndex((x) => x.productId === p.id);
      if (i >= 0) {
        const copia = [...prev];
        copia[i] = { ...copia[i], qty: copia[i].qty + cant };
        return copia;
      }
      return [
        ...prev,
        {
          key: nuevoId("it"),
          productId: p.id,
          sku: p.sku,
          name: p.name,
          unit: p.unit,
          qty: cant,
          precioCents: Math.round(p.price * 100),
          iva: 21,
          descPct: 0,
        },
      ];
    });
    setEntrada("");
  }

  /** Lo que llega del lector (pistola o cámara) o de apretar Enter. */
  function interpretar(texto: string) {
    const limpio = texto.trim();
    if (!limpio) return;
    const dig = soloDigitos(limpio);

    const porCodigo =
      productos.find((p) => (p.sku ?? "").trim() === limpio) ??
      productos.find((p) => (p.sku ?? "").trim().toLowerCase() === limpio.toLowerCase()) ??
      (dig.length >= 5
        ? (productos.find((p) => soloDigitos(p.sku ?? "") === dig) ??
          productos.find((p) => soloDigitos(p.sku ?? "").replace(/^0+/, "") === dig.replace(/^0+/, "")))
        : undefined);
    if (porCodigo) {
      agregar(porCodigo);
      return;
    }

    const porNombre = sugerencias[0];
    if (porNombre) {
      agregar(porNombre);
      return;
    }

    setAviso({
      tipo: "error",
      texto: `No encontré "${limpio}". Probá con una parte del nombre, o cargale el código al producto en Productos.`,
    });
  }

  usePistola((codigo) => interpretar(codigo));

  function cambiar(key: string, patch: Partial<Item>) {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  /* ------------------------------- emitir ------------------------------- */
  function emitir(imprimirDespues: boolean) {
    if (faltan.length > 0) {
      setAviso({ tipo: "error", texto: faltan.join(" · ") });
      return;
    }
    const doc = store.emitir({
      kind,
      letra: kind === "remito" ? "C" : letra,
      ptoVta,
      cliente,
      items,
      fecha,
      medioPago: kind === "remito" ? "" : medioPago,
      observaciones: obs,
      origen: origenPedido ? { tipo: "pedido", ref: origenPedido, label: `Pedido #${origenPedido}` } : null,
    });
    setUltimo(doc);
    setItems([]);
    setObs("");
    setOrigenPedido(null);
    setAviso(null);
    if (imprimirDespues) imprimir(doc, emisor, formato);
  }

  const puede = items.length > 0 && faltan.length === 0;
  const esFactura = kind === "factura";

  return (
    <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
      {/* ============================ PASO 1 ============================ */}
      <div className="space-y-3">
        <div className="card p-4">
          <Paso n={1}>Cargá los productos</Paso>

          <div className="relative">
            <ScanLine className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
            <input
              value={entrada}
              onChange={(e) => setEntrada(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  interpretar(entrada);
                }
              }}
              placeholder="Escaneá el código o escribí el nombre"
              className="input h-12 pl-11 text-[15px]"
              aria-label="Escaneá el código o escribí el nombre del producto"
              autoComplete="off"
            />
            {entrada && (
              <button
                type="button"
                onClick={() => setEntrada("")}
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 hover:bg-[#f1ede2]"
                aria-label="Limpiar"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <BotonCamara onCodigo={interpretar} />
            <p className="text-[11.5px] leading-tight text-gray-500">
              Con la pistola no hace falta tocar nada: apuntá y dispará.
            </p>
          </div>

          {sugerencias.length > 0 && (
            <div className="mt-2 overflow-hidden rounded-xl border border-[#eae5da] bg-white shadow-sm">
              {sugerencias.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => agregar(p)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition hover:bg-[#fffbe8]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-ink">{p.name}</span>
                    <span className="block truncate font-mono text-[10.5px] text-gray-500">
                      {p.sku ? `${p.sku} · ` : ""}
                      {p.brand ?? "sin marca"}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[13px] font-bold text-ink">${p.price.toLocaleString("es-AR")}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {aviso && (
          <div
            role="status"
            className={`rounded-xl border px-3 py-2 text-[12px] font-semibold ${
              aviso.tipo === "ok" ? "border-brand/30 bg-brand-soft text-brand-dark" : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {aviso.texto}
          </div>
        )}

        {/* lista de lo cargado */}
        {items.length === 0 ? (
          <div className="card px-4 py-10 text-center">
            <Plus className="mx-auto h-7 w-7 text-gray-300" />
            <p className="mt-2 text-[13px] font-semibold text-gray-500">
              Todavía no cargaste nada. Escaneá el primer producto y aparece acá.
            </p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <ul>
              {items.map((it) => {
                const abierto = editando === it.key;
                return (
                  <li key={it.key} className="border-b border-[#f0ece1] last:border-0">
                    <div className="flex items-center gap-2 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-ink">{it.name}</p>
                        <p className="truncate text-[11px] text-gray-500">
                          {plata(it.precioCents)} c/u
                          {it.descPct > 0 ? ` · ${it.descPct}% off` : ""}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center rounded-lg border border-[#e0dbcd]">
                        <button
                          type="button"
                          className="h-8 w-7 text-[16px] font-bold text-gray-600 hover:bg-[#f6f3ea]"
                          onClick={() => cambiar(it.key, { qty: Math.max(0, it.qty - 1) })}
                          aria-label="restar"
                        >
                          −
                        </button>
                        <input
                          value={it.qty}
                          onChange={(e) => cambiar(it.key, { qty: Math.max(0, Number(soloDigitos(e.target.value)) || 0) })}
                          className="w-9 border-0 bg-transparent text-center font-mono text-[13px] outline-none"
                          inputMode="numeric"
                          aria-label={`cantidad de ${it.name}`}
                        />
                        <button
                          type="button"
                          className="h-8 w-7 text-[16px] font-bold text-gray-600 hover:bg-[#f6f3ea]"
                          onClick={() => cambiar(it.key, { qty: it.qty + 1 })}
                          aria-label="sumar"
                        >
                          +
                        </button>
                      </div>

                      <span className="w-[86px] shrink-0 text-right font-mono text-[13.5px] font-extrabold text-ink">
                        {plata(lineaCents(it))}
                      </span>

                      <button
                        type="button"
                        onClick={() => setEditando(abierto ? null : it.key)}
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-[#f1ede2] ${
                          abierto ? "bg-[#f1ede2] text-ink" : "text-gray-400"
                        }`}
                        aria-label={`editar ${it.name}`}
                        title="Cambiar precio, descuento o IVA"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((i) => i.key !== it.key))}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`quitar ${it.name}`}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {abierto && (
                      <div className="grid gap-2 bg-[#fffdf7] px-3 pb-3 pt-1 sm:grid-cols-3">
                        <label className="block">
                          <span className="label">Precio unitario</span>
                          <input
                            key={`p-${it.key}-${it.precioCents}`}
                            defaultValue={(it.precioCents / 100).toFixed(2).replace(".", ",")}
                            onBlur={(e) => cambiar(it.key, { precioCents: precioACents(e.target.value) })}
                            className="input font-mono text-[13px]"
                            inputMode="decimal"
                          />
                        </label>
                        <label className="block">
                          <span className="label">Descuento %</span>
                          <input
                            key={`d-${it.key}-${it.descPct}`}
                            defaultValue={it.descPct || ""}
                            onBlur={(e) =>
                              cambiar(it.key, { descPct: Math.min(100, Math.max(0, Number(soloDigitos(e.target.value)) || 0)) })
                            }
                            placeholder="0"
                            className="input font-mono text-[13px]"
                            inputMode="numeric"
                          />
                        </label>
                        <label className="block">
                          <span className="label">IVA</span>
                          <select
                            value={it.iva}
                            onChange={(e) => cambiar(it.key, { iva: Number(e.target.value) as Alicuota })}
                            className="input text-[13px]"
                          >
                            {ALICUOTAS.map((a) => (
                              <option key={a} value={a}>
                                {a}%
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center justify-between gap-2 border-t border-[#eae5da] bg-[#faf8f2] px-3 py-2">
              <span className="text-[11.5px] font-semibold text-gray-600">
                {items.length} producto{items.length === 1 ? "" : "s"} · {totales.unidades} unidad
                {totales.unidades === 1 ? "" : "es"}
              </span>
              <button
                type="button"
                onClick={() => setItems([])}
                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-red-600 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" /> vaciar
              </button>
            </div>
          </div>
        )}

        {origenPedido && (
          <p className="text-[11.5px] font-semibold text-brand-dark">
            Este comprobante viene del pedido #{origenPedido} de la tienda.
          </p>
        )}
      </div>

      {/* ====================== PASO 2 y 3 (columna) ====================== */}
      <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="card p-4">
          <Paso n={2}>¿Para quién es?</Paso>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#eae5da] bg-[#fffdf7] px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-bold text-ink">{cliente.name}</p>
              <p className="truncate font-mono text-[11px] text-gray-600">
                {cliente.doc ? `${cliente.doc} · ` : ""}
                {COND_IVA[cliente.condIva] ?? ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEligiendoCliente((v) => !v);
                setBuscaCliente("");
              }}
              className="shrink-0 text-[11.5px] font-bold text-brand-dark hover:underline"
            >
              {eligiendoCliente ? "listo" : "cambiar"}
            </button>
          </div>

          {eligiendoCliente && (
            <div className="mt-2">
              <input
                value={buscaCliente}
                onChange={(e) => setBuscaCliente(e.target.value)}
                placeholder="Nombre o CUIT"
                className="input text-[13px]"
                aria-label="Buscar cliente"
              />
              <div className="mt-1 max-h-52 overflow-y-auto rounded-xl border border-[#eae5da] bg-white">
                <button
                  type="button"
                  onClick={() => {
                    setCliente(CONSUMIDOR_FINAL);
                    setEligiendoCliente(false);
                  }}
                  className="flex w-full flex-col items-start border-b border-[#f0ece1] px-3 py-1.5 text-left hover:bg-[#fffbe8]"
                >
                  <span className="text-[12.5px] font-semibold text-ink">Consumidor final</span>
                  <span className="text-[10.5px] text-gray-500">sin datos</span>
                </button>
                {clientesFiltrados.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCliente(clienteDesde(c));
                      setEligiendoCliente(false);
                    }}
                    className="flex w-full flex-col items-start px-3 py-1.5 text-left hover:bg-[#fffbe8]"
                  >
                    <span className="truncate text-[12.5px] font-semibold text-ink">{c.name}</span>
                    <span className="truncate font-mono text-[10.5px] text-gray-500">
                      {c.cuit ?? "sin CUIT"} · {COND_IVA[c.ivaCond ?? 5] ?? ""}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* la factura A es la única que pide datos: se muestran sólo ahí */}
          {esFactura && letra === "A" && (
            <div className="mt-2 grid gap-2">
              <input
                value={cliente.name === CONSUMIDOR_FINAL.name ? "" : cliente.name}
                onChange={(e) => setCliente({ ...cliente, name: e.target.value })}
                placeholder="Razón social"
                className="input text-[13px]"
                aria-label="Razón social"
              />
              <input
                value={cliente.doc}
                onChange={(e) => setCliente({ ...cliente, doc: e.target.value.replace(/\D/g, "").slice(0, 11), docTipo: 80 })}
                placeholder="CUIT"
                className={`input font-mono text-[13px] ${cliente.doc && !cuitValido(cliente.doc) ? "border-red-400" : ""}`}
                inputMode="numeric"
                aria-label="CUIT"
              />
              {cliente.doc && !cuitValido(cliente.doc) && (
                <p className="text-[11px] font-semibold text-red-600">Ese CUIT no cierra: revisá el último número.</p>
              )}
            </div>
          )}
        </div>

        <div className="card p-4">
          <Paso n={3}>Emitir</Paso>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setKind("factura")}
              className={`rounded-xl border py-2 text-[13px] font-bold transition ${
                esFactura ? "border-ink bg-ink text-white" : "border-[#e0dbcd] bg-white text-gray-600 hover:border-ink"
              }`}
            >
              Factura
            </button>
            <button
              type="button"
              onClick={() => setKind("remito")}
              className={`rounded-xl border py-2 text-[13px] font-bold transition ${
                !esFactura ? "border-ink bg-ink text-white" : "border-[#e0dbcd] bg-white text-gray-600 hover:border-ink"
              }`}
            >
              Remito
            </button>
          </div>

          {esFactura && (
            <div className="mt-2 flex items-center gap-1.5">
              <span className="text-[11.5px] font-semibold text-gray-500">Letra</span>
              {(["A", "B", "C"] as Letra[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLetra(l)}
                  className={`h-8 w-8 rounded-lg border text-[13px] font-black transition ${
                    letra === l ? "border-ink bg-yellow text-ink" : "border-[#e0dbcd] bg-white text-gray-500 hover:border-ink"
                  }`}
                  title={l === "A" ? "Responsable inscripto, discrimina IVA" : l === "B" ? "Consumidor final" : "Monotributo"}
                >
                  {l}
                </button>
              ))}
              <span className="ml-1 text-[11px] leading-tight text-gray-500">
                {letra === "A" ? "discrimina IVA" : letra === "B" ? "consumidor final" : "monotributo"}
              </span>
            </div>
          )}

          <div className="mt-3 flex items-end justify-between border-t border-[#eae5da] pt-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-gray-500">Total</span>
            <span className="font-mono text-[26px] font-extrabold leading-none text-ink">{plata(totales.totalCents)}</span>
          </div>

          <button type="button" disabled={!puede} onClick={() => emitir(true)} className="btn-primary mt-3 h-12 w-full bg-brand text-[15px] text-white hover:bg-brand-dark">
            <Printer className="h-4 w-4" />
            {esFactura ? "Emitir e imprimir" : "Hacer remito e imprimir"}
          </button>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={!puede}
              onClick={() => emitir(false)}
              className="text-[11.5px] font-semibold text-gray-500 underline-offset-2 hover:text-ink hover:underline disabled:opacity-40"
            >
              sin imprimir
            </button>
            <button
              type="button"
              onClick={() => setFormato(formato === "a4" ? "ticket" : "a4")}
              className="text-[11.5px] font-semibold text-gray-500 hover:text-ink"
              title="Cambiar el tamaño de hoja"
            >
              {formato === "a4" ? "hoja A4" : "ticket 80"} · cambiar
            </button>
          </div>

          {!puede && items.length > 0 && faltan.length > 0 && (
            <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-red-700">
              Falta: {faltan.join(" · ")}
            </p>
          )}

          <details className="mt-3 border-t border-[#eae5da] pt-2">
            <summary className="flex cursor-pointer items-center gap-1 text-[11.5px] font-semibold text-gray-500 hover:text-ink">
              <ChevronDown className="h-3.5 w-3.5" /> Más opciones
            </summary>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="block">
                <span className="label">Fecha</span>
                <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="input font-mono text-[12.5px]" />
              </label>
              <label className="block">
                <span className="label">Punto de venta</span>
                <input
                  value={ptoVta}
                  onChange={(e) => setPtoVta(Math.max(1, Number(soloDigitos(e.target.value)) || 1))}
                  className="input font-mono text-[12.5px]"
                  inputMode="numeric"
                />
              </label>
              {esFactura && (
                <label className="col-span-2 block">
                  <span className="label">Medio de pago</span>
                  <select value={medioPago} onChange={(e) => setMedioPago(e.target.value)} className="input text-[12.5px]">
                    {MEDIOS_PAGO.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="col-span-2 block">
                <span className="label">Observaciones</span>
                <textarea
                  value={obs}
                  onChange={(e) => setObs(e.target.value)}
                  rows={2}
                  className="input resize-none text-[12.5px]"
                  placeholder="Opcional"
                />
              </label>
            </div>
          </details>
        </div>

        {/* resultado: qué se emitió y qué se puede hacer ahora */}
        {ultimo && (
          <div className="card border-brand/40 bg-brand-soft p-4">
            <p className="flex items-center gap-1.5 text-[12px] font-bold text-brand-dark">
              <Check className="h-4 w-4" /> Listo, quedó emitido
            </p>
            <p className="mt-1 text-[14px] font-extrabold text-ink">
              {nombreComprobante(ultimo.kind, ultimo.letra)} {ultimo.numeroFmt}
            </p>
            <p className="font-mono text-[11.5px] text-gray-600">
              {fechaCorta(ultimo.fecha)} · {plata(ultimo.totalCents)}
              {ultimo.cae ? ` · control ${ultimo.cae}` : ""}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" className="btn-outline h-9" onClick={() => imprimir(ultimo, emisor, "ticket")}>
                Ticket
              </button>
              <button type="button" className="btn-outline h-9" onClick={() => imprimir(ultimo, emisor, "a4")}>
                A4
              </button>
              <button
                type="button"
                className="btn-outline h-9"
                onClick={() => onIrA(ultimo.kind === "remito" ? "remitos" : "comprobantes")}
              >
                Ver en la lista
              </button>
            </div>
          </div>
        )}

        {cliente.name !== CONSUMIDOR_FINAL.name && esFactura && letra !== "A" && (
          <p className="px-1 text-[11px] leading-snug text-gray-500">
            Con datos del cliente cargados conviene factura A; la B se usa para consumidor final.
          </p>
        )}
      </div>
    </div>
  );
}
