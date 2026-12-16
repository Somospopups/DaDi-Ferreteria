import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { getComprobanteFactura, getComprobanteNotaCredito } from "@/lib/comprobante";
import PublicComprobante from "@/components/store/PublicComprobante";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Comprobante — DA-DI Ferretería",
  robots: { index: false, follow: false },
};

export default async function ComprobantePublico({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{20,64}$/.test(token)) notFound();

  const db = await getDb();
  const inv = await db.get("SELECT id FROM invoices WHERE share_token = ?", token) as { id: number } | undefined;
  if (inv) {
    const c = await getComprobanteFactura(inv.id);
    if (!c) notFound();
    return <PublicComprobante c={c} pdfUrl={`/comprobante/${token}/pdf`} token={token} />;
  }

  const cn = await db.get("SELECT id FROM credit_notes WHERE share_token = ?", token) as { id: number } | undefined;
  if (cn) {
    const c = await getComprobanteNotaCredito(cn.id);
    if (!c) notFound();
    return <PublicComprobante c={c} pdfUrl={`/comprobante/${token}/pdf`} token={token} />;
  }

  notFound();
}
