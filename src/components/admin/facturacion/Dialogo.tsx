"use client";

/**
 * Diálogos de la app (estilo iOS), para no usar NUNCA los popups del navegador.
 *
 * - `Dialogo`     : confirmar / cancelar, con un texto y un botón rojo si es peligroso.
 * - admite hijos : si le pasás contenido (por ejemplo un input), va entre el
 *                   mensaje y los botones (sirve para pedir un motivo).
 *
 * Se dibuja dentro de la misma página (nada de window.confirm), centra en la
 * pantalla, oscurece el fondo y se cierra con Escape o tocando afuera.
 */

import { useEffect, useState } from "react";

const AZUL = "#0a84ff";
const ROJO = "#ff3b30";

export default function Dialogo({
  abierto,
  titulo,
  mensaje,
  textoOk = "Aceptar",
  textoCancelar = "Cancelar",
  peligro = false,
  onOk,
  onCancel,
  children,
}: {
  abierto: boolean;
  titulo: string;
  mensaje?: string;
  textoOk?: string;
  textoCancelar?: string;
  peligro?: boolean;
  onOk: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  /* entra y sale animado: se desmonta recién cuando termina el fade de salida */
  const [visible, setVisible] = useState(abierto);
  const [saliendo, setSaliendo] = useState(false);
  useEffect(() => {
    if (abierto) {
      setVisible(true);
      setSaliendo(false);
      return;
    }
    if (!visible) return;
    setSaliendo(true);
    const t = window.setTimeout(() => {
      setVisible(false);
      setSaliendo(false);
    }, 170);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    function tecla(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
      if (e.key === "Enter" && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        onOk();
      }
    }
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [abierto, onOk, onCancel]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="fixed inset-0 z-[90] flex items-center justify-center p-4"
      style={{
        background: "rgba(0,0,0,.34)",
        backdropFilter: "blur(3px)",
        animation: saliendo ? "dadi-velo-out .17s ease-in both" : "dadi-velo .16s ease-out both",
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <style>{`
        @keyframes dadi-velo { from { opacity: 0 } to { opacity: 1 } }
        @keyframes dadi-caja { from { opacity: 0; transform: scale(.88) } to { opacity: 1; transform: scale(1) } }
        @keyframes dadi-velo-out { from { opacity: 1 } to { opacity: 0 } }
        @keyframes dadi-caja-out { from { opacity: 1; transform: scale(1) } to { opacity: 0; transform: scale(.94) } }
      `}</style>

      <div
        className="w-[312px] max-w-full overflow-hidden rounded-[15px] text-center"
        style={{
          background: "rgba(249,249,249,.96)",
          boxShadow: "0 18px 50px -12px rgba(0,0,0,.5)",
          animation: saliendo
            ? "dadi-caja-out .17s ease-in both"
            : "dadi-caja .2s cubic-bezier(.2,.9,.3,1.2) both",
        }}
      >
        <div className="px-4 pb-3 pt-4">
          <h3 className="text-[15.5px] font-extrabold leading-tight text-[#111]">{titulo}</h3>
          {mensaje && <p className="mt-1 text-[12.5px] leading-snug text-[#4b5563]">{mensaje}</p>}
          {children && <div className="mt-3 text-left">{children}</div>}
        </div>

        <div className="h-[0.5px] w-full bg-black/15" />

        <div className="flex">
          <button
            type="button"
            onClick={onCancel}
            className="h-[44px] flex-1 text-[15px] font-semibold text-[#0a84ff] transition active:bg-black/[0.06] hover:bg-black/[0.04]"
            style={{ color: AZUL, borderRight: "0.5px solid rgba(0,0,0,.15)" }}
          >
            {textoCancelar}
          </button>
          <button
            type="button"
            onClick={onOk}
            className="h-[44px] flex-1 text-[15px] font-bold transition active:bg-black/[0.06] hover:bg-black/[0.04]"
            style={{ color: peligro ? ROJO : AZUL }}
          >
            {textoOk}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Atajo: diálogo para pedir un texto corto (reemplaza window.prompt). */
export function DialogoTexto({
  abierto,
  titulo,
  mensaje,
  valor,
  onCambio,
  placeholder,
  textoOk = "Aceptar",
  onOk,
  onCancel,
}: {
  abierto: boolean;
  titulo: string;
  mensaje?: string;
  valor: string;
  onCambio: (v: string) => void;
  placeholder?: string;
  textoOk?: string;
  onOk: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialogo abierto={abierto} titulo={titulo} mensaje={mensaje} textoOk={textoOk} onOk={onOk} onCancel={onCancel}>
      <input
        autoFocus
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-[9px] border border-black/15 bg-white px-2.5 text-[13px] text-ink outline-none focus:border-[#0a84ff]"
      />
    </Dialogo>
  );
}
