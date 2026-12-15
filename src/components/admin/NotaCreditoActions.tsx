"use client";

import ComprobanteShare from "./ComprobanteShare";

export default function NotaCreditoActions({
  creditId, userId, codigo, pdfUrl, phone, email, mensaje,
}: {
  creditId: number; userId: number; codigo: string; pdfUrl: string;
  phone: string | null; email: string; mensaje: string;
}) {
  return (
    <ComprobanteShare
      kind="nota_credito"
      id={creditId}
      userId={userId}
      codigo={codigo}
      pdfUrl={pdfUrl}
      phone={phone}
      email={email}
      mensaje={mensaje}
    />
  );
}
