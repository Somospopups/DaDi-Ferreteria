import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** La factura ahora se abre DENTRO de la ficha, en la misma pantalla de Clientes */
export default async function FacturaRedirectPage({
  params,
}: {
  params: Promise<{ id: string; invoiceId: string }>;
}) {
  const { id, invoiceId } = await params;
  redirect(`/admin/clientes?ficha=${encodeURIComponent(id)}&ver=factura-${encodeURIComponent(invoiceId)}`);
}
