"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toggleStoreActiveAction } from "@/lib/actions/admin";

export default function StoreToggle({ id, active }: { id: number; active: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={() => startTransition(async () => { await toggleStoreActiveAction(id, !active); router.refresh(); })}
      className="btn-ghost px-3 py-1.5 text-xs"
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : active ? "Pausar" : "Activar"}
    </button>
  );
}
