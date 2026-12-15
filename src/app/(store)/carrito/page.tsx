import { getSession } from "@/lib/auth";
import CartView from "@/components/store/CartView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Carrito" };

export default async function CarritoPage() {
  const session = await getSession();
  return <CartView loggedIn={Boolean(session)} />;
}
