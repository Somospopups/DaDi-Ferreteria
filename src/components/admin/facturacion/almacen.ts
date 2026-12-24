"use client";

/**
 * Almacén del circuito de facturación SIMULADO.
 *
 * Todo vive en el localStorage del navegador: no escribe una sola fila en la
 * base ni habla con ARCA. Si se limpia el navegador o se apreta "vaciar",
 * desaparece: es a propósito, así se puede probar el circuito entero sin
 * ensuciar los documentos reales de la ferretería.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  caeSimulado,
  caeVencimiento,
  claveContador,
  fmtNumero,
  hoyISO,
  nuevoId,
  totalesDe,
  type Cliente,
  type Doc,
  type DocKind,
  type Item,
  type Letra,
  type Origen,
} from "./tipos";

const CLAVE = "dadi:facturacion:sim:v1";

export type Estado = {
  docs: Doc[];
  contadores: Record<string, number>;
};

const VACIO: Estado = { docs: [], contadores: {} };

function leer(): Estado {
  if (typeof window === "undefined") return VACIO;
  try {
    const raw = window.localStorage.getItem(CLAVE);
    if (!raw) return VACIO;
    const parsed = JSON.parse(raw) as Partial<Estado>;
    return {
      docs: Array.isArray(parsed.docs) ? (parsed.docs as Doc[]) : [],
      contadores: parsed.contadores && typeof parsed.contadores === "object" ? parsed.contadores : {},
    };
  } catch {
    return VACIO;
  }
}

function escribir(e: Estado) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(e));
  } catch {
    /* sin lugar o bloqueado: el circuito sigue andando en memoria */
  }
}

export type EmitirInput = {
  kind: DocKind;
  letra: Letra;
  ptoVta: number;
  cliente: Cliente;
  items: Item[];
  fecha?: string;
  medioPago?: string;
  observaciones?: string;
  origen?: Origen | null;
  motivo?: string;
  ajustaA?: string | null;
};

