import { requirePanel } from "@/lib/auth";
import AdminShell from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requirePanel();
  return <AdminShell session={session}>{children}</AdminShell>;
}
