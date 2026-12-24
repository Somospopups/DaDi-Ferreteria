"use client";

/**
 * Impresión de comprobantes simulados.
 *
 * No usa PDF ni librerías: arma un HTML con estilos propios, lo abre en una
 * ventana nueva y dispara el diálogo de impresión. Dos formatos:
 *   - ticket 80 mm (impresora térmica del mostrador)
 *   - A4 (hoja común, para archivo o para mandar por mail)
 *
 * Todos los documentos llevan la leyenda de que son SIMULADOS y sin validez
 * fiscal, para que nadie los confunda con un comprobante de verdad.
 */

import { COND_IVA, DOC_TIPO, fechaCorta, fmtNumero, nombreComprobante, plata, textoEntrega, type Doc, type Letra } from "./tipos";

export type Emisor = {
  razon: string;
  cuit: string;
  ptoVta: number;
  condIva: number;
  direccion: string;
  telefono: string;
  email: string;
  inicioActividades: string;
};

const esc = (s: string | null | undefined) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function letraBox(letra: Letra | "R", chica = false): string {
  return `<div class="letra" style="${chica ? "width:34px;height:34px;font-size:20px;line-height:34px" : ""}">${letra}</div>`;
}

function tipoTexto(doc: Doc): string {
  if (doc.kind === "remito") return "REMITO";
  if (doc.kind === "nc") return "NOTA DE CRÉDITO";
  return "FACTURA";
}

function codigoComprobante(doc: Doc): string {
  const n = doc.kind === "remito" ? 0 : doc.kind === "nc" ? { A: 3, B: 8, C: 13 }[doc.letra] : { A: 1, B: 6, C: 11 }[doc.letra];
  return String(n).padStart(3, "0");
}

/* ------------------------------- ticket --------------------------------- */