export function useFacturacion() {
  const [estado, setEstado] = useState<Estado>(VACIO);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    setEstado(leer());
    setListo(true);
  }, []);

  const guardar = useCallback((fn: (e: Estado) => Estado) => {
    setEstado((prev) => {
      const next = fn(prev);
      escribir(next);
      return next;
    });
  }, []);

  /** emite un documento nuevo, con número correlativo y CAE simulado */
  const emitir = useCallback(
    (input: EmitirInput): Doc => {
      const fecha = input.fecha || hoyISO();
      const clave = claveContador(input.kind, input.letra, input.ptoVta);
      const totales = totalesDe(input.items, input.letra);

      let creado: Doc | null = null;
      guardar((prev) => {
        const numero = (prev.contadores[clave] ?? 0) + 1;
        const numeroFmt = fmtNumero(input.ptoVta, numero);
        const doc: Doc = {
          id: nuevoId("doc"),
          kind: input.kind,
          letra: input.letra,
          ptoVta: input.ptoVta,
          numero,
          numeroFmt,
          creado: new Date().toISOString(),
          fecha,
          cliente: input.cliente,
          items: input.items,
          netoCents: totales.netoCents,
          ivaCents: input.kind === "remito" ? 0 : totales.ivaCents,
          totalCents: totales.totalCents,
          estado: "emitido",
          cae: input.kind === "remito" ? "" : caeSimulado(numeroFmt, fecha),
          caeVto: input.kind === "remito" ? "" : caeVencimiento(fecha),
          medioPago: input.medioPago || "",
          observaciones: input.observaciones || "",
          origen: input.origen ?? null,
          motivo: input.motivo || "",
          ajustaA: input.ajustaA ?? null,
          anuladaPor: null,
          simulado: true,
        };
        creado = doc;
        return {
          docs: [doc, ...prev.docs],
          contadores: { ...prev.contadores, [clave]: numero },
        };
      });
      // el objeto se arma dentro del setState (síncrono en React 18/19)
      return creado ?? (null as unknown as Doc);
    },
    [guardar],
  );

  /** anula una factura con una nota de crédito por el total */
  const anularConNota = useCallback(
    (docId: string, motivo: string, ptoVta: number) => {
      guardar((prev) => {
        const src = prev.docs.find((d) => d.id === docId);
        if (!src || src.estado === "anulado") return prev;
        const clave = claveContador("nc", src.letra, ptoVta);
        const numero = (prev.contadores[clave] ?? 0) + 1;
        const numeroFmt = fmtNumero(ptoVta, numero);
        const items: Item[] = src.items.map((i) => ({ ...i, key: nuevoId("it") }));
        const nc: Doc = {
          id: nuevoId("doc"),
          kind: "nc",
          letra: src.letra,
          ptoVta,
          numero,
          numeroFmt,
          creado: new Date().toISOString(),
          fecha: hoyISO(),
          cliente: src.cliente,
          items,
          netoCents: src.netoCents,
          ivaCents: src.ivaCents,
          totalCents: src.totalCents,
          estado: "emitido",
          cae: caeSimulado(numeroFmt, hoyISO()),
          caeVto: caeVencimiento(hoyISO()),
          medioPago: "",
          observaciones: motivo,
          origen: { tipo: "factura", ref: src.id, label: src.numeroFmt },
          motivo,
          ajustaA: src.numeroFmt,
          anuladaPor: null,
          simulado: true,
        };
        const docs = prev.docs.map((d) =>
          d.id === docId ? { ...d, estado: "anulado" as const, anuladaPor: nc.numeroFmt } : d,
        );
        return {
          docs: [nc, ...docs],
          contadores: { ...prev.contadores, [clave]: numero },
        };
      });
    },
    [guardar],
  );

  /** nota de crédito parcial sobre una factura */
  const notaParcial = useCallback(
    (docId: string, importeCents: number, motivo: string, ptoVta: number) => {
      guardar((prev) => {
        const src = prev.docs.find((d) => d.id === docId);
        if (!src) return prev;
        const clave = claveContador("nc", src.letra, ptoVta);
        const numero = (prev.contadores[clave] ?? 0) + 1;
        const numeroFmt = fmtNumero(ptoVta, numero);
        const nc: Doc = {
          id: nuevoId("doc"),
          kind: "nc",
          letra: src.letra,
          ptoVta,
          numero,
          numeroFmt,
          creado: new Date().toISOString(),
          fecha: hoyISO(),
          cliente: src.cliente,
          items: [
            {
              key: nuevoId("it"),
              productId: null,
              sku: null,
              name: motivo || "Ajuste sobre " + src.numeroFmt,
              unit: "unidad",
              qty: 1,
              precioCents: importeCents,
              iva: 21,
              descPct: 0,
            },
          ],
          netoCents: Math.round(importeCents / (1 + 0.21)),
          ivaCents: importeCents - Math.round(importeCents / (1 + 0.21)),
          totalCents: importeCents,
          estado: "emitido",
          cae: caeSimulado(numeroFmt, hoyISO()),
          caeVto: caeVencimiento(hoyISO()),
          medioPago: "",
          observaciones: motivo,
          origen: { tipo: "factura", ref: src.id, label: src.numeroFmt },
          motivo,
          ajustaA: src.numeroFmt,
          anuladaPor: null,
          simulado: true,
        };
        return {
          docs: [nc, ...prev.docs],
          contadores: { ...prev.contadores, [clave]: numero },
        };
      });
    },
    [guardar],
  );

  /** copia las líneas de un comprobante a un remito */
  const remitoDesde = useCallback(
    (docId: string, ptoVta: number) => {
      guardar((prev) => {
        const src = prev.docs.find((d) => d.id === docId);
        if (!src) return prev;
        const clave = claveContador("remito", "C", ptoVta);
        const numero = (prev.contadores[clave] ?? 0) + 1;
        const numeroFmt = fmtNumero(ptoVta, numero);
        const totales = totalesDe(src.items, "C");
        const rem: Doc = {
          id: nuevoId("doc"),
          kind: "remito",
          letra: "C",
          ptoVta,
          numero,
          numeroFmt,
          creado: new Date().toISOString(),
          fecha: hoyISO(),
          cliente: src.cliente,
          items: src.items.map((i) => ({ ...i, key: nuevoId("it") })),
          netoCents: totales.netoCents,
          ivaCents: 0,
          totalCents: totales.totalCents,
          estado: "emitido",
          cae: "",
          caeVto: "",
          medioPago: "",
          observaciones: "",
          origen: { tipo: "factura", ref: src.id, label: src.numeroFmt },
          motivo: "",
          ajustaA: null,
          anuladaPor: null,
          simulado: true,
        };
        return {
          docs: [rem, ...prev.docs],
          contadores: { ...prev.contadores, [clave]: numero },
        };
      });
    },
    [guardar],
  );

  const borrar = useCallback(
    (docId: string) => guardar((prev) => ({ ...prev, docs: prev.docs.filter((d) => d.id !== docId) })),
    [guardar],
  );

  const vaciar = useCallback(() => guardar(() => ({ ...VACIO })), [guardar]);

  const docs = estado.docs;
  const porTipo = useMemo(
    () => ({
      factura: docs.filter((d) => d.kind === "factura"),
      remito: docs.filter((d) => d.kind === "remito"),
      nc: docs.filter((d) => d.kind === "nc"),
    }),
    [docs],
  );

  return { docs, porTipo, contadores: estado.contadores, listo, emitir, anularConNota, notaParcial, remitoDesde, borrar, vaciar };
}

export type FacturacionStore = ReturnType<typeof useFacturacion>;
