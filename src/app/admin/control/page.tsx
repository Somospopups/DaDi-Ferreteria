import { redirect } from "next/navigation";
import { requirePanel } from "@/lib/auth";
import { getAllFeatures, FEATURES } from "@/lib/settings";
import ControlPanel from "@/components/admin/ControlPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Super Admin · Control de funciones" };

export default async function ControlPage() {
  const session = await requirePanel();
  if (session.role !== "admin") redirect("/admin");
  const features = getAllFeatures();
  return <ControlPanel features={features} groups={FEATURES} />;
}
