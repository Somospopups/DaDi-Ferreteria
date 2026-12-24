"use client";

/**
 * Mostrador por pasos — seis pantallas, una decisión cada una.
 *
 *   1. Cliente      quién compra y con qué condiciones (descuento / pago)
 *   2. Productos    escanear o buscar
 *   3. Pago         efectivo, transferencia, QR, tarjeta o cuenta corriente
 *   4. Entrega      retira en el local (o retira otra persona) o envío
 *   5. Comprobante  factura A/B/C o remito
 *   6. Revisar      el resumen y "Emitir e imprimir"
 *
 * Todo con dibujos (SVG propios) y animaciones suaves. Nada de esto toca la
 * base: los comprobantes y las condiciones de cada cliente quedan en el
 * navegador (localStorage) y llevan la leyenda de simulación.
 */

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronRight,
  Download,
  IdCard,
  MessageCircle,
  Pencil,
  Printer,
  Receipt,
  ScanLine,
  Store,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { BotonCamara, usePistola } from "./LectorCodigos";
import { EstilosMovimiento } from "./movimiento";
import { MapaEnvio } from "./Mapa";
import { htmlA4, htmlTicket, imprimir, type Emisor } from "./impresion";
import type { FacturacionStore } from "./almacen";
import {
  DibujoBillete,
  DibujoCamion,
  DibujoCamara,
  DibujoCheck,
  DibujoCodigo,
  DibujoComprobante,
  DibujoLibreta,
  DibujoLocal,
  DibujoPersona,
  DibujoPersona2,
  DibujoQR,
  DibujoTarjeta,
  DibujoTransferencia,
} from "./Dibujos";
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
  textoEntrega,
  totalesDe,
  type Alicuota,
  type Cliente,
  type Doc,
  type DocKind,
  type Entrega,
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

const PASOS: { label: string; corto: string; icono: React.ReactNode; bloqueo?: string }[] = [
  { label: "Cliente", corto: "Cliente", icono: <DibujoPersona className="h-5 w-5" /> },
  { label: "Productos", corto: "Productos", icono: <DibujoCodigo className="h-5 w-5" /> },
  { label: "Pago", corto: "Pago", icono: <DibujoTarjeta className="h-5 w-5" />, bloqueo: "Primero cargá un producto" },
  { label: "Entrega", corto: "Entrega", icono: <DibujoCamion className="h-5 w-5" />, bloqueo: "Primero cargá un producto" },
  { label: "Comprobante", corto: "Comprob.", icono: <DibujoComprobante className="h-5 w-5" />, bloqueo: "Primero cargá un producto" },
  { label: "Revisar", corto: "Revisar", icono: <DibujoCheck className="h-5 w-5" />, bloqueo: "Falta la entrega" },
];

const PAGOS: { nombre: string; dibujo: React.ReactNode; nota: string }[] = [
  { nombre: "Efectivo", dibujo: <DibujoBillete />, nota: "se cobra en el momento" },
  { nombre: "Transferencia", dibujo: <DibujoTransferencia />, nota: "alias o CBU" },
  { nombre: "Mercado Pago", dibujo: <DibujoQR />, nota: "QR o link" },
  { nombre: "Tarjeta de débito", dibujo: <DibujoTarjeta />, nota: "posnet" },
  { nombre: "Tarjeta de crédito", dibujo: <DibujoTarjeta />, nota: "posnet o link" },
  { nombre: "Cuenta corriente", dibujo: <DibujoLibreta />, nota: "queda anotado" },
];

const ATAJOS_EFECTIVO = [5000, 10000, 20000, 50000];

/**
 * Quién compra. En el mostrador la pregunta es "¿consumidor final?" y, si no,
 * qué es: con eso cambia lo que hay que pedirle y la letra del comprobante.
 *   · consumidor final ...... sin datos, factura B
 *   · con DNI .............. para la garantía o un cambio, factura B
 *   · responsable inscripto . CUIT, factura A (discrimina IVA)
 *   · monotributista ........ CUIT, factura A (le sirve para deducir)
 *   · exento ................ CUIT, factura B
 */
const RECEPTORES: {
  key: string;
  label: string;
  nota: string;
  condIva: number;
  docTipo: number;
  pideDoc: boolean;
  letra: Letra;
  icono: React.ReactNode;
}[] = [
  { key: "cf", label: "Consumidor final", nota: "sin datos · B", condIva: 5, docTipo: 99, pideDoc: false, letra: "B", icono: <UserRound className="h-[17px] w-[17px]" /> },
  { key: "dni", label: "Con DNI", nota: "garantía · B", condIva: 5, docTipo: 96, pideDoc: true, letra: "B", icono: <IdCard className="h-[17px] w-[17px]" /> },
  { key: "ri", label: "Resp. inscripto", nota: "CUIT · A", condIva: 1, docTipo: 80, pideDoc: true, letra: "A", icono: <Building2 className="h-[17px] w-[17px]" /> },
  { key: "mono", label: "Monotributista", nota: "CUIT · A", condIva: 6, docTipo: 80, pideDoc: true, letra: "A", icono: <Store className="h-[17px] w-[17px]" /> },
  { key: "exento", label: "Exento", nota: "CUIT · B", condIva: 4, docTipo: 80, pideDoc: true, letra: "B", icono: <Receipt className="h-[17px] w-[17px]" /> },
];

/** qué tarjeta corresponde al cliente cargado (si vino de la lista, ninguna) */
function receptorDe(c: Cliente) {
  if (c.id != null) return "";
  if (c.docTipo === 96) return "dni";
  if (c.condIva === 1) return "ri";
  if (c.condIva === 6) return "mono";
  if (c.condIva === 4) return "exento";
  return "cf";
}

/** Todo lo cargado en una venta en proceso: se guarda y se retoma al cambiar de solapa. */
export type BorradorDatos = {
  paso: number;
  items: Item[];
  cliente: Cliente;
  descuento: number;
  medioPago: string;
  pagaCon: string;
  entregaModo: "retiro" | "envio";
  retira: "cliente" | "tercero";
  terceroNombre: string;
  terceroDoc: string;
  direccion: string;
  ciudad: string;
  cuando: string;
  kind: DocKind;
  letra: Letra;
  fecha: string;
  ptoVta: number;
  obs: string;
  formato: "ticket" | "a4";
  origenPedido: number | null;
};

/** Venta recién abierta: todo vacío y en la primera pantalla. */
export function borradorVacio(ptoVta = 1): BorradorDatos {
  return {
    paso: 1,
    items: [],
    cliente: CONSUMIDOR_FINAL,
    descuento: 0,
    medioPago: MEDIOS_PAGO[0],
    pagaCon: "",
    entregaModo: "retiro",
    retira: "cliente",
    terceroNombre: "",
    terceroDoc: "",
    direccion: "",
    ciudad: "",
    cuando: "Hoy",
    kind: "factura",
    letra: "B",
    fecha: hoyISO(),
    ptoVta,
    obs: "",
    formato: "a4",
    origenPedido: null,
  };
}

