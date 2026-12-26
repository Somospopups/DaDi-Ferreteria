import { isFeatureOn } from "@/lib/settings";
import CartView from "@/components/store/CartView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Carrito" };

export default async function CarritoPage() {
  const comprasOnline = await isFeatureOn("compras_online");
  return <CartView comprasOnline={comprasOnline} />;
}
