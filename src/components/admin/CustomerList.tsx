"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Phone, MessageCircle, Search, Wallet, X, Users, Check } from "lucide-react";
import { fmtARS, fmtDate } from "@/lib/format";
import CustomerFicha from "./CustomerFicha";
import { getCustomerFichaAction } from "@/lib/actions/customers";
import type { CustomerFichaData, CustomerRow, FichaSubView } from "@/lib/customer-types";

export type { CustomerRow };

type Filter = "todos" | "deuda" | "aldia";

function waLink(phone: string | null) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return null;
  const full = digits.startsWith("54") ? digits : "54" + digits;
  return `https://wa.me/${full}`;
}

function norm(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function parseVer(ver: string | null): FichaSubView | null {
  if (!ver) return null;
  const m = /^(factura|nc|pedido)-(\d+)$/.exec(ver);
  if (!m) return null;
  return { kind: m[1] as FichaSubView["kind"], id: Number(m[2]) };
}

export default function CustomerList({
  rows,
  perms = { clientes: true, facturacion: true },
  initialFicha = null,
}: {
  rows: CustomerRow[];
  /** v28: funciones habilitadas dentro de la ficha (dueño → ambas) */
  perms?: { clientes: boolean; facturacion: boolean };
  /** v34: ficha ya cargada por el servidor cuando la URL trae ?ficha=N (enlace directo, sin espera) */
  initialFicha?: CustomerFichaData | null;
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const fichaParam = Number(sp.get("ficha"));
  const verParam = parseVer(sp.get("ver"));
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("todos");
  const [openId, setOpenId] = useState<number | null>(
    Number.isInteger(fichaParam) && fichaParam > 0 ? fichaParam : null
  );

  useEffect(() => {
    if (Number.isInteger(fichaParam) && fichaParam > 0) {
      setOpenId(fichaParam);
      if (initialFicha && initialFicha.customer.id === fichaParam) setFichaSeed(initialFicha);
    }
  }, [fichaParam, initialFicha]);

  const conDeuda = rows.filter((r) => r.debt_total > 0).length;
  const alDia = rows.length - conDeuda;

  const visible = useMemo(() => {
    const needle = norm(q.trim());
    const digitsQ = q.replace(/\D/g, "");
    return rows.filter((r) => {
      if (filter === "deuda" && r.debt_total <= 0) return false;
      if (filter === "aldia" && r.debt_total > 0) return false;
      if (!needle) return true;
      const hay = norm(`${r.name} ${r.email} ${r.phone ?? ""} ${r.city ?? ""} ${r.cuit ?? ""}`);
      if (hay.includes(needle)) return true;
      if (digitsQ.length > 2) {
        const digitsHay = `${r.phone ?? ""}${r.cuit ?? ""}${r.id}`.replace(/\D/g, "");
        return digitsHay.includes(digitsQ);
      }
      return false;
    });
  }, [rows, q, filter]);

  // ============ v33: el buscador queda SIEMPRE visible y la ficha aparece DEBAJO ============
  const [closing, setClosing] = useState(false);
  const closeT = useRef<number | null>(null);
  useEffect(() => () => { if (closeT.current) window.clearTimeout(closeT.current); }, []);

  // v34: al pasar el mouse por un cliente se trae su ficha de ANTES (precarga).
  // Al hacer clic ya está lista: la ficha aparece al instante, sin "Cargando…".
  const prefetchRef = useRef(new Map<number, CustomerFichaData>());
  // v34: enlace directo (?ficha=N): el servidor ya mandó la ficha armada → se usa de entrada
  const [fichaSeed, setFichaSeed] = useState<CustomerFichaData | null>(
    initialFicha && openId !== null && initialFicha.customer.id === openId ? initialFicha : null
  );
  function prefetchFicha(id: number) {
    if (prefetchRef.current.has(id)) return;
    getCustomerFichaAction(id).then((res) => {
      if (res.ok) prefetchRef.current.set(id, res.data);
    }).catch(() => {});
  }

  function openFicha(id: number) {
    if (closeT.current) { window.clearTimeout(closeT.current); closeT.current = null; }
    setClosing(false);
    const seed = prefetchRef.current.get(id) ?? (initialFicha && initialFicha.customer.id === id ? initialFicha : null);
    setFichaSeed(seed);
    setOpenId(id);
    // v34: la URL cambia SIN ir al servidor (Next escucha el pushState nativo):
    // abrir la ficha es instantáneo; la recarga del listado se hace al cerrar.
    window.history.pushState(null, "", `/admin/clientes?ficha=${id}`);
  }

  // v34: botón "atrás" del navegador → si la URL ya no trae ?ficha, se cierra la ficha
  useEffect(() => {
    const onPop = () => {
      const f = Number(new URLSearchParams(window.location.search).get("ficha"));
      if (Number.isInteger(f) && f > 0) return;
      if (closeT.current) { window.clearTimeout(closeT.current); closeT.current = null; }
      setClosing(false);
      setOpenId(null);
      setFichaSeed(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // v33: cierre con la misma animación de entrada, al revés; después vuelven los clientes
  function closeFicha() {
    if (openId === null || closing) return;
    setClosing(true);
    closeT.current = window.setTimeout(() => {
      closeT.current = null;
      if (openId !== null) prefetchRef.current.delete(openId);
      setOpenId(null);
      setFichaSeed(null);
      setClosing(false);
      window.history.replaceState(null, "", "/admin/clientes");
      // refresca los datos del listado sin recargar nada (en segundo plano)
      router.refresh();
    }, 200);
  }
  // v33: usar el buscador o un filtro con la ficha abierta la cierra y muestra el listado filtrado
  function onSearchChange(v: string) {
    setQ(v);
    if (openId !== null) closeFicha();
  }
  function onFilterChange(k: Filter) {
    setFilter(k);
    if (openId !== null) closeFicha();
  }

  const CHIPS: { key: Filter; label: string; count: number }[] = [
    { key: "todos", label: "Todos", count: rows.length },
    { key: "deuda", label: "Con deuda", count: conDeuda },
    { key: "aldia", label: "Al día", count: alDia },
  ];

  return (
    <div className="space-y-4">
      {/* Buscador + filtros — v33: SIEMPRE visibles, también con la ficha abierta */}
      <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={q}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar por nombre, correo, teléfono, CUIT o ciudad…"
            aria-label="Buscar clientes"
            className="input w-full py-2.5 pl-9 pr-9"
          />
          {q && (
            <button
              onClick={() => setQ("")}
              aria-label="Borrar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CHIPS.map((c) => {
            const active = filter === c.key;
            const isDeuda = c.key === "deuda";
            return (
              <button
                key={c.key}
                onClick={() => onFilterChange(c.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold transition ${
                  active
                    ? isDeuda
                      ? "border-rose-600 bg-rose-600 text-white"
                      : "border-navy bg-navy text-yellow"
                    : isDeuda && c.count > 0
                      ? "border-rose-200 bg-rose-50 text-rose-700 hover:border-rose-400"
                      : "border-gray-200 bg-white text-gray-600 hover:border-amber hover:text-amber"
                }`}
              >
                {isDeuda && <Wallet className="h-3.5 w-3.5" />}
                {c.label}
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${active ? "bg-white/25" : "bg-black/5"}`}>
                  {c.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {openId !== null ? (
        <CustomerFicha
          key={openId}
          userId={openId}
          initialSub={openId === fichaParam ? verParam : null}
          initialData={fichaSeed}
          onClose={closeFicha}
          perms={perms}
          closing={closing}
        />
      ) : (
        <div className="lista-enter space-y-4">
      {q.trim() && (
        <p className="px-1 text-xs font-semibold text-gray-500">
          {visible.length === 0
            ? `Ningún cliente coincide con «${q.trim()}».`
            : `${visible.length} cliente${visible.length > 1 ? "s" : ""} para «${q.trim()}».`}
        </p>
      )}

      {visible.length === 0 ? (
        <div className="card flex flex-col items-center py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-yellow/25 text-ink">
            {filter === "deuda" && rows.length > 0 ? <Wallet className="h-7 w-7" /> : <Users className="h-7 w-7" />}
          </span>
          <p className="mt-3 text-lg font-bold text-gray-800">
            {filter === "deuda" && rows.length > 0 && !q.trim() ? "No hay clientes con deuda" : "Sin resultados"}
          </p>
          <p className="mt-1 max-w-sm text-sm text-gray-500">
            {filter === "deuda" && rows.length > 0 && !q.trim()
              ? "Todos los pedidos activos figuran como cobrados. Si cobraste por fuera del sistema, marcalo en la ficha del cliente."
              : filter === "aldia" && !q.trim()
                ? "Ningún cliente está al día: revisá las fichas."
                : "Probá con otro nombre, correo o número, o cambiá el filtro."}
          </p>
          <button
            onClick={() => { setQ(""); setFilter("todos"); }}
            className="btn mt-4 border border-gray-300 bg-white px-4 py-2 text-sm font-bold text-gray-700 hover:border-amber hover:text-amber"
          >
            Ver todos los clientes
          </button>
        </div>
      ) : (
        /* ====== Listado con el mismo estilo que la pantalla «Usuarios» ====== */
        <div className="card overflow-hidden">
          <div className="overflow-x-auto thin-scroll">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-3 py-3">Cliente</th>
                  <th className="px-3 py-3">Ciudad</th>
                  <th className="px-3 py-3">Cuenta</th>
                  <th className="px-3 py-3">Registro</th>
                  <th className="px-3 py-3 text-right">Pedidos</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Total comprado</th>
                  <th className="px-3 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visible.map((c) => {
                  const wa = waLink(c.phone);
                  return (
                    <tr
                      key={c.id}
                      id={`cli-row-${c.id}`}
                      onClick={() => openFicha(c.id)}
                      onMouseEnter={() => prefetchFicha(c.id)}
                      onFocus={() => prefetchFicha(c.id)}
                      onKeyDown={(e) => { if (e.key === "Enter") openFicha(c.id); }}
                      tabIndex={0}
                      role="button"
                      aria-label={`Abrir ficha de ${c.name}`}
                      className="cursor-pointer transition hover:bg-gray-50/60 focus:bg-gray-50/60 focus:outline-none"
                    >
                      <td className="px-3 py-3">
                        <div className="min-w-0 max-w-[300px]">
                          <p className="truncate font-semibold text-gray-800">{c.name}</p>
                          <p className="truncate text-xs text-gray-400">{c.email}</p>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">{c.city ?? "—"}</td>
                      <td className="px-3 py-3">
                        {c.debt_total > 0 ? (
                          <>
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700">
                              <Wallet className="h-3 w-3" /> Debe {fmtARS(c.debt_total)}
                            </span>
                            <p className="mt-1 text-[10.5px] text-rose-400">{c.debt_count} pedido{c.debt_count > 1 ? "s" : ""} sin cobrar</p>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-brand-light px-2.5 py-1 text-[11px] font-bold text-brand-dark">
                            <Check className="h-3 w-3" /> Al día
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500">{fmtDate(c.created_at)}</td>
                      <td className="px-3 py-3 text-right font-semibold text-gray-700">{c.orders_count}</td>
                      <td className="px-3 py-3 text-right font-semibold text-gray-700">{fmtARS(c.orders_total)}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {wa && (
                            <a
                              href={wa}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title="Escribir por WhatsApp"
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white transition hover:brightness-95"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {c.phone && (
                            <a
                              href={`tel:${c.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              title={`Llamar al ${c.phone}`}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy text-yellow transition hover:bg-black"
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onMouseEnter={() => prefetchFicha(c.id)}
                            onClick={(e) => { e.stopPropagation(); openFicha(c.id); }}
                            className="ml-1 whitespace-nowrap rounded-lg bg-yellow px-2 py-1.5 text-[11px] font-extrabold text-ink transition hover:bg-yellow-dark"
                          >
                            Abrir ficha
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </div>
      )}
    </div>
  );
}