/** baja el comprobante como archivo (se abre con cualquier navegador y se imprime igual) */
function descargarComprobante(doc: Doc, emisor: Emisor, formato: "ticket" | "a4") {
  const html = formato === "ticket" ? htmlTicket(doc, emisor) : htmlA4(doc, emisor);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${doc.kind}-${doc.letra}-${doc.numeroFmt}.html`.replace(/[^\w.-]+/g, "-");
  a.click();
  URL.revokeObjectURL(url);
}

/** arma el número para WhatsApp: 54 9 + área + número */
function waNumero(tel: string) {
  const d = soloDigitos(tel);
  if (!d) return "";
  if (d.startsWith("54")) return d;
  const sinCero = d.replace(/^0+/, "");
  if (sinCero.length === 10) return `549${sinCero}`;
  return `54${sinCero}`;
}

/** Cabecera compacta de cada pantalla: dibujo + título + bajada en una línea */
function Hero({ dibujo, titulo, bajada }: { dibujo: React.ReactNode; titulo: string; bajada: string }) {
  return (
    <div className="mb-2.5 flex items-center gap-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-yellow text-ink shadow-[0_2px_8px_rgba(0,0,0,.12)]">
        {dibujo}
      </span>
      <div className="min-w-0">
        <h3 className="text-[15px] font-extrabold leading-tight text-ink">{titulo}</h3>
        <p className="text-[11px] leading-tight text-gray-500">{bajada}</p>
      </div>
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
  borrador,
  onCambio,
}: {
  productos: ProdLite[];
  clientes: CliLite[];
  emisor: Emisor;
  store: FacturacionStore;
  pedidoInicial: PedidoLite | null;
  onLimpiarPedido: () => void;
  onIrA: (tab: string) => void;
  /** lo que esta venta ya tenía cargado (al volver desde otra solapa) */
  borrador: BorradorDatos;
  /** avisa cada cambio para no perder nada al cambiar de venta */
  onCambio?: (datos: BorradorDatos) => void;
}) {
  const [paso, setPaso] = useState(borrador.paso);
  const [items, setItems] = useState<Item[]>(borrador.items);
  const [cliente, setCliente] = useState<Cliente>(borrador.cliente);
  const [descuento, setDescuento] = useState(borrador.descuento);
  const [medioPago, setMedioPago] = useState(borrador.medioPago);
  const [pagaCon, setPagaCon] = useState(borrador.pagaCon);
  const [editandoDesc, setEditandoDesc] = useState(false);

  const [entregaModo, setEntregaModo] = useState<"retiro" | "envio">(borrador.entregaModo);
  const [retira, setRetira] = useState<"cliente" | "tercero">(borrador.retira);
  const [terceroNombre, setTerceroNombre] = useState(borrador.terceroNombre);
  const [terceroDoc, setTerceroDoc] = useState(borrador.terceroDoc);
  const [direccion, setDireccion] = useState(borrador.direccion);
  const [ciudad, setCiudad] = useState(borrador.ciudad);
  const [cuando, setCuando] = useState(borrador.cuando);

  const [entrada, setEntrada] = useState("");
  const [buscaCliente, setBuscaCliente] = useState("");
  const [kind, setKind] = useState<DocKind>(borrador.kind);
  const [letra, setLetra] = useState<Letra>(borrador.letra);
  const [fecha, setFecha] = useState(borrador.fecha);
  const [ptoVta, setPtoVta] = useState(borrador.ptoVta || emisor.ptoVta || 1);
  const [obs, setObs] = useState(borrador.obs);
  const [formato, setFormato] = useState<"ticket" | "a4">(borrador.formato);
  const [editando, setEditando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ultimo, setUltimo] = useState<Doc | null>(null);
  const [origenPedido, setOrigenPedido] = useState<number | null>(borrador.origenPedido);
  /* pantalla final: qué se muestra y a qué número se manda el comprobante */
  const [vistaFinal, setVistaFinal] = useState<"ticket" | "a4">("ticket");
  const [telEnvio, setTelEnvio] = useState("");

  /** renglón que está saliendo (para animar el borrado antes de sacarlo) */
  const [saliendo, setSaliendo] = useState<string | null>(null);

  /* cada cambio se avisa para arriba: así la solapa muestra el nombre al instante
     y al volver a esta venta no falta nada */
  useEffect(() => {
    onCambio?.({
      paso, items, cliente, descuento, medioPago, pagaCon,
      entregaModo, retira, terceroNombre, terceroDoc, direccion, ciudad, cuando,
      kind, letra, fecha, ptoVta, obs, formato, origenPedido,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paso, items, cliente, descuento, medioPago, pagaCon, entregaModo, retira, terceroNombre,
      terceroDoc, direccion, ciudad, cuando, kind, letra, fecha, ptoVta, obs, formato, origenPedido]);

  /* un pedido del sitio entra cargado: cliente + renglones */
  useEffect(() => {
    if (!pedidoInicial) return;
    const cli = clientes.find((c) => c.id === pedidoInicial.userId);
    if (cli) {
      setCliente(clienteDesde(cli));
      const cond = store.condDe(cli.id);
      setDescuento(cond?.descPct ?? 0);
      setMedioPago(cond?.medioPago || MEDIOS_PAGO[0]);
      setDireccion(cli.address ?? "");
      setCiudad(cli.city ?? "");
    }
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
        descPct: store.condDe(pedidoInicial.userId)?.descPct ?? 0,
      })),
    );
    setOrigenPedido(pedidoInicial.id);
    setPaso(2);
    onLimpiarPedido();
  }, [pedidoInicial, clientes, productos, onLimpiarPedido, store]);

  const totales = useMemo(() => totalesDe(items, letra), [items, letra]);
  const faltan = useMemo(() => revisarAntesDeEmitir(kind, letra, items, cliente), [kind, letra, items, cliente]);
  const esFactura = kind === "factura";

  /* qué tipo de cliente está cargado, y si el documento cierra */
  const receptor = receptorDe(cliente);
  const docOk = receptor === "dni" ? cliente.doc.length >= 7 : receptor ? cuitValido(cliente.doc) : null;

  const pagaCents = Math.round(Number(pagaCon.replace(",", ".")) * 100) || 0;
  const vuelto = pagaCents - totales.totalCents;

  const sugerencias = useMemo(() => {
    const q = norm(entrada.trim());
    if (q.length < 2) return [];
    return productos
      .filter((p) => norm(p.name).includes(q) || norm(p.sku ?? "").includes(q) || norm(p.brand ?? "").includes(q))
      .slice(0, 6);
  }, [entrada, productos]);

  const clientesFiltrados = useMemo(() => {
    const q = norm(buscaCliente.trim());
    if (!q) return [];
    return clientes.filter((c) => norm(c.name).includes(q) || norm(c.cuit ?? "").includes(q)).slice(0, 8);
  }, [buscaCliente, clientes]);

  /** ¿se puede saltar a este paso? (siempre se puede volver para atrás) */
  function puedeIr(n: number): boolean {
    if (n <= 2) return true;
    if (items.length === 0) return false;
    if (n === 6) return entregaOk;
    return true;
  }

  function irA(n: number) {
    if (!puedeIr(n)) return;
    setAviso(null);
    setPaso(n);
  }

  /* ------------------------------ 1. cliente ------------------------------ */
  function elegirCliente(c: Cliente) {
    setCliente(c);
    const guardada = store.condDe(c.id);
    setDescuento(guardada?.descPct ?? 0);
    setMedioPago(guardada?.medioPago || (c.condIva === 1 ? "Cuenta corriente" : MEDIOS_PAGO[0]));
    setAviso(null);
  }

  /* ----------------------------- 2. productos ----------------------------- */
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
          descPct: descuento,
        },
      ];
    });
    setEntrada("");
  }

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
    setAviso(`No encontré "${limpio}". Probá con parte del nombre.`);
  }

  usePistola((codigo) => interpretar(codigo));

  function cambiar(key: string, patch: Partial<Item>) {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  /** borra un renglón con su animación de salida */
  function quitar(key: string) {
    if (saliendo) return;
    setSaliendo(key);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((i) => i.key !== key));
      setSaliendo(null);
    }, 210);
  }

  /** toca una de las tarjetas de "¿qué es?": arma el cliente y sugiere la letra */
  function elegirReceptor(r: (typeof RECEPTORES)[number]) {
    const base: Cliente = { ...CONSUMIDOR_FINAL, condIva: r.condIva, docTipo: r.docTipo, doc: r.pideDoc ? cliente.doc : "" };
    setCliente(base);
    setBuscaCliente("");
    if (kind === "factura") setLetra(r.letra);
  }

  function aplicarDescuento(nuevo: number) {
    const n = Math.min(100, Math.max(0, nuevo || 0));
    setDescuento(n);
    setItems((prev) => prev.map((i) => ({ ...i, descPct: n })));
    setEditandoDesc(false);
  }

  /* ------------------------------- entrega ------------------------------- */
  const entrega: Entrega =
    entregaModo === "retiro"
      ? { modo: "retiro", retira, terceroNombre, terceroDoc }
      : { modo: "envio", direccion, ciudad, cuando };

  const entregaOk =
    entregaModo === "retiro" ? retira === "cliente" || terceroNombre.trim().length >= 3 : direccion.trim().length >= 5;

  /* ------------------------------- emitir ------------------------------- */
  function emitir(imprimirDespues: boolean) {
    if (faltan.length > 0) {
      setAviso(faltan.join(" · "));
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
      descPct: kind === "remito" ? 0 : descuento,
      entrega,
      pagaConCents: medioPago === "Efectivo" && pagaCents > 0 ? pagaCents : null,
      origen: origenPedido ? { tipo: "pedido", ref: origenPedido, label: `Pedido #${origenPedido}` } : null,
    });
    setUltimo(doc);
    setTelEnvio(doc.cliente.phone ?? "");
    setAviso(null);
    if (imprimirDespues) imprimir(doc, emisor, formato);
  }

  function otraVenta() {
    setUltimo(null);
    setItems([]);
    setObs("");
    setOrigenPedido(null);
    setCliente(CONSUMIDOR_FINAL);
    setDescuento(0);
    setMedioPago(MEDIOS_PAGO[0]);
    setPagaCon("");
    setEntregaModo("retiro");
    setRetira("cliente");
    setTerceroNombre("");
    setTerceroDoc("");
    setDireccion("");
    setCiudad("");
    setCuando("Hoy");
    setEntrada("");
    setPaso(1);
  }

  /* ----------------------------- pantalla final ----------------------------- */
  // Un solo cuadro partido al medio: el check a la izquierda y el comprobante a la
  // derecha, con los botones flotando encima de la factura (descargar, WhatsApp,
  // imprimir). La leyenda de simulación queda en el propio comprobante.
  if (ultimo) {
    const html = vistaFinal === "ticket" ? htmlTicket(ultimo, emisor) : htmlA4(ultimo, emisor);
    const tel = waNumero(telEnvio);
    const saludo = ultimo.cliente.id != null ? ` ${ultimo.cliente.name}` : "";
    const mensaje = `Hola${saludo}! Te paso el comprobante de tu compra en DaDi Ferretería: ${nombreComprobante(
      ultimo.kind,
      ultimo.letra,
    )} ${ultimo.numeroFmt} por ${plata(ultimo.totalCents)}. Cualquier cosa escribinos. — San Juan 441, Mattaldi`;
    const wa = `https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}`;

    return (
      <div className="card overflow-hidden">
        <div className="grid lg:grid-cols-2">
          {/* ---------- izquierda: el check ---------- */}
          <div className="flex flex-col items-center justify-center border-b border-[#eee9dd] px-5 py-6 text-center lg:border-b-0 lg:border-r">
            <span className="mv-pop relative flex h-[92px] w-[92px] items-center justify-center rounded-full bg-brand text-white shadow-[0_14px_34px_-12px_rgba(35,169,21,.9)]">
              <span className="mv-halo absolute inset-0 rounded-full bg-brand/40" />
              <svg viewBox="0 0 52 52" className="relative h-12 w-12" aria-hidden>
                <path
                  d="M13 27.5l9 9 17-19"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="5.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="mv-trazo"
                />
              </svg>
            </span>

            <h3 className="mt-3 text-[19px] font-extrabold leading-tight text-ink">Quedó emitido</h3>
            <p className="text-[13.5px] font-bold text-ink">
              {nombreComprobante(ultimo.kind, ultimo.letra)} {ultimo.numeroFmt}
            </p>
            <p className="font-mono text-[11.5px] text-gray-500">
              {fechaCorta(ultimo.fecha)} · {ultimo.cliente.name}
            </p>
            <p className="mt-2 font-mono text-[30px] font-extrabold leading-none text-ink">{plata(ultimo.totalCents)}</p>
            {ultimo.entrega && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#f1ede2] px-2.5 py-1 text-[11px] font-semibold text-gray-600">
                {ultimo.entrega.modo === "envio" ? <DibujoCamion className="h-3.5 w-3.5" /> : <DibujoLocal className="h-3.5 w-3.5" />}
                {textoEntrega(ultimo.entrega)}
              </p>
            )}

            <button
              type="button"
              className="btn-primary mt-4 h-10 w-full max-w-[240px] bg-ink text-[13px] text-white hover:bg-black active:scale-95"
              onClick={otraVenta}
            >
              Empezar otra venta
            </button>
            <button
              type="button"
              className="mt-1.5 text-[11px] font-semibold text-gray-500 underline-offset-2 hover:text-ink hover:underline"
              onClick={() => onIrA(ultimo.kind === "remito" ? "remitos" : "comprobantes")}
            >
              ver en la lista de comprobantes
            </button>
          </div>

          {/* ---------- derecha: el comprobante + botones flotantes ---------- */}
          <div className="relative bg-[#f4f2ec]">
            <div className="flex items-center justify-between gap-2 border-b border-[#e6e1d4] bg-white/70 px-3 py-1.5">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-gray-400">El comprobante</p>
              <div className="flex items-center gap-1">
                {(["ticket", "a4"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setVistaFinal(f)}
                    className={`rounded-full px-2 py-[3px] text-[10.5px] font-bold transition ${
                      vistaFinal === f ? "bg-ink text-white" : "bg-[#e9e4d7] text-gray-600 hover:bg-[#ddd7c7]"
                    }`}
                  >
                    {f === "ticket" ? "Ticket 80" : "Hoja A4"}
                  </button>
                ))}
              </div>
            </div>

            <iframe
              key={vistaFinal}
              title="Comprobante emitido"
              srcDoc={html}
              className="mv-subir block h-[calc(100vh-300px)] min-h-[320px] w-full border-0 bg-white pb-[104px] lg:pb-[92px]"
            />

            {/* botones flotando arriba del comprobante */}
            <div className="absolute bottom-2 left-1/2 w-[calc(100%-16px)] max-w-[330px] -translate-x-1/2 rounded-2xl border border-black/10 bg-white/95 p-1.5 shadow-[0_14px_34px_-14px_rgba(0,0,0,.55)] backdrop-blur">
              <div className="flex items-center gap-1.5 rounded-lg border border-[#e0dbcd] bg-white px-2 py-0.5">
                <MessageCircle className="h-3.5 w-3.5 shrink-0 text-[#128C4B]" />
                <input
                  value={telEnvio}
                  onChange={(e) => setTelEnvio(e.target.value)}
                  placeholder="WhatsApp del cliente"
                  className="h-7 min-w-0 flex-1 border-0 bg-transparent text-[12px] outline-none"
                  inputMode="tel"
                  aria-label="WhatsApp del cliente"
                />
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <a
                  href={tel ? wa : undefined}
                  target="_blank"
                  rel="noreferrer"
                  aria-disabled={!tel}
                  onClick={(e) => {
                    if (!tel) e.preventDefault();
                  }}
                  className={`flex h-9 items-center justify-center gap-1 rounded-lg bg-[#25d366] text-[12px] font-extrabold text-white transition hover:bg-[#1da851] active:scale-95 ${
                    tel ? "" : "cursor-not-allowed opacity-45"
                  }`}
                  title={tel ? "Mandar el comprobante por WhatsApp" : "Poné el número para mandarlo"}
                >
                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => descargarComprobante(ultimo, emisor, vistaFinal)}
                  className="flex h-9 items-center justify-center gap-1 rounded-lg border border-[#d8d2c4] bg-white text-[12px] font-extrabold text-ink transition hover:border-ink hover:bg-[#fffbe8] active:scale-95"
                >
                  <Download className="h-3.5 w-3.5" /> Descargar
                </button>
                <button
                  type="button"
                  onClick={() => imprimir(ultimo, emisor, "ticket")}
                  className="flex h-8 items-center justify-center gap-1 rounded-lg border border-[#d8d2c4] bg-white text-[11px] font-bold text-gray-700 transition hover:border-ink hover:text-ink active:scale-95"
                >
                  <Printer className="h-3 w-3" /> Ticket
                </button>
                <button
                  type="button"
                  onClick={() => imprimir(ultimo, emisor, "a4")}
                  className="flex h-8 items-center justify-center gap-1 rounded-lg border border-[#d8d2c4] bg-white text-[11px] font-bold text-gray-700 transition hover:border-ink hover:text-ink active:scale-95"
                >
                  <Printer className="h-3 w-3" /> A4
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* animaciones propias (sin librerías) */}
      <EstilosMovimiento />
      <style>{`
        @keyframes dadiIn { from { opacity:0; transform: translateY(10px) } to { opacity:1; transform:none } }
        @keyframes dadiPop { 0% { transform: scale(.96) } 60% { transform: scale(1.02) } 100% { transform: scale(1) } }
        @keyframes dadiPulse { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-3px) } }
        @keyframes dadiFade { from { opacity:0 } to { opacity:1 } }
        @keyframes dadiRing { 0%,100% { box-shadow: 0 0 0 0 rgba(19,19,19,.35) } 70% { box-shadow: 0 0 0 7px rgba(19,19,19,0) } }
        .dadi-in { animation: dadiIn .28s ease-out both }
        .dadi-pop { animation: dadiPop .22s ease-out both }
        .dadi-pulse { animation: dadiPulse 2.4s ease-in-out infinite }
        .dadi-fade { animation: dadiFade .35s ease-out both }
        .dadi-ring { animation: dadiRing 1.9s ease-out infinite }
        @media (prefers-reduced-motion: reduce) {
          .dadi-in,.dadi-pop,.dadi-pulse,.dadi-fade,.dadi-ring { animation: none !important }
        }
      `}</style>

      {/* ========================= barra de estado fija ========================= */}
      <div className="sticky top-0 z-30 -mx-2 mb-2 border-b border-[#e6e1d5] bg-[#faf7f2]/95 px-2 pb-1 pt-1.5 backdrop-blur-sm">
        <div className="grid grid-cols-6">
          {PASOS.map((p, i) => {
            const n = i + 1;
            const hecho = n < paso;
            const actual = n === paso;
            const habilitado = puedeIr(n);
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => irA(n)}
                disabled={!habilitado}
                aria-current={actual ? "step" : undefined}
                aria-label={`Paso ${n}: ${p.label}`}
                title={habilitado ? p.label : (p.bloqueo ?? p.label)}
                className={`group relative flex flex-col items-center ${habilitado ? "cursor-pointer" : "cursor-not-allowed"}`}
              >
                {i > 0 && (
                  <span
                    aria-hidden
                    className={`absolute left-0 right-1/2 top-[15px] h-[3px] rounded-full transition-colors duration-500 ${
                      hecho || actual ? "bg-brand mv-linea" : "bg-[#e5e0d3]"
                    }`}
                  />
                )}
                {i < PASOS.length - 1 && (
                  <span
                    aria-hidden
                    className={`absolute left-1/2 right-0 top-[15px] h-[3px] rounded-full transition-colors duration-500 ${
                      hecho ? "bg-brand mv-linea" : "bg-[#e5e0d3]"
                    }`}
                  />
                )}
                <span
                  className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 transition-all duration-300 ${
                    actual
                      ? "dadi-ring border-ink bg-ink text-yellow"
                      : hecho
                        ? "dadi-pop border-brand bg-brand text-white"
                        : habilitado
                          ? "border-[#d8d2c4] bg-white text-gray-400 group-hover:border-ink group-hover:text-ink"
                          : "border-[#e5e0d3] bg-[#f4f1ea] text-[#c9c3b4]"
                  }`}
                >
                  {hecho ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : p.icono}
                  {actual && <span className="absolute -bottom-1 -right-1 h-2 w-2 rounded-full border-2 border-[#faf7f2] bg-brand" />}
                </span>
                <span
                  className={`mt-0.5 whitespace-nowrap text-[9px] font-extrabold uppercase leading-none transition-colors duration-300 ${
                    actual ? "text-ink" : hecho ? "text-brand-dark" : habilitado ? "text-gray-400" : "text-[#c9c3b4]"
                  }`}
                >
                  {p.corto}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ============ contenido del paso (izquierda) + resumen (derecha) ============ */}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_268px]">
        <div key={paso} className="mv-escalona space-y-2.5">
          {/* ------------------------------- 1. CLIENTE ------------------------------- */}
          {paso === 1 && (
            <>
              <div className="card p-3">
                <Hero
                  dibujo={<DibujoPersona className="h-6 w-6" />}
                  titulo="¿A quién le vendés?"
                  bajada="Tocá consumidor final o buscá al cliente. Si es de la casa, su descuento se aplica solo."
                />

                {/* ¿qué es el que está comprando? */}
                <div className="grid grid-cols-5 gap-1.5">
                  {RECEPTORES.map((r) => {
                    const on = receptor === r.key;
                    return (
                      <button
                        key={r.key}
                        type="button"
                        onClick={() => elegirReceptor(r)}
                        aria-pressed={on}
                        title={`${r.label} — ${r.nota}`}
                        className={`mv-brillo flex flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 transition duration-200 ${
                          on
                            ? "border-ink bg-ink text-white shadow-[0_3px_10px_rgba(0,0,0,.18)]"
                            : "border-[#e0dbcd] bg-white text-gray-700 hover:-translate-y-[1px] hover:border-ink hover:shadow-sm active:scale-95"
                        }`}
                      >
                        <span className={on ? "text-yellow" : "text-gray-400"}>{r.icono}</span>
                        <span className="text-center text-[10px] font-extrabold leading-tight">{r.label}</span>
                        <span className={`text-center text-[8.5px] leading-tight ${on ? "text-white/60" : "text-gray-400"}`}>
                          {r.nota}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* si hay que identificarlo, se pide acá nomás */}
                {receptor && receptor !== "cf" && (
                  <div className="mv-bajar mt-1.5 grid grid-cols-[1fr_120px] gap-1.5">
                    <input
                      value={cliente.name === CONSUMIDOR_FINAL.name ? "" : cliente.name}
                      onChange={(e) => setCliente({ ...cliente, name: e.target.value || CONSUMIDOR_FINAL.name })}
                      placeholder={receptor === "dni" ? "Nombre (opcional)" : "Razón social"}
                      className="input h-9 text-[12.5px]"
                      aria-label="Nombre del cliente"
                    />
                    <input
                      value={cliente.doc}
                      onChange={(e) =>
                        setCliente({
                          ...cliente,
                          doc: e.target.value.replace(/\D/g, "").slice(0, receptor === "dni" ? 8 : 11),
                        })
                      }
                      placeholder={receptor === "dni" ? "DNI" : "CUIT"}
                      className={`input h-9 font-mono text-[12.5px] ${
                        docOk === false ? "border-red-400" : docOk ? "border-brand" : ""
                      }`}
                      inputMode="numeric"
                      aria-label={receptor === "dni" ? "DNI" : "CUIT"}
                    />
                  </div>
                )}
                {docOk === false && (
                  <p className="mv-temblor mt-1 text-[10.5px] font-semibold text-red-600">
                    {receptor === "dni" ? "El DNI son 7 u 8 números." : "Ese CUIT no cierra: revisá el último número."}
                  </p>
                )}

                <div className="relative mt-2">
                  <input
                    value={buscaCliente}
                    onChange={(e) => setBuscaCliente(e.target.value)}
                    placeholder="o buscá un cliente por nombre o CUIT"
                    className="input h-10 text-[13.5px]"
                    aria-label="Buscar cliente"
                  />
                </div>

                {clientesFiltrados.length > 0 && (
                  <div className="dadi-fade mt-1.5 max-h-[168px] overflow-y-auto rounded-lg border border-[#eae5da] bg-white">
                    {clientesFiltrados.map((c) => {
                      const suya = store.condDe(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => elegirCliente(clienteDesde(c))}
                          className={`flex w-full items-center justify-between gap-2 border-b border-[#f3efe6] px-2.5 py-1.5 text-left last:border-0 ${
                            cliente.id === c.id ? "bg-[#fffbe8]" : "hover:bg-[#fffbe8]"
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[12.5px] font-semibold text-ink">{c.name}</span>
                            <span className="block truncate font-mono text-[10px] text-gray-500">
                              {c.cuit ?? "sin CUIT"} · {COND_IVA[c.ivaCond ?? 5] ?? ""}
                            </span>
                          </span>
                          {suya && (
                            <span className="shrink-0 rounded-full bg-brand-soft px-1.5 py-0.5 text-[9.5px] font-bold text-brand-dark">
                              {suya.descPct > 0 ? `${suya.descPct}% · ` : ""}
                              {suya.medioPago || "c/cta"}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

            </>
          )}

          {/* ------------------------------ 2. PRODUCTOS ------------------------------ */}
          {paso === 2 && (
            <>
              <div className="card p-3">
                <Hero
                  dibujo={<DibujoCodigo className="h-6 w-6" />}
                  titulo="Escaneá el producto"
                  bajada="Con la pistola apuntá y dispará: no hace falta tocar nada acá."
                />

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <ScanLine className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      value={entrada}
                      onChange={(e) => setEntrada(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          interpretar(entrada);
                        }
                      }}
                      placeholder="Código o nombre"
                      className="input h-11 pl-9 text-[15px]"
                      aria-label="Escaneá el código o escribí el nombre del producto"
                      autoComplete="off"
                    />
                    {entrada && (
                      <button
                        type="button"
                        onClick={() => setEntrada("")}
                        className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 hover:bg-[#f1ede2]"
                        aria-label="Limpiar"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <BotonCamara onCodigo={interpretar} />
                </div>

                {sugerencias.length > 0 && (
                  <div className="dadi-fade mt-1.5 max-h-[132px] overflow-y-auto rounded-lg border border-[#eae5da] bg-white">
                    {sugerencias.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => agregar(p)}
                        className="flex w-full items-center justify-between gap-2 border-b border-[#f3efe6] px-2.5 py-1.5 text-left last:border-0 hover:bg-[#fffbe8]"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[12.5px] font-semibold text-ink">{p.name}</span>
                          <span className="block truncate font-mono text-[10px] text-gray-500">
                            {p.sku ? `${p.sku} · ` : ""}
                            {p.brand ?? "sin marca"}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[12.5px] font-bold text-ink">${p.price.toLocaleString("es-AR")}</span>
                      </button>
                    ))}
                  </div>
                )}

                {aviso && (
                  <p className="mv-temblor mt-1.5 rounded-lg bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700">{aviso}</p>
                )}
              </div>

              <div className="card overflow-hidden">
                {items.length === 0 ? (
                  <div className="px-4 py-6 text-center">
                    <DibujoCodigo className="dadi-pulse mx-auto h-8 w-8 text-gray-300" />
                    <p className="mt-1.5 text-[12px] font-semibold text-gray-500">Escaneá el primer producto y aparece acá.</p>
                  </div>
                ) : (
                  <>
                    <ul className="max-h-[calc(100vh-430px)] min-h-[96px] overflow-y-auto">
                      {items.map((it) => {
                        const abierto = editando === it.key;
                        return (
                          <li key={it.key} className="border-b border-[#f0ece1] last:border-0">
                            <div
                              className={`flex items-center gap-2 px-2.5 py-1.5 ${
                                saliendo === it.key ? "mv-salir" : "mv-entrar"
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[12.5px] font-semibold text-ink">{it.name}</p>
                                <p className="truncate text-[10px] text-gray-500">
                                  {plata(it.precioCents)} c/u{it.descPct > 0 ? ` · ${it.descPct}% off` : ""}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center rounded-md border border-[#e0dbcd]">
                                <button
                                  type="button"
                                  className="h-7 w-6 text-[15px] font-bold text-gray-600 transition hover:bg-[#f6f3ea] active:scale-90"
                                  onClick={() => cambiar(it.key, { qty: Math.max(0, it.qty - 1) })}
                                  aria-label="restar"
                                >
                                  −
                                </button>
                                <input
                                  value={it.qty}
                                  onChange={(e) => cambiar(it.key, { qty: Math.max(0, Number(soloDigitos(e.target.value)) || 0) })}
                                  className="w-8 border-0 bg-transparent text-center font-mono text-[12px] outline-none"
                                  inputMode="numeric"
                                  aria-label={`cantidad de ${it.name}`}
                                />
                                <button
                                  type="button"
                                  className="h-7 w-6 text-[15px] font-bold text-gray-600 transition hover:bg-[#f6f3ea] active:scale-90"
                                  onClick={() => cambiar(it.key, { qty: it.qty + 1 })}
                                  aria-label="sumar"
                                >
                                  +
                                </button>
                              </div>
                              <span className="w-[76px] shrink-0 text-right font-mono text-[12.5px] font-extrabold text-ink">
                                {plata(lineaCents(it))}
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditando(abierto ? null : it.key)}
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-[#f1ede2] ${
                                  abierto ? "bg-[#f1ede2] text-ink" : "text-gray-400"
                                }`}
                                aria-label={`editar ${it.name}`}
                                title="Cambiar precio, descuento o IVA"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => quitar(it.key)}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-gray-400 transition hover:bg-red-50 hover:text-red-600 active:scale-90"
                                aria-label={`quitar ${it.name}`}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {abierto && (
                              <div className="dadi-fade grid grid-cols-3 gap-1.5 bg-[#fffdf7] px-2.5 pb-2 pt-0.5">
                                <label className="block">
                                  <span className="label">Precio</span>
                                  <input
                                    key={`p-${it.key}-${it.precioCents}`}
                                    defaultValue={(it.precioCents / 100).toFixed(2).replace(".", ",")}
                                    onBlur={(e) => cambiar(it.key, { precioCents: precioACents(e.target.value) })}
                                    className="input h-8 font-mono text-[12px]"
                                    inputMode="decimal"
                                  />
                                </label>
                                <label className="block">
                                  <span className="label">Desc. %</span>
                                  <input
                                    key={`d-${it.key}-${it.descPct}`}
                                    defaultValue={it.descPct || ""}
                                    onBlur={(e) =>
                                      cambiar(it.key, { descPct: Math.min(100, Math.max(0, Number(soloDigitos(e.target.value)) || 0)) })
                                    }
                                    placeholder="0"
                                    className="input h-8 font-mono text-[12px]"
                                    inputMode="numeric"
                                  />
                                </label>
                                <label className="block">
                                  <span className="label">IVA</span>
                                  <select
                                    value={it.iva}
                                    onChange={(e) => cambiar(it.key, { iva: Number(e.target.value) as Alicuota })}
                                    className="input h-8 text-[12px]"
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

                    <div className="flex items-center justify-between border-t border-[#eae5da] bg-[#faf8f2] px-2.5 py-1.5">
                      <span className="text-[10.5px] font-semibold text-gray-600">
                        {items.length} producto{items.length === 1 ? "" : "s"} · {totales.unidades} unidad
                        {totales.unidades === 1 ? "" : "es"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setItems([])}
                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-red-600 hover:underline"
                      >
                        <Trash2 className="h-3 w-3" /> vaciar
                      </button>
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {/* -------------------------------- 3. PAGO -------------------------------- */}
          {paso === 3 && (
            <div className="card p-3">
              <Hero
                dibujo={<DibujoTarjeta className="h-6 w-6" />}
                titulo="¿Cómo paga?"
                bajada="Elegí el medio y listo. El efectivo calcula el vuelto solo."
              />

              <div className="grid grid-cols-3 gap-1.5">
                {PAGOS.map((p) => {
                  const activo = medioPago === p.nombre;
                  return (
                    <button
                      key={p.nombre}
                      type="button"
                      onClick={() => setMedioPago(p.nombre)}
                      className={`mv-brillo flex flex-col items-start gap-1 rounded-lg border px-2.5 py-2 text-left transition duration-200 ${
                        activo
                          ? "mv-pop border-ink bg-ink text-white shadow-[0_3px_10px_rgba(0,0,0,.18)]"
                          : "border-[#e0dbcd] bg-white text-gray-700 hover:-translate-y-[1px] hover:border-ink hover:shadow-sm active:scale-95"
                      }`}
                      aria-pressed={activo}
                    >
                      <span className={activo ? "text-yellow" : "text-gray-400"}>{p.dibujo}</span>
                      <span className="text-[11.5px] font-bold leading-tight">{p.nombre}</span>
                      <span className={`text-[9.5px] leading-tight ${activo ? "text-white/65" : "text-gray-500"}`}>{p.nota}</span>
                    </button>
                  );
                })}
              </div>

              {medioPago === "Efectivo" && (
                <div className="dadi-fade mt-2 rounded-lg border border-[#eae5da] bg-[#fffdf7] p-2">
                  <div className="flex flex-wrap items-end gap-2">
                    <div>
                      <p className="label">¿Con cuánto paga?</p>
                      <div className="flex items-center gap-1 rounded-lg border border-[#e0dbcd] bg-white px-2">
                        <span className="text-[13px] font-bold text-gray-500">$</span>
                        <input
                          value={pagaCon}
                          onChange={(e) => setPagaCon(soloDigitos(e.target.value))}
                          placeholder="0"
                          className="h-9 w-24 border-0 bg-transparent font-mono text-[14px] outline-none"
                          inputMode="numeric"
                          aria-label="Con cuánto paga"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {ATAJOS_EFECTIVO.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setPagaCon(String(v))}
                          className="rounded-full border border-[#e0dbcd] bg-white px-2 py-1 font-mono text-[10.5px] font-bold text-gray-600 transition hover:border-ink hover:text-ink"
                        >
                          ${v.toLocaleString("es-AR")}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setPagaCon(String(Math.ceil(totales.totalCents / 100)))}
                        className="rounded-full border border-[#e0dbcd] bg-white px-2 py-1 text-[10.5px] font-bold text-gray-600 transition hover:border-ink hover:text-ink"
                      >
                        justo
                      </button>
                    </div>

                    <div
                      className={`ml-auto flex items-center gap-2 rounded-lg px-2.5 py-1.5 ${
                        pagaCents === 0 ? "bg-[#f1ede2]" : vuelto >= 0 ? "bg-brand-soft" : "bg-red-50"
                      }`}
                    >
                      <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-gray-600">
                        {pagaCents !== 0 && vuelto < 0 ? "Falta" : "Vuelto"}
                      </span>
                      <span
                        key={vuelto}
                        className={`dadi-pop font-mono text-[17px] font-extrabold ${
                          pagaCents === 0 ? "text-gray-400" : vuelto >= 0 ? "text-brand-dark" : "text-red-600"
                        }`}
                      >
                        {pagaCents === 0 ? "$ 0,00" : plata(Math.abs(vuelto))}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {medioPago === "Cuenta corriente" && (
                <p className="dadi-fade mt-2 rounded-lg border border-yellow bg-[#fffbe8] px-2.5 py-1.5 text-[11px] font-semibold text-ink">
                  Queda anotado en la cuenta del cliente. El comprobante sale igual.
                </p>
              )}
              {(medioPago === "Transferencia" || medioPago === "Mercado Pago") && (
                <p className="dadi-fade mt-2 rounded-lg border border-[#eae5da] bg-[#f7f5ef] px-2.5 py-1.5 text-[11px] font-semibold text-gray-600">
                  Acordate de mostrar el {medioPago === "Transferencia" ? "alias o CBU" : "QR"} antes de cerrar.
                </p>
              )}
            </div>
          )}

          {/* ------------------------------- 4. ENTREGA ------------------------------- */}
          {paso === 4 && (
            <div className="card p-3">
              <Hero
                dibujo={<DibujoCamion className="h-6 w-6" />}
                titulo="¿Cómo se lo lleva?"
                bajada="Retira en el local (el cliente u otra persona) o se lo enviamos."
              />

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setEntregaModo("retiro")}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                    entregaModo === "retiro"
                      ? "dadi-pop border-ink bg-ink text-white"
                      : "border-[#e0dbcd] bg-white text-gray-700 hover:border-ink"
                  }`}
                  aria-pressed={entregaModo === "retiro"}
                >
                  <DibujoLocal className={`h-7 w-7 shrink-0 ${entregaModo === "retiro" ? "text-yellow" : "text-gray-400"}`} />
                  <span>
                    <span className="block text-[12.5px] font-bold leading-tight">Retira en el local</span>
                    <span className={`block text-[10px] ${entregaModo === "retiro" ? "text-white/65" : "text-gray-500"}`}>
                      San Juan 441
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setEntregaModo("envio")}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                    entregaModo === "envio"
                      ? "dadi-pop border-ink bg-ink text-white"
                      : "border-[#e0dbcd] bg-white text-gray-700 hover:border-ink"
                  }`}
                  aria-pressed={entregaModo === "envio"}
                >
                  <DibujoCamion className={`h-7 w-7 shrink-0 ${entregaModo === "envio" ? "text-yellow" : "text-gray-400"}`} />
                  <span>
                    <span className="block text-[12.5px] font-bold leading-tight">Envío a domicilio</span>
                    <span className={`block text-[10px] ${entregaModo === "envio" ? "text-white/65" : "text-gray-500"}`}>
                      a coordinar
                    </span>
                  </span>
                </button>
              </div>

              {entregaModo === "retiro" ? (
                <div className="dadi-fade mt-2">
                  <p className="label">¿Quién lo retira?</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRetira("cliente")}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition ${
                        retira === "cliente" ? "border-ink bg-[#fffbe8]" : "border-[#e0dbcd] bg-white hover:border-ink"
                      }`}
                      aria-pressed={retira === "cliente"}
                    >
                      <DibujoPersona className="h-5 w-5 shrink-0 text-gray-500" />
                      <span className="min-w-0">
                        <span className="block text-[12px] font-bold leading-tight">El cliente</span>
                        <span className="block truncate text-[9.5px] text-gray-500">
                          {cliente.id != null ? cliente.name : "consumidor final"}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRetira("tercero")}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition ${
                        retira === "tercero" ? "border-ink bg-[#fffbe8]" : "border-[#e0dbcd] bg-white hover:border-ink"
                      }`}
                      aria-pressed={retira === "tercero"}
                    >
                      <DibujoPersona2 className="h-5 w-5 shrink-0 text-gray-500" />
                      <span className="min-w-0">
                        <span className="block text-[12px] font-bold leading-tight">Otra persona</span>
                        <span className="block text-[9.5px] text-gray-500">retira un tercero</span>
                      </span>
                    </button>
                  </div>

                  {retira === "tercero" && (
                    <div className="dadi-fade mt-1.5 grid grid-cols-2 gap-1.5">
                      <input
                        value={terceroNombre}
                        onChange={(e) => setTerceroNombre(e.target.value)}
                        placeholder="Nombre y apellido"
                        className="input h-10 text-[13px]"
                        aria-label="Nombre de quien retira"
                      />
                      <input
                        value={terceroDoc}
                        onChange={(e) => setTerceroDoc(soloDigitos(e.target.value).slice(0, 8))}
                        placeholder="DNI (opcional)"
                        className="input h-10 font-mono text-[13px]"
                        inputMode="numeric"
                        aria-label="DNI de quien retira"
                      />
                      {terceroNombre.trim().length > 0 && terceroNombre.trim().length < 3 && (
                        <p className="col-span-2 text-[10.5px] font-semibold text-red-600">Poné el nombre completo de quien retira.</p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="dadi-fade mt-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={direccion}
                      onChange={(e) => setDireccion(e.target.value)}
                      placeholder="Calle y número"
                      className="input h-10 text-[13px]"
                      aria-label="Dirección de envío"
                    />
                    <input
                      value={ciudad}
                      onChange={(e) => setCiudad(e.target.value)}
                      placeholder="Ciudad o localidad"
                      className="input h-10 text-[13px]"
                      aria-label="Ciudad de envío"
                    />
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-gray-500">¿Cuándo?</span>
                    {["Hoy", "Mañana", "A coordinar"].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCuando(c)}
                        className={`rounded-md border px-2.5 py-1 text-[11.5px] font-bold transition ${
                          cuando === c ? "border-ink bg-ink text-white" : "border-[#e0dbcd] bg-white text-gray-600 hover:border-ink"
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  {direccion.trim().length > 0 && direccion.trim().length < 5 && (
                    <p className="mt-1 text-[10.5px] font-semibold text-red-600">Poné la calle y el número para que llegue.</p>
                  )}

                  {/* mapa chiquito: ubica la dirección escrita y la deja guardada en el cliente */}
                  <MapaEnvio
                    direccion={direccion}
                    ciudad={ciudad}
                    clienteId={cliente.id}
                    clienteNombre={cliente.name}
                  />
                </div>
              )}
            </div>
          )}

          {/* ----------------------------- 5. COMPROBANTE ----------------------------- */}
          {paso === 5 && (
            <div className="card p-3">
              <Hero
                dibujo={<DibujoComprobante className="h-6 w-6" />}
                titulo="¿Qué le das al cliente?"
                bajada="La factura es el comprobante de venta; el remito acompaña la mercadería."
              />

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setKind("factura")}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                    esFactura ? "dadi-pop border-ink bg-ink text-white" : "border-[#e0dbcd] bg-white hover:border-ink"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <DibujoComprobante className={`h-6 w-6 shrink-0 ${esFactura ? "text-yellow" : "text-gray-400"}`} />
                    <span>
                      <span className="block text-[12.5px] font-bold leading-tight">Factura</span>
                      <span className={`block text-[9.5px] ${esFactura ? "text-white/65" : "text-gray-500"}`}>comprobante de venta</span>
                    </span>
                  </span>
                  {esFactura && <Check className="h-4 w-4 shrink-0" />}
                </button>

                <button
                  type="button"
                  onClick={() => setKind("remito")}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                    !esFactura ? "dadi-pop border-ink bg-ink text-white" : "border-[#e0dbcd] bg-white hover:border-ink"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <DibujoCamion className={`h-6 w-6 shrink-0 ${!esFactura ? "text-yellow" : "text-gray-400"}`} />
                    <span>
                      <span className="block text-[12.5px] font-bold leading-tight">Remito</span>
                      <span className={`block text-[9.5px] ${!esFactura ? "text-white/65" : "text-gray-500"}`}>
                        para entregar
                      </span>
                    </span>
                  </span>
                  {!esFactura && <Check className="h-4 w-4 shrink-0" />}
                </button>
              </div>

              {esFactura && (
                <div className="mt-2">
                  <p className="label">Letra</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["A", "B", "C"] as Letra[]).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setLetra(l)}
                        className={`rounded-lg border py-1.5 transition ${
                          letra === l
                            ? "dadi-pop border-ink bg-yellow text-ink"
                            : "border-[#e0dbcd] bg-white text-gray-600 hover:border-ink"
                        }`}
                      >
                        <span className="block text-[14px] font-black leading-none">{l}</span>
                        <span className="mt-0.5 block text-[9px] font-semibold leading-tight">
                          {l === "A" ? "responsable" : l === "B" ? "consumidor" : "monotributo"}
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-[10.5px] leading-snug text-gray-500">
                    {letra === "A"
                      ? "Discrimina IVA. Necesita el CUIT del cliente."
                      : letra === "B"
                        ? "La más común. No discrimina IVA."
                        : "Para clientes monotributistas."}
                  </p>
                </div>
              )}

              {esFactura && letra === "A" && (
                <div className="dadi-fade mt-2 grid grid-cols-2 gap-1.5 rounded-lg bg-[#fffdf7] p-2">
                  <input
                    value={cliente.name === CONSUMIDOR_FINAL.name ? "" : cliente.name}
                    onChange={(e) => setCliente({ ...cliente, name: e.target.value })}
                    placeholder="Razón social"
                    className="input h-10 text-[13px]"
                    aria-label="Razón social"
                  />
                  <input
                    value={cliente.doc}
                    onChange={(e) => setCliente({ ...cliente, doc: e.target.value.replace(/\D/g, "").slice(0, 11), docTipo: 80 })}
                    placeholder="CUIT"
                    className={`input h-10 font-mono text-[13px] ${cliente.doc && !cuitValido(cliente.doc) ? "border-red-400" : ""}`}
                    inputMode="numeric"
                    aria-label="CUIT"
                  />
                  {cliente.doc && !cuitValido(cliente.doc) && (
                    <p className="col-span-2 text-[10.5px] font-semibold text-red-600">Ese CUIT no cierra: revisá el último número.</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ------------------------------- 6. REVISAR ------------------------------- */}
          {paso === 6 && (
            <>
              <div className="card p-3">
                <Hero
                  dibujo={<DibujoCheck className="h-6 w-6" />}
                  titulo="Revisá y emití"
                  bajada="Si algo no está bien, tocá cambiar en cualquier bloque."
                />

                <div className="grid gap-1.5 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#faf8f2] px-2.5 py-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <DibujoComprobante className="h-4 w-4 shrink-0 text-gray-400" />
                      <div className="min-w-0">
                        <p className="text-[9px] font-bold uppercase tracking-[0.08em] text-gray-500">Comprobante</p>
                        <p className="truncate text-[12.5px] font-bold text-ink">{kind === "remito" ? "Remito" : `Factura ${letra}`}</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => setPaso(5)} className="shrink-0 text-[10.5px] font-bold text-brand-dark hover:underline">
                      cambiar
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#faf8f2] px-2.5 py-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <DibujoPersona className="h-4 w-4 shrink-0 text-gray-400" />
                      <div className="min-w-0">
                        <p className="text-[9px] font-bold uppercase tracking-[0.08em] text-gray-500">Cliente</p>
                        <p className="truncate text-[12.5px] font-bold text-ink">{cliente.name}</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => setPaso(1)} className="shrink-0 text-[10.5px] font-bold text-brand-dark hover:underline">
                      cambiar
                    </button>
                  </div>

                  {kind !== "remito" && (
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-[#faf8f2] px-2.5 py-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <DibujoTarjeta className="h-4 w-4 shrink-0 text-gray-400" />
                        <div className="min-w-0">
                          <p className="text-[9px] font-bold uppercase tracking-[0.08em] text-gray-500">Pago</p>
                          <p className="truncate text-[12.5px] font-bold text-ink">
                            {medioPago}
                            {medioPago === "Efectivo" && pagaCents > 0 ? ` · vuelto ${plata(Math.max(0, vuelto))}` : ""}
                          </p>
                        </div>
                      </div>
                      <button type="button" onClick={() => setPaso(3)} className="shrink-0 text-[10.5px] font-bold text-brand-dark hover:underline">
                        cambiar
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#faf8f2] px-2.5 py-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {entregaModo === "envio" ? (
                        <DibujoCamion className="h-4 w-4 shrink-0 text-gray-400" />
                      ) : (
                        <DibujoLocal className="h-4 w-4 shrink-0 text-gray-400" />
                      )}
                      <div className="min-w-0">
                        <p className="text-[9px] font-bold uppercase tracking-[0.08em] text-gray-500">Entrega</p>
                        <p className="truncate text-[12px] font-bold text-ink">{textoEntrega(entrega)}</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => setPaso(4)} className="shrink-0 text-[10.5px] font-bold text-brand-dark hover:underline">
                      cambiar
                    </button>
                  </div>
                </div>
              </div>

              <div className="card p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-gray-500">
                    {items.length} producto{items.length === 1 ? "" : "s"}
                  </p>
                  <button type="button" onClick={() => setPaso(2)} className="text-[10.5px] font-bold text-brand-dark hover:underline">
                    cambiar
                  </button>
                </div>
                <ul className="mt-1 max-h-[calc(100vh-500px)] min-h-[60px] overflow-y-auto">
                  {items.map((it) => (
                    <li key={it.key} className="flex justify-between gap-3 border-b border-[#f5f1e8] py-0.5 text-[12px] last:border-0">
                      <span className="truncate text-gray-700">
                        {it.qty} × {it.name}
                      </span>
                      <span className="shrink-0 font-mono text-gray-600">{plata(lineaCents(it))}</span>
                    </li>
                  ))}
                </ul>

                {kind !== "remito" && letra === "A" && (
                  <div className="mt-1.5 space-y-0.5 border-t border-[#f0ece1] pt-1.5 text-[11px] text-gray-600">
                    {totales.porAlicuota.map((a) => (
                      <div key={a.iva} className="flex justify-between">
                        <span>
                          Neto {a.iva}% + IVA {a.iva}%
                        </span>
                        <span className="font-mono">
                          {plata(a.netoCents)} + {plata(a.ivaCents)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <details className="card px-3 py-2">
                <summary className="cursor-pointer text-[11px] font-semibold text-gray-500 hover:text-ink">Más opciones</summary>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  <label className="block">
                    <span className="label">Fecha</span>
                    <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="input h-9 font-mono text-[12px]" />
                  </label>
                  <label className="block">
                    <span className="label">Punto de venta</span>
                    <input
                      value={ptoVta}
                      onChange={(e) => setPtoVta(Math.max(1, Number(soloDigitos(e.target.value)) || 1))}
                      className="input h-9 font-mono text-[12px]"
                      inputMode="numeric"
                    />
                  </label>
                  <label className="col-span-2 block">
                    <span className="label">Observaciones</span>
                    <input
                      value={obs}
                      onChange={(e) => setObs(e.target.value)}
                      className="input h-9 text-[12px]"
                      placeholder="Opcional"
                    />
                  </label>
                </div>
              </details>
            </>
          )}
        </div>

        {/* ------------------------- resumen + botón (derecha) ------------------------- */}
        <aside className="dadi-in space-y-2 lg:sticky lg:top-16">
          <div className="card p-3">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-gray-400">Resumen</p>

            <div className="mt-1.5 space-y-1.5 text-[12px]">
              <div className="flex items-start gap-1.5">
                <DibujoPersona className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                <div className="min-w-0">
                  <p className="truncate font-bold text-ink">{cliente.name}</p>
                  {editandoDesc ? (
                    <div className="mt-0.5 flex items-center gap-1">
                      <input
                        autoFocus
                        defaultValue={descuento || ""}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") aplicarDescuento(Number(soloDigitos((e.target as HTMLInputElement).value)));
                        }}
                        onBlur={(e) => aplicarDescuento(Number(soloDigitos(e.target.value)))}
                        placeholder="0"
                        className="input h-6 w-12 px-1.5 font-mono text-[11px]"
                        inputMode="numeric"
                        aria-label="Descuento en porcentaje"
                      />
                      <span className="text-[10px] font-bold text-gray-500">% off</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditandoDesc(true)}
                      className="mt-0.5 flex items-center gap-1 text-[10px] text-gray-500 hover:text-ink"
                      title="Cambiar el descuento de toda la venta"
                    >
                      <span className="truncate">
                        {descuento > 0 ? `${descuento}% off` : "sin descuento"}
                        {cliente.id != null ? ` · ${medioPago}` : ""}
                      </span>
                      <Pencil className="h-2.5 w-2.5 shrink-0 opacity-60" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-1.5">
                <DibujoCodigo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                <p className="text-[11.5px] text-gray-600">
                  <b className="text-ink">{items.length}</b> producto{items.length === 1 ? "" : "s"} ·{" "}
                  <b className="text-ink">{totales.unidades}</b> u.
                </p>
              </div>

              {paso >= 3 && (
                <div className="flex items-start gap-1.5">
                  <DibujoTarjeta className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                  <p className="truncate text-[11.5px] text-gray-600">{medioPago}</p>
                </div>
              )}

              {paso >= 4 && (
                <div className="flex items-start gap-1.5">
                  {entregaModo === "envio" ? (
                    <DibujoCamion className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                  ) : (
                    <DibujoLocal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                  )}
                  <p className="text-[11.5px] leading-snug text-gray-600">{textoEntrega(entrega)}</p>
                </div>
              )}

              {paso >= 5 && (
                <div className="flex items-start gap-1.5">
                  <DibujoComprobante className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                  <p className="text-[11.5px] text-gray-600">{kind === "remito" ? "Remito" : `Factura ${letra}`}</p>
                </div>
              )}
            </div>

            <div className="mt-2 flex items-end justify-between border-t border-[#eae5da] pt-2">
              <span className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-gray-500">Total</span>
              <span
                key={totales.totalCents}
                className="mv-pop rounded-md px-1 font-mono text-[21px] font-extrabold leading-none text-ink"
              >
                {plata(totales.totalCents)}
              </span>
            </div>

            {paso === 6 ? (
              <>
                <button
                  type="button"
                  disabled={faltan.length > 0}
                  onClick={() => emitir(true)}
                  className="btn-primary mt-2 h-11 w-full bg-brand text-[14px] text-white transition hover:bg-brand-dark active:scale-95"
                >
                  <Printer className="h-4 w-4" /> Emitir e imprimir
                </button>
                <button
                  type="button"
                  disabled={faltan.length > 0}
                  onClick={() => emitir(false)}
                  className="mt-1 w-full text-[10.5px] font-semibold text-gray-500 underline-offset-2 hover:text-ink hover:underline disabled:opacity-40"
                >
                  emitir sin imprimir
                </button>
                <button
                  type="button"
                  onClick={() => setFormato(formato === "a4" ? "ticket" : "a4")}
                  className="mt-1 w-full text-[10.5px] font-semibold text-gray-500 hover:text-ink"
                  title="Cambiar el tamaño de hoja"
                >
                  imprime en {formato === "a4" ? "hoja A4" : "ticket 80"} · cambiar
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={paso === 2 ? items.length === 0 : paso === 4 ? !entregaOk : false}
                onClick={() => irA(paso + 1)}
                className="btn-primary mt-2 h-11 w-full bg-brand text-[14px] text-white transition hover:bg-brand-dark active:scale-95"
              >
                Seguir <ChevronRight className="h-4 w-4" />
              </button>
            )}

            {paso === 2 && items.length === 0 && (
              <p className="mt-1 text-center text-[10px] text-gray-400">Cargá un producto para seguir</p>
            )}
            {paso === 4 && !entregaOk && (
              <p className="mt-1 text-center text-[10px] text-gray-400">
                {entregaModo === "retiro" ? "Falta el nombre de quien retira" : "Falta la dirección del envío"}
              </p>
            )}
            {paso === 6 && faltan.length > 0 && (
              <p className="mt-1 text-center text-[10px] font-semibold text-red-600">Falta: {faltan.join(" · ")}</p>
            )}
            {paso === 6 && aviso && <p className="mt-1 text-center text-[10px] font-semibold text-red-600">{aviso}</p>}
          </div>

          <p className="px-1 text-[9.5px] leading-snug text-gray-400">
            Simulado: no se envía a ARCA y no se guarda en la base. Queda en este navegador.
          </p>
        </aside>
      </div>
    </div>
  );
}
