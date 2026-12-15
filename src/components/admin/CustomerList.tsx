"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Phone, ChevronRight, ShoppingBag, MessageCircle, Search, Wallet, X, Users } from "lucide-react";
import { fmtARS } from "@/lib/format";

export type CustomerRow = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  city: string | null;
  cuit: string | null;
  created_at: string;
  orders_count: number;
  orders_total: number;
  last_order: string | null;
  notes_count: number;
  debt_total: number;
  debt_count: number;
};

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

export default function CustomerList({ rows }: { rows: CustomerRow[] }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("todos");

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

  const CHIPS: { key: Filter; label: string; count: number }[] = [
    { key: "todos", label: "Todos", count: rows.length },
    { key: "deuda", label: "Con deuda", count: conDeuda },
    { key: "aldia", label: "Al día", count: alDia },
  ];

  return (
    <div className="space-y-4">
      {/* Buscador + filtros */}
      <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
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
                onClick={() => setFilter(c.key)}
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
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((c) => {
            const wa = waLink(c.phone);
            return (
              <div key={c.id} className="card flex flex-col p-4 transition hover:border-yellow hover:shadow-md">
                <Link href={`/admin/clientes/${c.id}`} className="group flex items-start gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-navy text-lg font-black text-yellow">
                    {c.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-bold text-gray-900 group-hover:text-amber">{c.name}</span>
                    <span className="block truncate text-xs text-gray-500">{c.email}</span>
                    {c.city && <span className="block truncate text-xs text-gray-400">📍 {c.city}</span>}
                  </span>
                  <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-gray-300 group-hover:text-amber" />
                </Link>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-bone p-2.5 text-center">
                  <div>
                    <p className="flex items-center justify-center gap-1 text-[11px] font-bold uppercase tracking-wide text-gray-400">
                      <ShoppingBag className="h-3 w-3" /> Compras
                    </p>
                    <p className="text-sm font-extrabold text-gray-800">{c.orders_count}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Total</p>
                    <p className="text-sm font-extrabold text-gray-800">{fmtARS(c.orders_total)}</p>
                  </div>
                </div>

                {c.debt_total > 0 && (
                  <p className="mt-2 flex items-center justify-center gap-1.5 rounded-lg bg-rose-50 px-2 py-1.5 text-xs font-bold text-rose-700">
                    <Wallet className="h-3.5 w-3.5" /> Debe {fmtARS(c.debt_total)}
                    <span className="font-semibold text-rose-500">
                      ({c.debt_count} pedido{c.debt_count > 1 ? "s" : ""})
                    </span>
                  </p>
                )}

                <div className="mt-3 flex items-center gap-2">
                  <Link href={`/admin/clientes/${c.id}`} className="btn-primary flex-1 justify-center py-2 text-sm">
                    Abrir ficha
                  </Link>
                  {wa && (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noreferrer"
                      title="Escribir por WhatsApp"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white transition hover:brightness-95"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </a>
                  )}
                  {c.phone && (
                    <a
                      href={`tel:${c.phone}`}
                      title={`Llamar al ${c.phone}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy text-yellow transition hover:bg-black"
                    >
                      <Phone className="h-4 w-4" />
                    </a>
                  )}
                </div>
                {c.notes_count > 0 && (
                  <p className="mt-2 text-center text-[11px] font-semibold text-amber">
                    📝 {c.notes_count} anotaci{c.notes_count === 1 ? "ón" : "ones"}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
