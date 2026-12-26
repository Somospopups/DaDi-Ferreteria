"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, Check } from "lucide-react";
import { addToQuoteAction } from "@/lib/actions/orders";

export default function AddToQuoteButton({ productId }: { productId: number }) {
  const router = useRouter();
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  function handle() {
    startTransition(async () => {
      const res = await addToQuoteAction(productId, 1);
      if (!res.ok && res.error === "necesita_login") {
        router.push(`/cuenta/ingresar?next=/productos`);
        return;
      }
      if (!res.ok && res.error === "Creá tu cuenta para usar presupuestos.") {
        router.push("/cuenta");
        return;
      }
      if (res.ok) {
        setDone(true);
        router.refresh();
        window.setTimeout(() => setDone(false), 1800);
      }
    });
  }

  return (
    <button onClick={handle} disabled={pending} className="btn-outline px-5 py-3 text-base">
      {done ? (
        <>
          <Check className="h-4 w-4 text-brand" /> Sumado al presupuesto
        </>
      ) : (
        <>
          <ClipboardList className="h-4 w-4" /> Agregar a presupuesto
        </>
      )}
    </button>
  );
}
