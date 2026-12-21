"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Trash2, Loader2 } from "lucide-react";
import { toggleProductActiveAction, deleteProductAction } from "@/lib/actions/admin";
import { ConfirmDialog } from "@/components/ui/IosDialog";

export default function ProductRowActions({
  id,
  active,
  name,
}: {
  id: number;
  active: boolean;
  name?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  function toggle() {
    startTransition(async () => {
      await toggleProductActiveAction(id, !active);
      router.refresh();
    });
  }

  function remove() {
    startTransition(async () => {
      await deleteProductAction(id);
      setConfirmOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <button
        onClick={toggle}
        disabled={pending}
        className="cursor-pointer rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-navy disabled:cursor-not-allowed"
        title={active ? "Desactivar" : "Activar"}
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
      <button
        onClick={() => setConfirmOpen(true)}
        disabled={pending}
        className="cursor-pointer rounded-lg p-2 text-gray-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed"
        title="Dar de baja"
      >
        <Trash2 className="h-4 w-4" />
      </button>
      <ConfirmDialog
        open={confirmOpen}
        title={name ? `¿Desactivar "${name}"?` : "¿Desactivar este producto?"}
        message={"Dejará de mostrarse en la tienda.\nPodés reactivarlo cuando quieras."}
        confirmLabel="Desactivar"
        cancelLabel="Cancelar"
        tone="danger"
        busy={pending}
        onConfirm={remove}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
