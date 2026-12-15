import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** La ficha ahora es una ventana flotante dentro de /admin/clientes */
export default async function AdminClienteFichaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/admin/clientes?ficha=${encodeURIComponent(id)}`);
}