export function htmlTicket(doc: Doc, e: Emisor): string {
  const items = doc.items
    .map(
      (it) => `<tr>
        <td class="c">${it.qty}</td>
        <td class="d">${esc(it.name)}${it.descPct ? ` <span class="desc">(-${it.descPct}%)</span>` : ""}</td>
        <td class="r">${plata(Math.round(it.precioCents * (1 - it.descPct / 100)))}</td>
        <td class="r b">${plata(Math.round(it.precioCents * it.qty * (1 - it.descPct / 100)))}</td>
      </tr>`,
    )
    .join("");

  const iva =
    doc.kind === "remito"
      ? ""
      : doc.letra === "A"
        ? `<div class="fila"><span>Neto gravado</span><span>${plata(doc.netoCents)}</span></div>
           <div class="fila"><span>IVA 21%</span><span>${plata(doc.ivaCents)}</span></div>`
        : `<div class="fila chico"><span>IVA contenido</span><span>${plata(doc.ivaCents)}</span></div>`;

  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<title>${tipoTexto(doc)} ${doc.letra} ${doc.numeroFmt}</title>
<style>
  @page { size: 80mm auto; margin: 3mm; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: ui-monospace, "Courier New", monospace; font-size:11px; color:#000; width:72mm; }
  .centro { text-align:center; }
  .marca { font-family: Arial, Helvetica, sans-serif; font-weight:800; font-size:19px; letter-spacing:-.5px; }
  .marca span { background:#fdd613; padding:0 3px; }
  .linea { border-top:1px dashed #000; margin:5px 0; }
  .fila { display:flex; justify-content:space-between; gap:8px; }
  .fila.chico { font-size:10px; color:#333; }
  .tipo { display:flex; align-items:center; gap:6px; justify-content:center; margin:6px 0 2px; }
  .letra { width:26px;height:26px;border:2px solid #000;border-radius:4px;font-weight:800;font-size:16px;
           line-height:24px;text-align:center;font-family:Arial,sans-serif; }
  .tipo b { font-size:12px; letter-spacing:.5px; }
  table { width:100%; border-collapse:collapse; }
  th { font-size:9px; text-align:left; border-bottom:1px solid #000; padding:2px 0; font-weight:700; }
  td { padding:2px 0; vertical-align:top; font-size:10.5px; }
  td.c { width:7mm; }
  td.r { text-align:right; white-space:nowrap; }
  td.d { word-break:break-word; }
  td.b { font-weight:700; }
  .desc { font-size:9px; }
  .total { font-size:14px; font-weight:800; display:flex; justify-content:space-between; border-top:2px solid #000;
           margin-top:4px; padding-top:4px; }
  .cae { margin-top:6px; font-size:9.5px; }
  .sim { margin-top:6px; border:1px solid #000; padding:3px 4px; font-size:9px; text-align:center; letter-spacing:.4px; }
  .pie { font-size:9px; text-align:center; margin-top:5px; line-height:1.35; }
</style></head><body>
  <div class="centro">
    <div class="marca">DA-<span>DI</span></div>
    <div style="font-size:9.5px;margin-top:2px">${esc(e.razon)}</div>
    <div style="font-size:9px">${esc(e.direccion)}</div>
    <div style="font-size:9px">CUIT ${esc(e.cuit)} · ${esc(COND_IVA[e.condIva] ?? "")}</div>
    <div style="font-size:9px">Tel. ${esc(e.telefono)}</div>
  </div>
  <div class="linea"></div>
  <div class="tipo">${letraBox(doc.kind === "remito" ? "R" : doc.letra, true)}<b>${tipoTexto(doc)}</b></div>
  <div class="centro" style="font-size:10px">N° ${doc.numeroFmt}</div>
  <div class="centro" style="font-size:10px">${fechaCorta(doc.fecha)}${doc.kind === "remito" ? "" : ` · Cód. ${codigoComprobante(doc)}`}</div>
  <div class="linea"></div>
  <div class="fila"><span>Cliente</span><span>${esc(doc.cliente.name)}</span></div>
  ${doc.cliente.doc ? `<div class="fila"><span>${esc(DOC_TIPO[doc.cliente.docTipo] ?? "Doc.")}</span><span>${esc(doc.cliente.doc)}</span></div>` : ""}
  <div class="fila"><span>Cond. IVA</span><span>${esc(COND_IVA[doc.cliente.condIva] ?? "")}</span></div>
  ${doc.cliente.address ? `<div class="fila"><span>Domicilio</span><span>${esc(doc.cliente.address)}</span></div>` : ""}
  <div class="linea"></div>
  <table>
    <thead><tr><th class="c">Cant</th><th>Detalle</th><th class="r">P.Unit</th><th class="r">Importe</th></tr></thead>
    <tbody>${items}</tbody>
  </table>
  <div class="linea"></div>
  ${iva}
  <div class="total"><span>TOTAL</span><span>${plata(doc.totalCents)}</span></div>
  ${doc.medioPago ? `<div class="fila" style="font-size:10px;margin-top:3px"><span>Pago</span><span>${esc(doc.medioPago)}</span></div>` : ""}
  ${doc.pagaConCents && doc.pagaConCents > doc.totalCents ? `<div class="fila" style="font-size:10px"><span>Paga con</span><span>${plata(doc.pagaConCents)}</span></div><div class="fila" style="font-size:10px"><span>Vuelto</span><span>${plata(doc.pagaConCents - doc.totalCents)}</span></div>` : ""}
  ${doc.entrega ? `<div class="linea"></div><div style="font-size:10px"><b>${esc(textoEntrega(doc.entrega))}</b></div>` : ""}
  ${doc.motivo ? `<div class="cae">Motivo: ${esc(doc.motivo)}</div>` : ""}
  ${doc.ajustaA ? `<div class="cae">Ajusta a: ${esc(doc.ajustaA)}</div>` : ""}
  ${
    doc.kind === "remito"
      ? `<div class="cae">Documento no válido como factura.</div>`
      : `<div class="cae">CAE N° ${esc(doc.cae)}<br>Vto. CAE ${fechaCorta(doc.caeVto)}</div>`
  }
  <div class="sim">SIMULADO · SIN VALIDEZ FISCAL</div>
  <div class="pie">${esc(e.razon)} · ${esc(e.direccion)}<br>Documento generado en modo demostración</div>
</body></html>`;
}

/* ---------------------------------- A4 ---------------------------------- */

export function htmlA4(doc: Doc, e: Emisor): string {
  const filas = doc.items
    .map(
      (it, i) => `<tr>
        <td class="c">${i + 1}</td>
        <td>${esc(it.sku ?? "")}</td>
        <td>${esc(it.name)}${it.descPct ? ` <span class="desc">(desc. ${it.descPct}%)</span>` : ""}</td>
        <td class="c">${esc(it.unit)}</td>
        <td class="r">${it.qty}</td>
        <td class="r">${plata(Math.round(it.precioCents * (1 - it.descPct / 100)))}</td>
        <td class="r">${it.iva}%</td>
        <td class="r b">${plata(Math.round(it.precioCents * it.qty * (1 - it.descPct / 100)))}</td>
      </tr>`,
    )
    .join("");

  const ivaFilas =
    doc.kind === "remito"
      ? ""
      : doc.letra === "A"
        ? `<tr><td>Neto gravado</td><td class="r">${plata(doc.netoCents)}</td></tr>
           <tr><td>IVA 21%</td><td class="r">${plata(doc.ivaCents)}</td></tr>`
        : `<tr><td>IVA contenido (no discriminado)</td><td class="r">${plata(doc.ivaCents)}</td></tr>`;

  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<title>${tipoTexto(doc)} ${doc.letra} ${doc.numeroFmt}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: Arial, Helvetica, sans-serif; color:#131313; font-size:11px; position:relative; }
  .marca-agua { position:fixed; inset:0; display:flex; align-items:center; justify-content:center; pointer-events:none;
    font-size:96px; font-weight:900; color:rgba(19,19,19,.06); transform:rotate(-24deg); letter-spacing:6px; z-index:0; }
  .hoja { position:relative; z-index:1; border:1px solid #131313; }
  .cabeza { display:grid; grid-template-columns: 1fr auto 1fr; gap:8px; padding:10px 12px; border-bottom:1px solid #131313; }
  .emisor { font-size:11px; line-height:1.45; }
  .emisor .n { font-size:18px; font-weight:900; letter-spacing:-.5px; }
  .emisor .n span { background:#fdd613; padding:0 4px; }
  .centro { text-align:center; }
  .letra { width:56px; height:56px; border:2px solid #131313; border-radius:6px; font-size:34px; font-weight:900;
    line-height:52px; margin:0 auto; }
  .tipo { font-weight:800; font-size:12px; margin-top:4px; letter-spacing:.4px; }
  .nro { font-size:15px; font-weight:800; margin-top:6px; }
  .lado { text-align:right; font-size:10.5px; line-height:1.5; }
  .cliente { display:grid; grid-template-columns: 1fr 1fr; gap:10px; padding:10px 12px; border-bottom:1px solid #131313; }
  .cliente b { display:inline-block; min-width:74px; }
  table.items { width:100%; border-collapse:collapse; }
  table.items th { background:#f4f1e8; border-bottom:1px solid #131313; font-size:9.5px; text-transform:uppercase;
    letter-spacing:.4px; padding:5px 6px; text-align:left; }
  table.items td { padding:5px 6px; border-bottom:1px solid #e8e3d7; font-size:10.5px; }
  td.c, th.c { width:8mm; text-align:center; }
  td.r, th.r { text-align:right; white-space:nowrap; }
  .b { font-weight:700; }
  .desc { color:#666; font-size:9.5px; }
  .pie { display:grid; grid-template-columns: 1fr 78mm; border-top:1px solid #131313; }
  .pie .obs { padding:10px 12px; font-size:10px; line-height:1.5; border-right:1px solid #131313; }
  .pie .tot table { width:100%; border-collapse:collapse; }
  .pie .tot td { padding:4px 10px; font-size:10.5px; }
  .pie .tot tr.total td { font-size:15px; font-weight:900; border-top:2px solid #131313; }
  .qr { display:flex; gap:8px; align-items:flex-start; padding:8px 12px; border-top:1px solid #131313; }
  .qr .caja { width:64px; height:64px; border:1px solid #131313; display:flex; align-items:center; justify-content:center;
    font-size:8px; text-align:center; color:#777; }
  .qr .datos { font-size:9.5px; line-height:1.5; }
  .sim { margin-top:6px; border:2px solid #b91c1c; color:#b91c1c; padding:4px 6px; font-size:9.5px;
    font-weight:800; letter-spacing:.6px; text-align:center; }
</style></head><body>
  <div class="marca-agua">SIMULADO</div>
  <div class="hoja">
    <div class="cabeza">
      <div class="emisor">
        <div class="n">DA-<span>DI</span></div>
        <div>${esc(e.razon)}</div>
        <div>${esc(e.direccion)}</div>
        <div>CUIT ${esc(e.cuit)}</div>
        <div>${esc(COND_IVA[e.condIva] ?? "")}</div>
      </div>
      <div class="centro">
        ${letraBox(doc.kind === "remito" ? "R" : doc.letra)}
        <div class="tipo">${tipoTexto(doc)}</div>
        <div class="nro">${doc.numeroFmt}</div>
        <div style="font-size:9.5px">Cód. ${codigoComprobante(doc)}</div>
      </div>
      <div class="lado">
        <div><b>Fecha</b> ${fechaCorta(doc.fecha)}</div>
        <div><b>Punto de venta</b> ${fmtNumero(doc.ptoVta, 0).split("-")[0]}</div>
        <div><b>Inicio act.</b> ${fechaCorta(e.inicioActividades)}</div>
        <div><b>Tel.</b> ${esc(e.telefono)}</div>
        <div>${esc(e.email)}</div>
      </div>
    </div>

    <div class="cliente">
      <div>
        <div><b>Cliente</b> ${esc(doc.cliente.name)}</div>
        <div><b>${esc(DOC_TIPO[doc.cliente.docTipo] ?? "Documento")}</b> ${esc(doc.cliente.doc || "—")}</div>
      </div>
      <div>
        <div><b>Cond. IVA</b> ${esc(COND_IVA[doc.cliente.condIva] ?? "")}</div>
        <div><b>Domicilio</b> ${esc(doc.cliente.address ?? "—")}</div>
        ${doc.cliente.phone ? `<div><b>Tel.</b> ${esc(doc.cliente.phone)}</div>` : ""}
      </div>
    </div>

    <table class="items">
      <thead><tr>
        <th class="c">#</th><th>Código</th><th>Descripción</th><th class="c">Un.</th>
        <th class="r">Cant.</th><th class="r">P. unit.</th><th class="r">IVA</th><th class="r">Importe</th>
      </tr></thead>
      <tbody>${filas}</tbody>
    </table>

    <div class="pie">
      <div class="obs">
        ${doc.observaciones ? `<div>${esc(doc.observaciones)}</div>` : ""}
        ${doc.motivo ? `<div><b>Motivo:</b> ${esc(doc.motivo)}</div>` : ""}
        ${doc.ajustaA ? `<div><b>Comprobante que ajusta:</b> ${esc(doc.ajustaA)}</div>` : ""}
        ${doc.origen ? `<div><b>Origen:</b> ${esc(doc.origen.label)}</div>` : ""}
        ${doc.entrega ? `<div><b>Entrega:</b> ${esc(textoEntrega(doc.entrega))}</div>` : ""}
        ${doc.medioPago ? `<div><b>Forma de pago:</b> ${esc(doc.medioPago)}${doc.pagaConCents && doc.pagaConCents > doc.totalCents ? ` (paga con ${plata(doc.pagaConCents)}, vuelto ${plata(doc.pagaConCents - doc.totalCents)})` : ""}</div>` : ""}
        ${doc.estado === "anulado" ? `<div><b>ANULADA</b> por ${esc(doc.anuladaPor ?? "")}</div>` : ""}
        ${doc.kind === "remito" ? "<div>Documento no válido como factura.</div>" : ""}
      </div>
      <div class="tot">
        <table>
          ${ivaFilas}
          <tr class="total"><td>TOTAL</td><td class="r">${plata(doc.totalCents)}</td></tr>
        </table>
      </div>
    </div>

    <div class="qr">
      <div class="caja">QR<br>simulado</div>
      <div class="datos">
        ${
          doc.kind === "remito"
            ? "<div>Remito interno de mercadería. Sin CAE.</div>"
            : `<div><b>CAE N°</b> ${esc(doc.cae)}</div>
               <div><b>Fecha de vto. del CAE</b> ${fechaCorta(doc.caeVto)}</div>
               <div><b>Comprobante autorizado</b> (simulación)</div>`
        }
        <div class="sim">SIMULADO · SIN VALIDEZ FISCAL</div>
      </div>
    </div>
  </div>
</body></html>`;
}

/* ------------------------------- imprimir -------------------------------- */

export function imprimir(doc: Doc, emisor: Emisor, formato: "ticket" | "a4") {
  if (typeof window === "undefined") return;
  const html = formato === "ticket" ? htmlTicket(doc, emisor) : htmlA4(doc, emisor);

  // Se imprime desde un iframe oculto en vez de una ventana nueva: el navegador
  // bloquea las ventanas emergentes (Brave, Safari y los bloqueadores de popups)
  // y el botón parecía no hacer nada. El iframe no lo bloquea nadie.
  const previo = document.getElementById("dadi-impresion");
  if (previo) previo.remove();

  const marco = document.createElement("iframe");
  marco.id = "dadi-impresion";
  marco.title = "Comprobante";
  // fuera de la vista pero con tamaño real, para que el comprobante se arme
  // con el ancho de verdad (ticket 80 mm / hoja A4)
  marco.style.cssText =
    "position:fixed;left:-12000px;top:0;width:820px;height:1200px;border:0;opacity:0;pointer-events:none";
  marco.onload = () => {
    window.setTimeout(() => {
      const v = marco.contentWindow;
      if (!v) return;
      try {
        v.focus();
        v.print();
      } catch {
        /* si el navegador no deja, el comprobante queda igual en pantalla */
      }
    }, 150);
  };
  marco.srcdoc = html;
  document.body.appendChild(marco);
}

/* ------------------- mandar el comprobante al cliente ------------------- */

/** deja sólo los dígitos de un teléfono */
export function soloDigitos(s: string): string {
  return String(s ?? "").replace(/\D/g, "");
}

/**
 * Número listo para wa.me: si viene sin código de país se le pone 549
 * (Argentina, celular) y se le saca el 0 y el 15 que se escriben acá.
 */
export function waNumero(tel: string): string {
  let d = soloDigitos(tel);
  if (!d) return "";
  if (d.length > 10 && d.startsWith("54")) {
    // ya viene con código de país: sólo nos aseguramos el 9 de celular
    if (!d.startsWith("549")) d = `549${d.slice(2)}`;
    return d;
  }
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) {
    const area = d.slice(0, 3);
    const resto = d.slice(3).replace(/^15/, "");
    return `549${area}${resto}`;
  }
  return d;
}

/** El texto que le llega al cliente junto con el comprobante. */
export function mensajeWa(doc: Doc, e: Emisor): string {
  const n = doc.cliente.name?.trim() ?? "";
  const saludo = n && !/consumidor\s*final/i.test(n) ? ` ${n}` : "";
  return `Hola${saludo}! Te paso el comprobante de tu compra en ${e.razon}: ${nombreComprobante(
    doc.kind,
    doc.letra,
  )} ${doc.numeroFmt} por ${plata(doc.totalCents)}. Cualquier cosa escribinos. — ${e.direccion}`;
}

/** Link de WhatsApp con el mensaje ya escrito. */
export function linkWa(tel: string, mensaje: string): string {
  return `https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}`;
}

/** Baja el comprobante como archivo HTML (se abre y se imprime igual). */
export function descargarComprobante(doc: Doc, emisor: Emisor, formato: "ticket" | "a4") {
  const html = formato === "ticket" ? htmlTicket(doc, emisor) : htmlA4(doc, emisor);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${doc.kind}-${doc.letra}-${doc.numeroFmt}.html`.replace(/[^\w.-]+/g, "-");
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function nombreArchivo(doc: Doc): string {
  const tipo = doc.kind === "remito" ? "remito" : doc.kind === "nc" ? "nota-credito" : "factura";
  return `${tipo}-${doc.letra}-${doc.numeroFmt}.pdf`;
}

export function tituloDoc(doc: Doc): string {
  return `${nombreComprobante(doc.kind, doc.letra)} ${doc.numeroFmt}`;
}
