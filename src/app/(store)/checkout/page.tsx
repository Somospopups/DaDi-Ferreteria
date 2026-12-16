import { requireUser } from "@/lib/auth";
import { getAllFeatures } from "@/lib/settings";
import CheckoutForm from "@/components/store/CheckoutForm";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const session = await requireUser("/checkout");
  const f = await getAllFeatures();
  if (!f.compras_online) {
    return (
      <div className="container-x flex flex-col items-center py-20 text-center">
        <h1 className="text-2xl font-extrabold text-gray-900">Las compras online están pausadas</h1>
        <p className="mt-2 max-w-md text-sm text-gray-500">
          Estamos tomando pedidos por WhatsApp. Escribinos al 3583 404-907 y lo armamos al toque.
        </p>
        <Link href="/productos" className="btn-primary mt-5 px-6 py-3">Ver catálogo</Link>
      </div>
    );
  }
  return (
    <CheckoutForm
      userName={session.name}
      userEmail={session.email}
      payments={[
        ...(f.pago_mercado_pago ? ["Mercado Pago"] : []),
        ...(f.pago_transferencia ? ["Transferencia bancaria"] : []),
        ...(f.pago_tarjeta ? ["Tarjeta de crédito"] : []),
        ...(f.pago_efectivo ? ["Efectivo"] : []),
      ]}
      allowEnvio={f.envio_domicilio}
      allowRetiro={f.retiro_local}
    />
  );
}
