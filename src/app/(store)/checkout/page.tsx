import { requireUser } from "@/lib/auth";
import CheckoutForm from "@/components/store/CheckoutForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const session = await requireUser("/checkout");
  return <CheckoutForm userName={session.name} userEmail={session.email} />;
}
