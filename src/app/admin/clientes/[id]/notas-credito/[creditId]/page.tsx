import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** La nota de crédito ahora se abre DENTRO de la ficha, en la misma pantalla de Clientes */
export default async function NotaCreditoRedirectPage({
  params,
}: {
  params: Promise<{ id: string; creditId: string }>;
}) {
  const { id, creditId } = await params;
  redirect(`/admin/clientes?ficha=${encodeURIComponent(id)}&ver=nc-${encodeURIComponent(creditId)}`);
}
