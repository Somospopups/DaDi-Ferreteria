"use client";

/**
 * Dibujos del mostrador.
 *
 * Son SVG hechos a mano (sin imágenes externas ni librerías): se ven nítidos
 * en cualquier pantalla, no pesan nada y heredan el color del texto.
 */

type Props = { className?: string };

const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** Venta de mostrador: persona */
export function DibujoPersona({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <circle cx="24" cy="16" r="7" {...base} />
      <path d="M11 40c0-7.2 5.8-13 13-13s13 5.8 13 13" {...base} />
      <circle cx="24" cy="16" r="3.2" fill="currentColor" opacity=".18" stroke="none" />
    </svg>
  );
}

/** Productos: código de barras */
export function DibujoCodigo({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect x="7" y="12" width="34" height="24" rx="4" {...base} />
      <path d="M13 18v12M17 18v12M21 18v12M26 18v12M30 18v12M34 18v12" {...base} strokeWidth={2.2} />
    </svg>
  );
}

/** Efectivo */
export function DibujoBillete({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect x="6" y="15" width="36" height="19" rx="3" {...base} />
      <circle cx="24" cy="24.5" r="5" {...base} />
      <path d="M11 20v9M37 20v9" {...base} opacity=".5" />
      <circle cx="24" cy="24.5" r="5" fill="currentColor" opacity=".15" stroke="none" />
    </svg>
  );
}

/** Transferencia */
export function DibujoTransferencia({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M8 18h26l-5-5M40 30H14l5 5" {...base} />
      <circle cx="10" cy="18" r="2.5" fill="currentColor" stroke="none" opacity=".35" />
      <circle cx="38" cy="30" r="2.5" fill="currentColor" stroke="none" opacity=".35" />
    </svg>
  );
}

/** Mercado Pago / QR */
export function DibujoQR({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect x="9" y="9" width="13" height="13" rx="2.5" {...base} />
      <rect x="26" y="9" width="13" height="13" rx="2.5" {...base} />
      <rect x="9" y="26" width="13" height="13" rx="2.5" {...base} />
      <path d="M27 27h3v3h-3zM33 27h6v3M27 33v6M33 33h6v6" {...base} strokeWidth={2} />
      <rect x="13" y="13" width="5" height="5" fill="currentColor" stroke="none" />
      <rect x="30" y="13" width="5" height="5" fill="currentColor" stroke="none" />
      <rect x="13" y="30" width="5" height="5" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Tarjeta (débito / crédito) */
export function DibujoTarjeta({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect x="6" y="13" width="36" height="22" rx="4" {...base} />
      <path d="M6 20h36" {...base} />
      <rect x="11" y="26" width="9" height="5" rx="1.5" fill="currentColor" stroke="none" opacity=".35" />
      <path d="M31 28.5h6" {...base} opacity=".6" />
    </svg>
  );
}

/** Cuenta corriente: libreta */
export function DibujoLibreta({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect x="8" y="10" width="30" height="28" rx="3" {...base} />
      <path d="M15 10v28" {...base} opacity=".6" />
      <path d="M20 19h13M20 25h13M20 31h8" {...base} />
      <circle cx="38" cy="34" r="6" fill="currentColor" stroke="none" opacity=".15" />
    </svg>
  );
}

/** Retiro en el local */
export function DibujoLocal({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M8 20l4-9h24l4 9" {...base} />
      <path d="M8 20c0 2.2 1.8 4 4 4s4-1.8 4-4c0 2.2 1.8 4 4 4s4-1.8 4-4c0 2.2 1.8 4 4 4s4-1.8 4-4c0 2.2 1.8 4 4 4s4-1.8 4-4" {...base} />
      <path d="M11 26v13h26V26" {...base} />
      <path d="M19 39v-8h10v8" {...base} />
      <rect x="19" y="31" width="10" height="8" fill="currentColor" stroke="none" opacity=".12" />
    </svg>
  );
}

/** Envío a domicilio */
export function DibujoCamion({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M4 14h22v18H4z" {...base} />
      <path d="M26 20h8l6 7v5h-14z" {...base} />
      <circle cx="12" cy="35" r="3.5" {...base} />
      <circle cx="33" cy="35" r="3.5" {...base} />
      <path d="M9 20h8M9 25h6" {...base} opacity=".5" />
      <circle cx="12" cy="35" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="33" cy="35" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Una tercera persona retira */
export function DibujoPersona2({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <circle cx="19" cy="17" r="6" {...base} />
      <path d="M8 38c0-6 5-11 11-11s11 5 11 11" {...base} />
      <circle cx="34" cy="20" r="5" {...base} opacity=".65" />
      <path d="M29 38c0-4 2.5-7.5 6-9" {...base} opacity=".65" />
    </svg>
  );
}

/** Comprobante */
export function DibujoComprobante({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M12 7h24v34l-4-3-4 3-4-3-4 3-4-3-4 3z" {...base} />
      <path d="M18 16h12M18 22h12M18 28h7" {...base} />
    </svg>
  );
}

/** Revisar / listo */
export function DibujoCheck({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <circle cx="24" cy="24" r="16" {...base} />
      <path d="M16 24.5l5.5 5.5L33 19" {...base} strokeWidth={2.4} />
      <circle cx="24" cy="24" r="16" fill="currentColor" stroke="none" opacity=".08" />
    </svg>
  );
}

/** Escáner con cámara */
export function DibujoCamara({ className = "h-8 w-8" }: Props) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M9 17h6l3-4h12l3 4h6v18H9z" {...base} />
      <circle cx="24" cy="26" r="6" {...base} />
      <circle cx="24" cy="26" r="6" fill="currentColor" stroke="none" opacity=".12" />
    </svg>
  );
}
