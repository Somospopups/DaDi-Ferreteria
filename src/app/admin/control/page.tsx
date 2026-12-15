import { redirect } from "next/navigation";
import { requirePanel } from "@/lib/auth";
import { getAllFeatures, getArcaConfig, FEATURES } from "@/lib/settings";
import ControlPanel from "@/components/admin/ControlPanel";
import ArcaConfigCard from "@/components/admin/ArcaConfigCard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Super Admin · Control de funciones" };

export default async function ControlPage() {
  const session = await requirePanel();
  if (session.role !== "admin") redirect("/admin");
  const features = getAllFeatures();
  const arca = getArcaConfig();
  return (
    <>
      <ControlPanel features={features} groups={FEATURES} />
      <ArcaConfigCard hasKey={!!arca.apiKey} representada={arca.representada} env={arca.env} />
    </>
  );
}
