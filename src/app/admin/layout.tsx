import { requirePanelUser } from "@/lib/auth";
import AdminShell from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // v28: el usuario del panel llega con dueño y funciones frescos desde la base
  const user = await requirePanelUser();
  return <AdminShell user={user}>{children}</AdminShell>;
}
