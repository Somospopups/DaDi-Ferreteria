import "server-only";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import fs from "node:fs";
import path from "node:path";

export type ComprobanteData = {
  kind: "factura" | "nota_credito";
  /** FACTURA | NOTA DE CRÉDITO */
  titulo: string;
  /** A / B / C (vacío si es interna) */
  letra: string;
  /** Código interno F-0001-0001 / NC-0001-0001 */
  codigo: string;
  emitida: boolean;
  cae: string | null;
  caeVtoLabel: string;
  cbteNroLabel: string;
  fechaLabel: string;
  /** Cliente */
  cliente: { nombre: string; cuit: string; condIva: string; direccion: string };
  items: { remito: string; detalle: string; monto: string }[];
  neto: string | null;
  iva: string | null;
  total: string;
  transp: string | null;
  qrDataUrl: string | null;
  qrUrl: string | null;
  /** Texto para la leyenda (anula factura, remitos agrupados, etc.) */
  leyenda: string;
  anuladaPor?: string | null;
};

const NEGRO = "#131313";
const GRIS = "#6b7280";
const AMARILLO = "#fdd613";
const VERDE = "#23a915";

function logoPath(): string | null {
  const p = path.join(process.cwd(), "public", "img", "brand", "dadi-logo.png");
  return fs.existsSync(p) ? p : null;
}

