"use client";

/**
 * Kit de movimiento de la facturación.
 *
 * Todo lo que aparece, se va, se agrega o se borra tiene su animación:
 *
 *   apretar una tarjeta ...... achica y vuelve (transition + active:scale)
 *   entrar a un paso ......... las tarjetas suben en escalera (mv-escalona)
 *   agregar un renglón ....... aparece desde la izquierda (mv-entrar)
 *   borrar un renglón ........ se va y colapsa (mv-salir / mv-colapsa)
 *   cambiar el total ......... destello amarillo (mv-destello)
 *   abrir/cerrar la solapa ... pop al nacer, barrido al irse
 *   cartel de la app ......... entra con rebote, sale con fade
 *
 * Respeta "reducir movimiento" del sistema operativo: si está activado, no
 * anima nada (accesibilidad, y en el local hay gente que se marea).
 */

export function EstilosMovimiento() {
  return (
    <style>{`
      @keyframes mvSubir   { from { opacity:0; transform: translateY(9px) } to { opacity:1; transform:none } }
      @keyframes mvEntrar  { from { opacity:0; transform: translateX(-10px) } to { opacity:1; transform:none } }
      @keyframes mvBajar   { from { opacity:0; transform: translateY(-12px) scale(.98) } to { opacity:1; transform:none } }
      @keyframes mvPop     { 0% { opacity:0; transform: scale(.82) } 62% { opacity:1; transform: scale(1.04) } 100% { opacity:1; transform: scale(1) } }
      @keyframes mvSalir   { from { opacity:1; transform:none } to { opacity:0; transform: translateX(-10px) scale(.92) } }
      @keyframes mvColapsa { from { opacity:1; max-height:80px } to { opacity:0; max-height:0 } }
      @keyframes mvDestello{ 0% { background-color: rgba(253,214,19,.65) } 100% { background-color: transparent } }
      @keyframes mvLatido  { 0%,100% { transform: scale(1) } 50% { transform: scale(1.04) } }
      @keyframes mvTemblor { 0%,100% { transform: translateX(0) } 22% { transform: translateX(-3px) } 68% { transform: translateX(3px) } }
      @keyframes mvLinea   { from { transform: scaleX(0) } to { transform: scaleX(1) } }
      @keyframes mvBrillo  { from { transform: translateX(-130%) skewX(-12deg) } to { transform: translateX(240%) skewX(-12deg) } }
      @keyframes mvDesplegar { from { opacity:0; transform: translateY(-10px) scaleY(.55) } to { opacity:1; transform:none } }
      @keyframes mvTrazo  { from { stroke-dashoffset: 48 } to { stroke-dashoffset: 0 } }
      @keyframes mvHalo   { 0% { transform: scale(.9); opacity:.55 } 70% { transform: scale(1.55); opacity:0 } 100% { transform: scale(1.55); opacity:0 } }
      @keyframes mvSaltito { 0%,100% { transform: translateY(0) } 45% { transform: translateY(-4px) } }

      .mv-subir    { animation: mvSubir .34s cubic-bezier(.22,1,.36,1) both }
      .mv-entrar   { animation: mvEntrar .3s cubic-bezier(.22,1,.36,1) both }
      .mv-bajar    { animation: mvBajar .3s cubic-bezier(.22,1,.36,1) both }
      .mv-pop      { animation: mvPop .34s cubic-bezier(.2,.9,.3,1.3) both }
      .mv-salir    { animation: mvSalir .22s ease-in both; pointer-events:none }
      .mv-colapsa  { animation: mvColapsa .26s ease-in both; overflow:hidden }
      .mv-destello { animation: mvDestello .8s ease-out both }
      .mv-latido   { animation: mvLatido 1.9s ease-in-out infinite }
      .mv-temblor  { animation: mvTemblor .3s ease-in-out both }
      .mv-saltito  { animation: mvSaltito 1.6s ease-in-out infinite }
      .mv-trazo    { stroke-dasharray: 48; stroke-dashoffset: 48; animation: mvTrazo .42s .1s ease-out forwards }
      .mv-halo     { animation: mvHalo 1.5s .15s ease-out both }
      .mv-desplegar{ transform-origin: top center; animation: mvDesplegar .32s cubic-bezier(.22,1,.36,1) both }
      .mv-linea    { transform-origin:left center; animation: mvLinea .34s cubic-bezier(.22,1,.36,1) both }

      /* los hijos directos entran en escalera */
      .mv-escalona > * { animation: mvSubir .36s cubic-bezier(.22,1,.36,1) both }
      .mv-escalona > *:nth-child(1) { animation-delay: 0ms }
      .mv-escalona > *:nth-child(2) { animation-delay: 50ms }
      .mv-escalona > *:nth-child(3) { animation-delay: 100ms }
      .mv-escalona > *:nth-child(4) { animation-delay: 150ms }
      .mv-escalona > *:nth-child(5) { animation-delay: 200ms }
      .mv-escalona > *:nth-child(n+6) { animation-delay: 240ms }

      /* barrido de luz al pasar por arriba de una tarjeta grande */
      .mv-brillo { position: relative; overflow: hidden }
      .mv-brillo::after {
        content: ""; position: absolute; inset: 0; pointer-events: none;
        background: linear-gradient(90deg, transparent, rgba(255,255,255,.45), transparent);
        transform: translateX(-130%) skewX(-12deg);
      }
      .mv-brillo:hover::after { animation: mvBrillo .7s ease-out }

      @media (prefers-reduced-motion: reduce) {
        .mv-subir,.mv-entrar,.mv-bajar,.mv-pop,.mv-salir,.mv-colapsa,.mv-destello,
        .mv-latido,.mv-temblor,.mv-saltito,.mv-linea,.mv-desplegar,.mv-trazo,.mv-halo,.mv-escalona > *,
        .mv-brillo:hover::after { animation: none !important }
      }
    `}</style>
  );
}
