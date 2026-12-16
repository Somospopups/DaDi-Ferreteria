import { redirect } from "next/navigation";
import { requirePanel } from "@/lib/auth";
import { getAllFeatures, getArcaConfig, FEATURES } from "@/lib/settings";
import { feConfigCheck } from "@/lib/arca-fe";
import ControlPanel from "@/components/admin/ControlPanel";
import ArcaConfigCard from "@/components/admin/ArcaConfigCard";
import FeConfigCard from "@/components/admin/FeConfigCard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Super Admin · Control de funciones" };

export default async function ControlPage() {
  const session = await requirePanel();
  if (session.role !== "admin") redirect("/admin");
  const features = await getAllFeatures();
  const arca = await getArcaConfig();
  const fe = await feConfigCheck();
  return (
    <>
      <ControlPanel features={features} groups={FEATURES} />
      <FeConfigCard
        cuit={arca.cuit}
        ptoVta={arca.ptoVta}
        emisorCond={arca.emisorCond}
        env={arca.env}
        hasCert={!!arca.cert}
        hasKey={!!arca.key}
        ready={fe.ready}
        missing={fe.missing}
      />
      <ArcaConfigCard hasKey={!!arca.apiKey} representada={arca.representada} env={arca.env} />
    </>
  );
}
