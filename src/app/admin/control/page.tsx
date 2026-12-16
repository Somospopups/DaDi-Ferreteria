import { redirect } from "next/navigation";
import { requirePanelUser } from "@/lib/auth";
import { homeFor } from "@/lib/panel";
import { getAllFeatures, getArcaConfig, FEATURES } from "@/lib/settings";
import { feConfigCheck } from "@/lib/arca-fe";
import ControlPanel from "@/components/admin/ControlPanel";
import ArcaConfigCard from "@/components/admin/ArcaConfigCard";
import FeConfigCard from "@/components/admin/FeConfigCard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Super Admin · Control de funciones" };

export default async function ControlPage() {
  const session = await requirePanelUser();
  // v28: el Super Admin (interruptores + ARCA) es exclusivo del DUEÑO
  if (!session.owner) redirect(homeFor(session));
  // v34: las tres lecturas salen juntas
  const [features, arca, fe] = await Promise.all([getAllFeatures(), getArcaConfig(), feConfigCheck()]);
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
