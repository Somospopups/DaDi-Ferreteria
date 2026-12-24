"use client";

/**
 * Pestaña "Mostrador": cargar un comprobante y emitirlo.
 *
 * Se arma como una mesa de mostrador: a la izquierda entran los productos
 * (pistola, cámara o buscador), a la derecha se elige el cliente, el tipo de
 * comprobante y se emite. Emitir acá NO toca la base ni ARCA: el documento
 * queda en el navegador, con CAE simulado y la leyenda de simulación.
 */

import { useEffect, useMemo, useState } from "react";
import { Check, Printer, Receipt, ScanLine, Trash2, Truck, X } from "lucide-react";
import LectorCodigos from "./LectorCodigos";
import { imprimir, type Emisor } from "./impresion";
import type { FacturacionStore } from "./almacen";
import {
  COND_IVA,
  MEDIOS_PAGO,
  CONSUMIDOR_FINAL,
  ALICUOTAS,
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
  const [buscaCliente, setBuscaCliente] = useState("");
  const [busca, setBusca] = useState("");
  const [kind, setKind] = useState<DocKind>("factura");
  const [letra, setLetra] = useState<Letra>("B");
  const [fecha, setFecha] = useState(hoyISO());
  const [ptoVta, setPtoVta] = useState(emisor.ptoVta || 1);
  const [medioPago, setMedioPago] = useState(MEDIOS_PAGO[0]);
  const [obs, setObs] = useState("");
  const [formato, setFormato] = useState<"ticket" | "a4">("a4");
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [ultimo, setUltimo] = useState<Doc | null>(null);
  const [origenPedido, setOrigenPedido] = useState<number | null>(null);

  /* ------------------------- traer un pedido web ------------------------- */
  useEffect(() => {
    if (!pedidoInicial) return;
    const cli = clientes.find((c) => c.id === pedidoInicial.userId);
    if (cli) setCliente(clienteDesde(cli));
    const lineas: Item[] = pedidoInicial.items.map((it) => ({
      key: nuevoId("it"),
      productId: it.productId,
      sku: productos.find((p) => p.id === it.productId)?.sku ?? null,
      name: it.name,
      unit: it.unit ?? "unidad",
      qty: it.qty,
      precioCents: Math.round(it.price * 100),
      iva: 21,
      descPct: 0,
    }));
    setItems(lineas);
    setOrigenPedido(pedidoInicial.id);
    setAviso({ tipo: "ok", texto: `Traído el pedido #${pedidoInicial.id} con ${lineas.length} renglón(es).` });
    onLimpiarPedido();
  }, [pedidoInicial, clientes, productos, onLimpiarPedido]);

  const totales = useMemo(() => totalesDe(items, letra), [items, letra]);
  const faltan = useMemo(
    () => revisarAntesDeEmitir(kind, letra, items, cliente),
    [kind, letra, items, cliente],
  );

  const resultados = useMemo(() => {
    const q = norm(busca.trim());
    if (!q) return [];
    return productos
      .filter((p) => norm(p.name).includes(q) || norm(p.sku ?? "").includes(q) || norm(p.brand ?? "").includes(q))
      .slice(0, 8);
  }, [busca, productos]);

  const clientesFiltrados = useMemo(() => {
    const q = norm(buscaCliente.trim());
    if (!q) return [];
    return clientes.filter((c) => norm(c.name).includes(q) || norm(c.cuit ?? "").includes(q)).slice(0, 6);
  }, [buscaCliente, clientes]);

  /* ------------------------------ líneas ------------------------------ */
  function agregar(p: ProdLite, qty = 1) {
    setAviso(null);
    setItems((prev) => {
      const i = prev.findIndex((x) => x.productId === p.id);
      if (i >= 0) {
        const copia = [...prev];
        copia[i] = { ...copia[i], qty: copia[i].qty + qty };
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
          qty,
          precioCents: Math.round(p.price * 100),
          iva: 21,
          descPct: 0,
        },
      ];
    });
    setBusca("");
  }

  function porCodigo(codigo: string) {
    const limpio = codigo.trim();
    const dig = soloDigitos(limpio);
    const encontrado =
      productos.find((p) => (p.sku ?? "").trim() === limpio) ??
      productos.find((p) => (p.sku ?? "").trim().toLowerCase() === limpio.toLowerCase()) ??
      (dig.length >= 6
        ? productos.find((p) => soloDigitos(p.sku ?? "") === dig) ??
          productos.find((p) => soloDigitos(p.sku ?? "").replace(/^0+/, "") === dig.replace(/^0+/, ""))
        : undefined);

    if (encontrado) {
      agregar(encontrado);
      setAviso({ tipo: "ok", texto: `${encontrado.name} agregado.` });
      return;
    }
    setAviso({
      tipo: "error",
      texto: `El código ${limpio} no está cargado en ningún producto. Buscalo por nombre o cargale el código al producto.`,
    });
    setBusca(limpio);
  }

  function cambiar(key: string, patch: Partial<Item>) {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  function quitar(key: string) {
    setItems((prev) => prev.filter((i) => i.key !== key));
  }

  /* ------------------------------ emitir ------------------------------ */
  function emitirEImprimir(imprimirDespues: boolean) {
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
    if (!doc) return;
    setUltimo(doc);
    setItems([]);
    setObs("");
    setOrigenPedido(null);
    setAviso({
      tipo: "ok",
      texto: `${nombreComprobante(doc.kind, doc.letra)} ${doc.numeroFmt} emitida (simulada) por ${plata(doc.totalCents)}.`,
    });
    if (imprimirDespues) imprimir(doc, emisor, formato);
  }

  const puedeEmitir = items.length > 0 && faltan.length === 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
      {/* ------------------------------- carga ------------------------------- */}
      <div className="space-y-3">
        <div className="card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
              <ScanLine className="h-4 w-4" /> Cargar productos
            </h3>
            {origenPedido && (
              <span className="rounded-full bg-brand-light px-2.5 py-1 text-[11px] font-bold text-brand-dark">
                pedido #{origenPedido} cargado
              </span>
            )}
          </div>

          <div className="mt-2.5">
            <LectorCodigos onCodigo={porCodigo} />
          </div>

          <div className="relative mt-2.5">
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="O buscá por nombre, marca o código…"
              className="input"
              aria-label="Buscar producto"
            />
            {resultados.length > 0 && (
              <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-[#eae5da] bg-white shadow-lg">
                {resultados.map((p) => (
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
                        {p.brand ?? "sin marca"} · stock {p.stock}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[13px] font-bold text-ink">${p.price.toLocaleString("es-AR")}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-[#eae5da] px-3 py-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-gray-500">
              {items.length} renglón{items.length === 1 ? "" : "es"} · {totales.unidades} unidad
              {totales.unidades === 1 ? "" : "es"}
            </span>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => setItems([])}
                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-red-600 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" /> vaciar
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <Receipt className="mx-auto h-8 w-8 text-gray-300" />
              <p className="mt-2 text-[13px] font-semibold text-gray-500">
                Todavía no hay productos. Escaneá un código o buscá por nombre.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-[12.5px]">
                <thead>
                  <tr className="bg-[#faf8f2] text-[10px] uppercase tracking-[0.08em] text-gray-500">
                    <th className="px-2.5 py-2 text-left">Producto</th>
                    <th className="w-[70px] px-1 py-2 text-center">Cant.</th>
                    <th className="w-[100px] px-1 py-2 text-right">Precio</th>
                    <th className="w-[62px] px-1 py-2 text-center">Desc.</th>
                    <th className="w-[74px] px-1 py-2 text-center">IVA</th>
                    <th className="w-[100px] px-2 py-2 text-right">Importe</th>
                    <th className="w-[34px]" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={it.key} className="border-t border-[#f0ece1]">
                      <td className="px-2.5 py-1.5">
                        <span className="block font-semibold text-ink">{it.name}</span>
                        <span className="block font-mono text-[10px] text-gray-500">
                          {it.sku ? `${it.sku} · ` : ""}
                          {it.unit}
                        </span>
                      </td>
                      <td className="px-1 py-1.5 text-center">
                        <div className="inline-flex items-center rounded-lg border border-[#e0dbcd]">
                          <button
                            type="button"
                            className="h-7 w-6 text-[15px] font-bold text-gray-600 hover:bg-[#f6f3ea]"
                            onClick={() => cambiar(it.key, { qty: Math.max(0, it.qty - 1) })}
                            aria-label="restar"
                          >
                            −
                          </button>
                          <input
                            value={it.qty}
                            onChange={(e) => cambiar(it.key, { qty: Math.max(0, Number(soloDigitos(e.target.value)) || 0) })}
                            className="w-9 border-0 bg-transparent text-center font-mono text-[12.5px] outline-none"
                            inputMode="numeric"
                            aria-label={`cantidad de ${it.name}`}
                          />
                          <button
                            type="button"
                            className="h-7 w-6 text-[15px] font-bold text-gray-600 hover:bg-[#f6f3ea]"
                            onClick={() => cambiar(it.key, { qty: it.qty + 1 })}
                            aria-label="sumar"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="px-1 py-1.5 text-right">
                        <input
                          defaultValue={(it.precioCents / 100).toFixed(2).replace(".", ",")}
                          key={`p-${it.key}-${it.precioCents}`}
                          onBlur={(e) => cambiar(it.key, { precioCents: precioACents(e.target.value) })}
                          className="w-[88px] rounded-md border border-transparent bg-transparent px-1 py-0.5 text-right font-mono text-[12.5px] hover:border-[#e0dbcd] focus:border-yellow focus:outline-none"
                          inputMode="decimal"
                          aria-label={`precio de ${it.name}`}
                        />
                      </td>
                      <td className="px-1 py-1.5 text-center">
                        <input
                          defaultValue={it.descPct || ""}
                          key={`d-${it.key}-${it.descPct}`}
                          onBlur={(e) => cambiar(it.key, { descPct: Math.min(100, Math.max(0, Number(soloDigitos(e.target.value)) || 0)) })}
                          className="w-9 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-center font-mono text-[12px] hover:border-[#e0dbcd] focus:border-yellow focus:outline-none"
                          placeholder="0"
                          inputMode="numeric"
                          aria-label={`descuento de ${it.name}`}
                        />
                      </td>
                      <td className="px-1 py-1.5 text-center">
                        <select
                          value={it.iva}
                          onChange={(e) => cambiar(it.key, { iva: Number(e.target.value) as Alicuota })}
                          className="rounded-md border border-[#e0dbcd] bg-white px-1 py-0.5 font-mono text-[11.5px]"
                          aria-label={`IVA de ${it.name}`}
                        >
                          {ALICUOTAS.map((a) => (
                            <option key={a} value={a}>
                              {a}%
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono text-[13px] font-bold text-ink">
                        {plata(lineaCents(it))}
                      </td>
                      <td className="pr-1 text-center">
                        <button
                          type="button"
                          onClick={() => quitar(it.key)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-gray-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`quitar ${it.name}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card p-3">
          <label className="label" htmlFor="obs">
            Observaciones del comprobante
          </label>
          <textarea
            id="obs"
            value={obs}
            onChange={(e) => setObs(e.target.value)}
            rows={2}
            className="input resize-none"
            placeholder="Ej.: retira el cliente por el local, se entrega en obra el lunes…"
          />
        </div>
      </div>

      {/* ------------------------------ emisión ------------------------------ */}
      <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="card p-3">
          <h3 className="text-[15px] font-extrabold text-ink">Comprobante</h3>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setKind("factura")}
              className={`rounded-lg border px-2 py-2 text-[12px] font-bold transition ${
                kind === "factura" ? "border-ink bg-ink text-white" : "border-[#e0dbcd] bg-white text-gray-600 hover:border-ink"
              }`}
            >
              Factura
            </button>
            <button
              type="button"
              onClick={() => setKind("remito")}
              className={`rounded-lg border px-2 py-2 text-[12px] font-bold transition ${
                kind === "remito" ? "border-ink bg-ink text-white" : "border-[#e0dbcd] bg-white text-gray-600 hover:border-ink"
              }`}
            >
              Remito
            </button>
            <button
              type="button"
              onClick={() => onIrA("notas")}
              className="rounded-lg border border-[#e0dbcd] bg-white px-2 py-2 text-[12px] font-bold text-gray-600 transition hover:border-ink"
              title="Las notas de crédito se hacen desde una factura"
            >
              Nota de créd.
            </button>
          </div>

          {kind === "factura" && (
            <div className="mt-2">
              <label className="label">Letra</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(["A", "B", "C"] as Letra[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLetra(l)}
                    className={`rounded-lg border py-1.5 text-[13px] font-black transition ${
                      letra === l ? "border-yellow bg-yellow text-ink" : "border-[#e0dbcd] bg-white text-gray-600 hover:border-ink"
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-gray-500">
                {letra === "A" && "Discrimina IVA. Necesita CUIT del cliente responsable inscripto."}
                {letra === "B" && "A consumidor final o monotributo. El IVA no se discrimina."}
                {letra === "C" && "Para monotributistas. Sin IVA discriminado."}
              </p>
            </div>
          )}

          <div className="mt-2 grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="fecha">
                Fecha
              </label>
              <input
                id="fecha"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="input font-mono text-[12.5px]"
              />
            </div>
            <div>
              <label className="label" htmlFor="pto">
                Punto de venta
              </label>
              <input
                id="pto"
                value={ptoVta}
                onChange={(e) => setPtoVta(Math.max(1, Number(soloDigitos(e.target.value)) || 1))}
                className="input font-mono text-[12.5px]"
                inputMode="numeric"
              />
            </div>
          </div>

          {kind === "factura" && (
            <div className="mt-2">
              <label className="label" htmlFor="pago">
                Medio de pago
              </label>
              <select id="pago" value={medioPago} onChange={(e) => setMedioPago(e.target.value)} className="input text-[13px]">
                {MEDIOS_PAGO.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* cliente */}
        <div className="card p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-extrabold text-ink">Cliente</h3>
            <button
              type="button"
              onClick={() => {
                setCliente(CONSUMIDOR_FINAL);
                setBuscaCliente("");
              }}
              className="text-[11.5px] font-semibold text-brand-dark hover:underline"
            >
              consumidor final
            </button>
          </div>

          <div className="mt-2 rounded-lg border border-[#eae5da] bg-[#fffdf7] px-2.5 py-2">
            <p className="text-[13px] font-bold text-ink">{cliente.name}</p>
            <p className="font-mono text-[11px] text-gray-600">
              {cliente.doc ? `${cliente.doc} · ` : ""}
              {COND_IVA[cliente.condIva] ?? ""}
            </p>
          </div>

          <input
            value={buscaCliente}
            onChange={(e) => setBuscaCliente(e.target.value)}
            placeholder="Buscar cliente por nombre o CUIT…"
            className="input mt-2"
            aria-label="Buscar cliente"
          />
          {clientesFiltrados.length > 0 && (
            <div className="mt-1 overflow-hidden rounded-xl border border-[#eae5da] bg-white shadow-sm">
              {clientesFiltrados.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCliente(clienteDesde(c));
                    setBuscaCliente("");
                  }}
                  className="flex w-full flex-col items-start px-3 py-1.5 text-left transition hover:bg-[#fffbe8]"
                >
                  <span className="text-[12.5px] font-semibold text-ink">{c.name}</span>
                  <span className="font-mono text-[10.5px] text-gray-500">
                    {c.cuit ?? "sin CUIT"} · {COND_IVA[c.ivaCond ?? 5] ?? ""}
                  </span>
                </button>
              ))}
            </div>
          )}

          {letra === "A" && (
            <div className="mt-2 grid gap-2">
              <input
                value={cliente.name}
                onChange={(e) => setCliente({ ...cliente, name: e.target.value })}
                placeholder="Razón social"
                className="input text-[13px]"
                aria-label="Razón social"
              />
              <div className="flex gap-2">
                <input
                  value={cliente.doc}
                  onChange={(e) => setCliente({ ...cliente, doc: e.target.value.replace(/\D/g, "").slice(0, 11), docTipo: 80 })}
                  placeholder="CUIT del cliente"
                  className={`input font-mono text-[12.5px] ${
                    cliente.doc && !cuitValido(cliente.doc) ? "border-red-400" : ""
                  }`}
                  inputMode="numeric"
                  aria-label="CUIT"
                />
                <input
                  value={cliente.address ?? ""}
                  onChange={(e) => setCliente({ ...cliente, address: e.target.value })}
                  placeholder="Domicilio"
                  className="input text-[12.5px]"
                  aria-label="Domicilio"
                />
              </div>
              {cliente.doc && !cuitValido(cliente.doc) && (
                <p className="text-[11px] font-semibold text-red-600">El CUIT no cierra: revisá el dígito verificador.</p>
              )}
            </div>
          )}
        </div>

        {/* totales */}
        <div className="card overflow-hidden">
          <div className="space-y-1 px-3 py-2.5 text-[13px]">
            {kind !== "remito" && letra === "A" ? (
              <>
                {totales.porAlicuota.map((a) => (
                  <div key={a.iva} className="flex justify-between text-gray-600">
                    <span>
                      Neto {a.iva}% · IVA {a.iva}%
                    </span>
                    <span className="font-mono">
                      {plata(a.netoCents)} · {plata(a.ivaCents)}
                    </span>
                  </div>
                ))}
              </>
            ) : (
              <div className="flex justify-between text-gray-600">
                <span>IVA contenido</span>
                <span className="font-mono">{plata(totales.ivaCents)}</span>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-[#eae5da] bg-[#fffbe8] px-3 py-3">
            <span className="text-[12px] font-bold uppercase tracking-[0.12em] text-gray-600">Total</span>
            <span className="font-mono text-[22px] font-extrabold leading-none text-ink">{plata(totales.totalCents)}</span>
          </div>
        </div>

        {faltan.length > 0 && items.length > 0 && (
          <ul className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
            {faltan.map((f) => (
              <li key={f}>· {f}</li>
            ))}
          </ul>
        )}

        <div className="card p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-gray-500">Imprimir en</span>
            <div className="inline-flex overflow-hidden rounded-lg border border-[#e0dbcd]">
              {(["ticket", "a4"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormato(f)}
                  className={`px-2.5 py-1 text-[11.5px] font-bold ${formato === f ? "bg-ink text-white" : "bg-white text-gray-600"}`}
                >
                  {f === "ticket" ? "Ticket 80" : "A4"}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={!puedeEmitir}
            onClick={() => emitirEImprimir(true)}
            className="btn-primary h-11 w-full bg-brand text-white hover:bg-brand-dark"
          >
            <Printer className="h-4 w-4" />
            Emitir e imprimir
          </button>
          <button
            type="button"
            disabled={!puedeEmitir}
            onClick={() => emitirEImprimir(false)}
            className="btn-outline mt-2 h-10 w-full"
          >
            <Check className="h-4 w-4" />
            {kind === "remito" ? "Emitir remito" : "Emitir sin imprimir"}
          </button>

          {kind === "factura" && items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setKind("remito");
                setAviso({ tipo: "ok", texto: "Pasado a remito: mismo contenido, sin CAE." });
              }}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 text-[11.5px] font-semibold text-gray-500 hover:text-ink"
            >
              <Truck className="h-3.5 w-3.5" /> pasar estas líneas a remito
            </button>
          )}
        </div>

        {aviso && (
          <div
            className={`rounded-xl border px-3 py-2 text-[12px] font-semibold ${
              aviso.tipo === "ok"
                ? "border-brand/30 bg-brand-soft text-brand-dark"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
            role="status"
          >
            {aviso.texto}
          </div>
        )}

        {ultimo && (
          <div className="card p-3">
            <p className="text-[12px] font-bold text-ink">
              {nombreComprobante(ultimo.kind, ultimo.letra)} {ultimo.numeroFmt}
            </p>
            <p className="font-mono text-[11px] text-gray-500">
              {fechaCorta(ultimo.fecha)} · {plata(ultimo.totalCents)}
              {ultimo.cae ? ` · CAE ${ultimo.cae}` : ""}
            </p>
            <div className="mt-2 flex gap-2">
              <button type="button" className="btn-outline h-9 flex-1" onClick={() => imprimir(ultimo, emisor, "ticket")}>
                Ticket
              </button>
              <button type="button" className="btn-outline h-9 flex-1" onClick={() => imprimir(ultimo, emisor, "a4")}>
                A4
              </button>
              <button
                type="button"
                className="btn-outline h-9 flex-1"
                onClick={() => onIrA(ultimo.kind === "remito" ? "remitos" : "comprobantes")}
              >
                Ver lista
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