function bufferFrom(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

const fmt = (s: string | null) => (s ?? "").replace(/\u00A0/g, " ");

/** Factura / NC en A4 para imprimir o enviar por WhatsApp/correo */
export async function buildComprobanteA4(d: ComprobanteData): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 42, info: { Title: `${d.titulo} ${d.letra} ${d.codigo}`, Author: "DA-DI Ferretería" } });
  const pageW = doc.page.width;
  const M = 42;
  const W = pageW - M * 2;

  // --- Banda superior ---
  doc.rect(0, 0, pageW, 8).fill(AMARILLO);
  doc.rect(pageW * 0.55, 0, pageW * 0.45, 8).fill(VERDE);

  // --- Encabezado ---
  const lp = logoPath();
  let y = 34;
  if (lp) {
    try { doc.image(lp, M, y, { height: 44 }); } catch { /* sin logo */ }
  }
  const bx = M + 140;
  doc.font("Helvetica-Bold").fontSize(12).fillColor(NEGRO).text("DA-DI FERRETERÍA SA", bx, y);
  doc.font("Helvetica").fontSize(8.5).fillColor(GRIS);
  doc.text("San Juan 441 · X6272 Mattaldi, Córdoba", bx, y + 15);
  doc.text("(03583) 481-603 · WhatsApp 3583 404-907", bx, y + 26);

  // --- Caja del comprobante (derecha) ---
  const boxW = 190;
  const boxX = pageW - M - boxW;
  doc.roundedRect(boxX, y - 4, boxW, 86, 4).lineWidth(1).strokeColor(NEGRO).stroke();
  doc.font("Helvetica-Bold").fontSize(d.letra ? 26 : 12).fillColor(NEGRO).text(d.letra ? d.letra : d.titulo, boxX, y + 2, { width: boxW, align: "center" });
  doc.font("Helvetica-Bold").fontSize(d.letra ? 10 : 8).fillColor(d.letra ? NEGRO : GRIS).text(d.letra ? d.titulo : "Sin emitir en ARCA", boxX, y + 32, { width: boxW, align: "center" });
  doc.fillColor(NEGRO);
  doc.font("Helvetica").fontSize(8.5).fillColor(GRIS);
  doc.text(`N° ${d.cbteNroLabel || "—"}`, boxX, y + 48, { width: boxW, align: "center" });
  doc.text(`Fecha: ${d.fechaLabel}`, boxX, y + 60, { width: boxW, align: "center" });
  doc.font("Helvetica").fontSize(8).fillColor(GRIS).text(`Ref. interna: ${d.codigo}`, boxX, y + 70, { width: boxW, align: "center" });

  y += 98;
  doc.moveTo(M, y).lineTo(pageW - M, y).lineWidth(1.5).strokeColor(NEGRO).stroke();
  y += 12;

  // --- Cliente ---
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(GRIS).text("SEÑOR(ES)", M, y);
  y += 11;
  doc.font("Helvetica-Bold").fontSize(11.5).fillColor(NEGRO).text(d.cliente.nombre || "Consumidor Final", M, y, { width: W - 200 });
  y += 16;
  doc.font("Helvetica").fontSize(9).fillColor(NEGRO);
  if (d.cliente.cuit) { doc.text(`CUIT / CUIL: ${d.cliente.cuit}`, M, y); y += 12; }
  doc.text(`Condición frente al IVA: ${d.cliente.condIva}`, M, y); y += 12;
  if (d.cliente.direccion) { doc.text(d.cliente.direccion, M, y, { width: W - 200 }); y += 12; }

  if (d.anuladaPor) {
    y += 4;
    doc.roundedRect(M, y, 190, 20, 3).fillColor("#fee2e2").fill();
    doc.font("Helvetica-Bold").fontSize(9).fillColor("#b91c1c").text(`ANULADA por ${d.anuladaPor}`, M + 8, y + 5.5);
    y += 26;
  }

  y += 8;
  // --- Tabla ---
  const colRemito = M;
  const colDetalle = M + 88;
  const colMonto = pageW - M - 92;
  doc.roundedRect(M, y, W, 18, 3).fillColor("#f3f4f6").fill();
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(GRIS);
  doc.text("REMITO", colRemito + 6, y + 5.5);
  doc.text("DETALLE", colDetalle, y + 5.5);
  doc.text("MONTO", colMonto, y + 5.5, { width: 86, align: "right" });
  y += 24;

  doc.font("Helvetica").fontSize(9);
  for (const it of d.items) {
    const h = Math.max(14, doc.heightOfString(it.detalle || "—", { width: colMonto - colDetalle - 8 }));
    if (y + h > doc.page.height - 190) { doc.addPage(); y = 50; }
    doc.font("Helvetica-Bold").fillColor(NEGRO).text(it.remito || "—", colRemito + 6, y);
    doc.font("Helvetica").fillColor("#374151").text(it.detalle || "—", colDetalle, y, { width: colMonto - colDetalle - 8 });
    doc.fillColor(NEGRO).text(it.monto, colMonto, y, { width: 86, align: "right" });
    y += h + 5;
    doc.moveTo(M, y - 2).lineTo(pageW - M, y - 2).lineWidth(0.5).strokeColor("#e5e7eb").stroke();
  }

  // --- Totales ---
  y += 6;
  const totX = pageW - M - 220;
  if (d.neto) { doc.font("Helvetica").fontSize(9).fillColor(GRIS).text("Neto gravado", totX, y, { width: 120, align: "right" }); doc.fillColor(NEGRO).text(fmt(d.neto), totX + 130, y, { width: 88, align: "right" }); y += 13; }
  if (d.iva) { doc.font("Helvetica").fontSize(9).fillColor(GRIS).text("IVA 21%", totX, y, { width: 120, align: "right" }); doc.fillColor(NEGRO).text(fmt(d.iva), totX + 130, y, { width: 88, align: "right" }); y += 13; }
  doc.font("Helvetica-Bold").fontSize(11).fillColor(GRIS).text("TOTAL", totX, y + 1, { width: 120, align: "right" });
  doc.font("Helvetica-Bold").fontSize(15).fillColor(NEGRO).text(fmt(d.total), totX + 130, y - 2, { width: 88, align: "right" });
  y += 28;

  // --- CAE + QR ---
  if (d.emitida && d.cae) {
    if (y > doc.page.height - 200) { doc.addPage(); y = 50; }
    const boxH = 92;
    doc.roundedRect(M, y, W, boxH, 6).fillColor("#faf7f2").fill();
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(GRIS).text("COMPROBANTE AUTORIZADO POR ARCA", M + 14, y + 12);
    doc.font("Helvetica-Bold").fontSize(12).fillColor(NEGRO).text(`CAE N° ${d.cae}`, M + 14, y + 26);
    doc.font("Helvetica").fontSize(9).fillColor(NEGRO).text(`Vencimiento del CAE: ${d.caeVtoLabel}`, M + 14, y + 44);
    if (d.transp) {
      doc.font("Helvetica").fontSize(7).fillColor(GRIS).text(d.transp, M + 14, y + 59, { width: W - 150 });
    }
    if (d.qrDataUrl) {
      try {
        const png = Buffer.from(d.qrDataUrl.split(",")[1], "base64");
        doc.image(png, pageW - M - 84, y + 10, { width: 64 });
        doc.font("Helvetica").fontSize(5.5).fillColor(GRIS).text("QR oficial ARCA", pageW - M - 92, y + 77, { width: 80, align: "center", lineBreak: false });
      } catch { /* sin qr */ }
    }
    y += boxH + 10;
  }

  doc.font("Helvetica").fontSize(7.5).fillColor(GRIS).text(d.leyenda, M, y, { width: W });
  y = doc.y + 8;
  if (d.qrUrl) {
    doc.font("Helvetica").fontSize(6.5).fillColor(GRIS).text(`Verificación: ${d.qrUrl}`, M, y, { width: W });
    y = doc.y + 4;
  }

  // Pie (solo salta de página si de verdad no entra; el texto debe quedar dentro del margen)
  if (y > doc.page.height - 72) { doc.addPage(); }
  const fy = doc.page.height - 62;
  doc.moveTo(M, fy).lineTo(pageW - M, fy).lineWidth(0.5).strokeColor("#e5e7eb").stroke();
  doc.font("Helvetica").fontSize(7).fillColor(GRIS).text("DA-DI Ferretería · Materiales para la construcción · www.dadi-ferreteria.vercel.app", M, fy + 6, { width: W, align: "center", lineBreak: false });

  doc.end();
  return bufferFrom(doc);
}

