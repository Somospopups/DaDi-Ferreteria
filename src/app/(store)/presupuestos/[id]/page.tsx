import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getQuoteWithItems } from "@/lib/queries";
import QuoteDetailView from "@/components/store/QuoteDetailView";

export const dynamic = "force-dynamic";

export default async function QuoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireUser(`/presupuestos/${id}`);
  const data = await getQuoteWithItems(Number(id));
  if (!data || data.quote.user_id !== session.uid) notFound();

  return (
    <div className="container-x py-8">
      <Link href="/presupuestos" className="mb-4 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-brand">
        <ArrowLeft className="h-4 w-4" /> Volver a presupuestos
      </Link>
      <QuoteDetailView quote={data.quote} items={data.items} />
    </div>
  );
}
