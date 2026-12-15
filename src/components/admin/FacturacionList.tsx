"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ReceiptText, Search, X, ShieldCheck, Clock, Ban, ChevronRight, BadgeDollarSign } from "lucide-react";
import { fmtARS } from "@/lib/format";

export type FactDoc = {
  id: number;
  kind: "factura" | "nota_credito";
  userId: number;
  cliente: string;
  codigo: string;
  titulo: string; // "Factura A" / "NC B" / "Factura (interna)"...
  letra: string;
  total: number;
  fecha: string; // dd/mm
  creado: string; // ISO-ish para ordenar
  estado: "emitida" | "interna" | "anulada";
  cae: string | null;
  anuladaPor: string | null;
};

type Filtro = "todas" | "emitidas" | "internas" | "anuladas" | "nc";

function norm(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export default function FacturacionList({ docs }: { docs: FactDoc[] }) {
  const [q, setQ] = useState("");
  const [f, setF] = useState<Filtro>("todas");

  const counts = {
    todas: docs.length,
    emitidas: docs.filter((d) => d.kind === "factura" && d.estado === "emitida").length,
    internas: docs.filter((d) => d.kind === "factura" && d.estado === "interna").length,
    anuladas: docs.filter((d) => d.kind === "factura" && d.estado === "anulada").length,
    nc: docs.filter((d) => d.kind === "nota_credito").length,
  };

  const visible = useMemo(() => {
    const needle = norm(q.trim());
    const digitsQ = q.replace(/\D/g, "");
    return docs.filter((d) => {
      if (f === "emitidas" && !(d.kind === "factura" && d.estado === "emitida")) return false;
      if (f === "internas" && !(d.kind === "factura" && d.estado === "interna")) return false;
      if (f === "anuladas" && !(d.kind === "factura" && d.estado === "anulada")) return false;
      if (f === "nc" && d.kind !== "nota_credito") return false;
      if (!needle) return true;
      const hay = norm(`${d.cliente} ${d.codigo} ${d.titulo} ${d.cae ?? ""} ${d.anuladaPor ?? ""}`);
      if (hay.includes(needle)) return true;
      if (digitsQ.length > 2 && `${d.codigo}${d.cae ?? ""}`.replace(/\D/g, "").includes(digitsQ)) return true;
      return false;
    });
  }, [docs, q, f]);

  const totalEmitidas = docs.filter((d) => d.kind === "factura" && d.estado === "emitida").reduce((a, d) => a + d.total, 0);
  const totalNC = docs.filter((d) => d.kind === "nota_credito").reduce((a, d) => a + d.total, 0);
  const totalInternas = docs.filter((d) => d.kind === "factura" && d.estado === "interna").reduce((a, d) => a + d.total, 0);

  const CHIPS: { key: Filtro; label: string; count: number }[] = [
    { key: "todas", label: "Todas", count: counts.todas },
    { key: "emitidas", label: "Emitidas en ARCA", count: counts.emitidas },
    { key: "internas", label: "Internas (sin CAE)", count: counts.internas },
    { key: "anuladas", label: "Anuladas", count: counts.anuladas },
    { key: "nc", label: "Notas de crédito", count: counts.nc },
  ];

  return (
    <div className="space-y-4">
      {/* métricas */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-light"><ShieldCheck className="h-5 w-5 text-brand-dark" /></span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Emitidas en ARCA</p>
            <p className="text-lg font-extrabold text-gray-900">{counts.emitidas} <span className="text-sm font-bold text-gray-500">· {fmtARS(totalEmitidas)}</span></p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-yellow/30"><Clock className="h-5 w-5 text-amber" /></span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Internas sin emitir</p>
            <p className="text-lg font-extrabold text-gray-900">{counts.internas} <span className="text-sm font-bold text-gray-500">· {fmtARS(totalInternas)}</span></p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-50"><BadgeDollarSign className="h-5 w-5 text-rose-600" /></span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Notas de crédito</p>
            <p className="text-lg font-extrabold text-gray-900">{counts.nc} <span className="text-sm font-bold text-rose-600">−{fmtARS(totalNC)}</span></p>
          </div>
        </div>
      </div>

      {/* buscador + filtros */}
      <div className="card flex flex-col gap-3 p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por cliente, número, CAE, F-0001-… o NC-0001-…"
            aria-label="Buscar comprobantes"
            className="input w-full py-2.5 pl-9 pr-9"
          />
          {q && (
            <button onClick={() => setQ("")} aria-label="Borrar búsqueda" className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-gray-400 hover:bg-gray-100">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CHIPS.map((c) => {
            const active = f === c.key;
            return (
              <button
                key={c.key}
                onClick={() => setF(c.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold transition ${
                  active ? "border-navy bg-navy text-yellow" : "border-gray-200 bg-white text-gray-600 hover:border-amber hover:text-amber"
                }`}
              >
                {c.label}
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${active ? "bg-white/25" : "bg-black/5"}`}>{c.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="card flex flex-col items-center py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-yellow/25 text-ink"><ReceiptText className="h-7 w-7" /></span>
          <p className="mt-3 text-lg font-bold text-gray-800">Sin comprobantes</p>
          <p className="mt-1 max-w-sm text-sm text-gray-500">
            {q.trim() ? `Ningún comprobante coincide con «${q.trim()}».` : "Las facturas se crean desde la ficha del cliente (tildando remitos)."}
          </p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="hidden items-center gap-2 border-b border-gray-100 bg-bone/60 px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-gray-400 sm:flex">
            <span className="w-28">Tipo</span>
            <span className="w-28">N° interno</span>
            <span className="flex-1">Cliente</span>
            <span className="w-28 text-right">Total</span>
            <span className="w-24 text-right">Fecha</span>
            <span className="w-4" />
          </div>
          <div className="divide-y divide-gray-100">
            {visible.map((d) => {
              const href = d.kind === "factura" ? `/admin/clientes/${d.userId}/facturas/${d.id}` : `/admin/clientes/${d.userId}/notas-credito/${d.id}`;
              const badge =
                d.kind === "nota_credito"
                  ? `bg-rose-50 text-rose-700`
                  : d.estado === "emitida"
                    ? "bg-brand-light text-brand-dark"
                    : d.estado === "anulada"
                      ? "bg-gray-200 text-gray-500 line-through"
                      : "bg-yellow/30 text-ink";
              return (
                <Link key={`${d.kind}-${d.id}`} href={href} className="flex flex-wrap items-center gap-2 px-4 py-3 transition hover:bg-gray-50/70 sm:flex-nowrap">
                  <span className="w-28 shrink-0">
                    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${badge}`}>
                      {d.kind === "nota_credito" ? <BadgeDollarSign className="h-3 w-3" /> : d.estado === "emitida" ? <ShieldCheck className="h-3 w-3" /> : d.estado === "anulada" ? <Ban className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {d.titulo}
                    </span>
                  </span>
                  <span className="w-28 shrink-0 text-xs font-black text-gray-700">{d.codigo}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-gray-800">{d.cliente}</span>
                    <span className="block truncate text-[11px] text-gray-400">
                      {d.estado === "anulada" ? `Anulada por ${d.anuladaPor ?? "nota de crédito"}` : d.cae ? `CAE ${d.cae}` : "Pendiente de emitir en ARCA"}
                    </span>
                  </span>
                  <span className={`w-28 shrink-0 text-right text-sm font-extrabold ${d.kind === "nota_credito" ? "text-rose-600" : "text-gray-900"}`}>
                    {d.kind === "nota_credito" ? "−" : ""}{fmtARS(d.total)}
                  </span>
                  <span className="w-24 shrink-0 text-right text-xs text-gray-500">{d.fecha}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" />
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