/** Ticket térmico de 80 mm (impresoras de mostrador) */
export async function buildComprobanteTicket80(d: ComprobanteData): Promise<Buffer> {
  const WIDTH = 226.77; // 80mm en puntos
  // 1er trazo: medir alto real; 2do: crear el PDF con el alto justo (sin rollo de papel en blanco)
  const probe = new PDFDocument({ size: [WIDTH, 3000], margin: 10 });
  probe.on("data", () => {});
  drawTicket80(probe, d, WIDTH);
  const alto = Math.min(3000, Math.ceil(probe.y + 22));
  probe.end();

  const doc = new PDFDocument({ size: [WIDTH, alto], margin: 10 });
  drawTicket80(doc, d, WIDTH);
  doc.end();
  return bufferFrom(doc);
}

function drawTicket80(doc: PDFKit.PDFDocument, d: ComprobanteData, WIDTH: number) {
  const W = WIDTH - 20;

  const line = () => { doc.moveTo(10, doc.y).lineTo(WIDTH - 10, doc.y).lineWidth(0.5).strokeColor("#9ca3af").stroke(); doc.moveDown(0.4); };

  doc.font("Helvetica-Bold").fontSize(13).fillColor(NEGRO).text("DA-DI FERRETERÍA SA", 10, 10, { width: W, align: "center" });
  doc.font("Helvetica").fontSize(7.5).fillColor(GRIS);
  doc.text("San Juan 441 · Mattaldi, Córdoba", 10, doc.y, { width: W, align: "center" });
  doc.text("(03583) 481-603 · WhatsApp 3583 404-907", 10, doc.y, { width: W, align: "center" });
  doc.moveDown(0.5); line();

  doc.font("Helvetica-Bold").fontSize(d.letra ? 20 : 10).fillColor(NEGRO).text(`${d.titulo}${d.letra ? " " + d.letra : ""}`, 10, doc.y, { width: W, align: "center" });
  doc.font("Helvetica").fontSize(8);
  doc.text(`N° ${d.cbteNroLabel || "—"}  ·  ${d.fechaLabel}`, 10, doc.y, { width: W, align: "center" });
  doc.text(`Ref. ${d.codigo}`, 10, doc.y, { width: W, align: "center" });
  doc.moveDown(0.4); line();

  doc.font("Helvetica").fontSize(8.5).fillColor(NEGRO).text(`Cliente: ${d.cliente.nombre || "Consumidor Final"}`, 10, doc.y, { width: W });
  if (d.cliente.cuit) doc.text(`CUIT: ${d.cliente.cuit}`);
  doc.text(`IVA: ${d.cliente.condIva}`);
  if (d.anuladaPor) { doc.font("Helvetica-Bold").fillColor("#b91c1c").text(`ANULADA por ${d.anuladaPor}`); doc.fillColor(NEGRO); }
  doc.moveDown(0.4); line();

  doc.font("Helvetica").fontSize(8);
  for (const it of d.items) {
    doc.font("Helvetica").fillColor("#4b5563").text(`${it.detalle}`, 10, doc.y, { width: W });
    doc.text(`${it.remito} ${it.monto}`, 10, doc.y, { width: W });
    doc.moveDown(0.2);
  }
  line();

  if (d.neto) { doc.font("Helvetica").fillColor(GRIS).text("Neto gravado:", 10, doc.y, { width: W * 0.5, align: "left", continued: false }); doc.x += 0; }
  if (d.neto) doc.font("Helvetica").fillColor(NEGRO).text(fmt(d.neto), 10, doc.y - 9, { width: W, align: "right" });
  if (d.iva) doc.text(`IVA 21%: ${fmt(d.iva)}`, 10, doc.y, { width: W, align: "right" });
  doc.font("Helvetica-Bold").fontSize(14).text(`TOTAL ${fmt(d.total)}`, 10, doc.y + 2, { width: W, align: "right" });
  doc.moveDown(0.6);

  if (d.emitida && d.cae) {
    line();
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(NEGRO).text(`CAE N° ${d.cae}`, 10, doc.y, { width: W, align: "center" });
    doc.font("Helvetica").fontSize(8).text(`Vto CAE: ${d.caeVtoLabel}`, 10, doc.y, { width: W, align: "center" });
    if (d.qrDataUrl) {
      try {
        const png = Buffer.from(d.qrDataUrl.split(",")[1], "base64");
        doc.image(png, (WIDTH - 90) / 2, doc.y + 4, { width: 90 });
        doc.y += 102;
      } catch { /* sin qr */ }
    }
  }
  doc.moveDown(0.4);
  doc.font("Helvetica").fontSize(6.5).fillColor(GRIS).text(d.leyenda, 10, doc.y, { width: W, align: "center" });
  doc.moveDown(0.5);
  doc.text("¡Gracias por su compra!", 10, doc.y, { width: W, align: "center" });
}

/** Genera los data URLs del QR (para PDF) a partir de la URL oficial */
export async function qrPngDataUrl(url: string, width = 260): Promise<string | null> {
  try {
    return await QRCode.toDataURL(url, { width, margin: 1, errorCorrectionLevel: "M" });
  } catch {
    return null;
  }
}
