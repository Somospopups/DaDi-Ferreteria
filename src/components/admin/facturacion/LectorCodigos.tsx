"use client";

/**
 * Lector de códigos del mostrador.
 *
 * Tres formas de cargar un producto, en el mismo lugar:
 *  1. Pistola USB / Bluetooth: escribe el código como si fuera un teclado y
 *     manda Enter. Se escucha en toda la pantalla, así no hay que hacer clic
 *     en ningún campo primero.
 *  2. Cámara del celular o de la tablet (usa el lector del navegador).
 *  3. A mano: se pega o se escribe el código.
 *
 * El código se busca en el campo "Código" (SKU) del producto. Si el producto
 * no tiene código cargado, se agrega buscándolo por nombre.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, ScanLine, X } from "lucide-react";

type DetectedBarcode = { rawValue?: string };
type DetectorLike = { detect: (src: CanvasImageSource) => Promise<DetectedBarcode[]> };
type DetectorCtor = new (o: { formats: string[] }) => DetectorLike;

const FORMATOS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "codabar", "qr_code"];

function detectorCtor(): DetectorCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { BarcodeDetector?: DetectorCtor };
  return w.BarcodeDetector ?? null;
}

export default function LectorCodigos({
  onCodigo,
  activo = true,
}: {
  onCodigo: (codigo: string) => void;
  /** si está en false (por ejemplo, hay un modal abierto) no escucha la pistola */
  activo?: boolean;
}) {
  const [codigo, setCodigo] = useState("");
  const [camara, setCamara] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ultimo, setUltimo] = useState<{ codigo: string; ok: boolean } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const bufferRef = useRef<{ texto: string; t: number }>({ texto: "", t: 0 });

  const emitir = useCallback(
    (raw: string) => {
      const limpio = raw.trim();
      if (!limpio) return;
      setUltimo({ codigo: limpio, ok: true });
      onCodigo(limpio);
      setCodigo("");
    },
    [onCodigo],
  );

  /* ---------- 1) pistola: tecleo rápido en cualquier parte de la pantalla ---------- */
  useEffect(() => {
    if (!activo) return;
    const objetivo = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
    };

    const onKey = (e: KeyboardEvent) => {
      if (objetivo(e.target)) return;
      const ahora = Date.now();
      // si pasó mucho tiempo, arranca de nuevo (no es una pistola)
      if (ahora - bufferRef.current.t > 320) bufferRef.current.texto = "";
      bufferRef.current.t = ahora;

      if (e.key === "Enter") {
        const texto = bufferRef.current.texto;
        bufferRef.current.texto = "";
        if (texto.length >= 4) {
          e.preventDefault();
          emitir(texto);
        }
        return;
      }
      if (e.key.length === 1) bufferRef.current.texto += e.key;
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activo, emitir]);

  /* ---------------------------- 2) cámara ---------------------------- */
  const apagarCamara = useCallback(() => {
    if (loopRef.current) {
      window.clearTimeout(loopRef.current);
      loopRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamara(false);
  }, []);

  useEffect(() => () => apagarCamara(), [apagarCamara]);

  const prenderCamara = useCallback(async () => {
    setError(null);
    const Ctor = detectorCtor();
    if (!Ctor) {
      setError("Este navegador no trae lector de códigos. Usá la pistola o escribí el código a mano.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("No hay acceso a la cámara en este equipo.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCamara(true);
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }
      const detector = new Ctor({ formats: FORMATOS });
      const tick = async () => {
        const v = videoRef.current;
        if (!v || !streamRef.current) return;
        try {
          if (v.readyState >= 2) {
            const found = await detector.detect(v);
            const valor = found.find((f) => f.rawValue)?.rawValue;
            if (valor) {
              emitir(valor);
              apagarCamara();
              return;
            }
          }
        } catch {
          /* un frame que no se pudo leer: seguimos */
        }
        loopRef.current = window.setTimeout(tick, 220);
      };
      loopRef.current = window.setTimeout(tick, 400);
    } catch {
      setError("No se pudo abrir la cámara. Revisá los permisos del navegador.");
      apagarCamara();
    }
  }, [apagarCamara, emitir]);

  return (
    <div className="rounded-xl border border-[#eae5da] bg-[#fffdf7] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-yellow">
          <ScanLine className="h-3.5 w-3.5" /> lector
        </span>
        <input
          ref={inputRef}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              emitir(codigo);
            }
          }}
          placeholder="Escaneá o escribí el código y apretá Enter"
          className="input min-w-[180px] flex-1 font-mono text-[13px]"
          aria-label="Código de barras"
          inputMode="numeric"
          autoComplete="off"
        />
        <button type="button" className="btn-outline h-10" onClick={() => emitir(codigo)}>
          Agregar
        </button>
        {camara ? (
          <button type="button" className="btn-navy h-10" onClick={apagarCamara}>
            <CameraOff className="h-4 w-4" /> Apagar cámara
          </button>
        ) : (
          <button type="button" className="btn-outline h-10" onClick={prenderCamara}>
            <Camera className="h-4 w-4" /> Cámara
          </button>
        )}
      </div>

      <p className="mt-1.5 text-[11px] text-gray-500">
        La pistola funciona sin hacer clic en ningún lado: apuntá y dispará. El código se busca en el campo{" "}
        <b>Código</b> del producto.
      </p>

      {ultimo && !camara && (
        <p className="mt-1 font-mono text-[11px] text-gray-500">
          último código: <b className="text-ink">{ultimo.codigo}</b>
        </p>
      )}

      {error && (
        <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-red-700">{error}</p>
      )}

      {camara && (
        <div className="relative mt-3 overflow-hidden rounded-xl border border-ink/20 bg-black">
          <video ref={videoRef} playsInline muted className="h-56 w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-24 w-64 rounded-lg border-2 border-yellow/90 shadow-[0_0_0_9999px_rgba(0,0,0,.35)]" />
          </div>
          <button
            type="button"
            onClick={apagarCamara}
            className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white"
            aria-label="Cerrar cámara"
          >
            <X className="h-4 w-4" />
          </button>
          <p className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-1.5 text-center text-[11px] font-semibold text-white">
            Apuntá al código de barras y esperá el pitido visual
          </p>
        </div>
      )}
    </div>
  );
}
