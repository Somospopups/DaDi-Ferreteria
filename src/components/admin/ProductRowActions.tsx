"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Trash2, Loader2 } from "lucide-react";
import { toggleProductActiveAction, deleteProductAction } from "@/lib/actions/admin";

export default function ProductRowActions({ id, active }: { id: number; active: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      await toggleProductActiveAction(id, !active);
      router.refresh();
    });
  }

  function remove() {
    if (!window.confirm("¿Desactivar este producto? Dejará de mostrarse en la tienda (podés reactivarlo luego).")) return;
    startTransition(async () => {
      await deleteProductAction(id);
      router.refresh();
    });
  }

  return (
    <>
      <button
        onClick={toggle}
        disabled={pending}
        className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-navy"
        title={active ? "Desactivar" : "Activar"}
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
      <button onClick={remove} disabled={pending} className="rounded-lg p-2 text-gray-500 hover:bg-rose-50 hover:text-rose-600" title="Dar de baja">
        <Trash2 className="h-4 w-4" />
      </button>
    </>
  );
}
