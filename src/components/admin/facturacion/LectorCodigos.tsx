"use client";

/**
 * Lector de códigos (versión simple).
 *
 * Dos piezas chiquitas que usa el mostrador:
 *
 *   usePistola()   escucha la pistola USB/Bluetooth en toda la pantalla.
 *                  La pistola "tipea" el código y manda Enter, así que no
 *                  hace falta hacer clic en ninguna casilla antes.
 *
 *   BotonCamara()  abre la cámara del celular/tablet y lee el código.
 *
 * La casilla para escribir o pegar el código está en el mostrador: es la
 * misma donde se busca por nombre. Una sola, para no marear.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, X } from "lucide-react";

type DetectedBarcode = { rawValue?: string };
type DetectorLike = { detect: (src: CanvasImageSource) => Promise<DetectedBarcode[]> };
type DetectorCtor = new (o: { formats: string[] }) => DetectorLike;

const FORMATOS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "codabar", "qr_code"];

function detectorCtor(): DetectorCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { BarcodeDetector?: DetectorCtor };
  return w.BarcodeDetector ?? null;
}

/** Escucha la pistola en toda la pantalla. Devuelve cuántos códigos leyó. */
export function usePistola(onCodigo: (codigo: string) => void, activo = true) {
  const buffer = useRef<{ texto: string; t: number }>({ texto: "", t: 0 });

  useEffect(() => {
    if (!activo) return;

    const esCampo = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
    };

    const onKey = (e: KeyboardEvent) => {
      if (esCampo(e.target)) return;
      const ahora = Date.now();
      if (ahora - buffer.current.t > 320) buffer.current.texto = "";
      buffer.current.t = ahora;

      if (e.key === "Enter") {
        const texto = buffer.current.texto;
        buffer.current.texto = "";
        if (texto.length >= 4) {
          e.preventDefault();
          onCodigo(texto);
        }
        return;
      }
      if (e.key.length === 1) buffer.current.texto += e.key;
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activo, onCodigo]);
}

/** Botón de cámara + vista de la cámara mientras está prendida. */
export function BotonCamara({ onCodigo }: { onCodigo: (codigo: string) => void }) {
  const [prendida, setPrendida] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopRef = useRef<number | null>(null);

  const apagar = useCallback(() => {
    if (loopRef.current) {
      window.clearTimeout(loopRef.current);
      loopRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setPrendida(false);
  }, []);

  useEffect(() => () => apagar(), [apagar]);

  const prender = useCallback(async () => {
    setError(null);
    const Ctor = detectorCtor();
    if (!Ctor) {
      setError("Este navegador no lee códigos con la cámara. Usá la pistola o escribí el código.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Este equipo no da acceso a la cámara.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setPrendida(true);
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
              onCodigo(valor);
              apagar();
              return;
            }
          }
        } catch {
          /* frame ilegible: seguimos */
        }
        loopRef.current = window.setTimeout(tick, 220);
      };
      loopRef.current = window.setTimeout(tick, 400);
    } catch {
      setError("No se pudo abrir la cámara. Revisá los permisos del navegador.");
      apagar();
    }
  }, [apagar, onCodigo]);

  return (
    <div>
      {prendida ? (
        <button type="button" className="btn-outline h-9" onClick={apagar}>
          <CameraOff className="h-4 w-4" /> Apagar cámara
        </button>
      ) : (
        <button type="button" className="btn-outline h-9" onClick={prender}>
          <Camera className="h-4 w-4" /> Usar cámara
        </button>
      )}

      {error && <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-red-700">{error}</p>}

      {prendida && (
        <div className="relative mt-2 overflow-hidden rounded-xl border border-ink/20 bg-black">
          <video ref={videoRef} playsInline muted className="h-52 w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-24 w-60 rounded-lg border-2 border-yellow/90 shadow-[0_0_0_9999px_rgba(0,0,0,.35)]" />
          </div>
          <button
            type="button"
            onClick={apagar}
            className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white"
            aria-label="Cerrar cámara"
          >
            <X className="h-4 w-4" />
          </button>
          <p className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-1.5 text-center text-[11px] font-semibold text-white">
            Apuntá al código y esperá
          </p>
        </div>
      )}
    </div>
  );
}
