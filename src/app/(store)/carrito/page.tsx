import { getSession } from "@/lib/auth";
import { isFeatureOn } from "@/lib/settings";
import CartView from "@/components/store/CartView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Carrito" };

export default async function CarritoPage() {
  const session = await getSession();
  const comprasOnline = await isFeatureOn("compras_online");
  return <CartView loggedIn={Boolean(session)} comprasOnline={comprasOnline} />;
}
