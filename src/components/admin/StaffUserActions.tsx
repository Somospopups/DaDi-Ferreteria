"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, Loader2, AlertCircle } from "lucide-react";
import { deleteStaffUserAction } from "@/lib/actions/users";
import { ConfirmDialog } from "@/components/ui/IosDialog";
import StaffUserModal, { type StaffEditTarget } from "./StaffUserModal";

/**
 * v28 — Acciones de cada usuario del equipo (solo visibles para el dueño):
 * lápiz = editar (tipo + funciones + clave) y tacho = eliminar con
 * confirmación estilo iOS (v26). El dueño y uno mismo no se pueden eliminar.
 */
export default function StaffUserActions({ user }: { user: StaffEditTarget }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [err, setErr] = useState("");

  function remove() {
    setErr("");
    startTransition(async () => {
      const res = await deleteStaffUserAction(user.id);
      setConfirmOpen(false);
      if (!res.ok) {
        setErr(res.error ?? "No se pudo eliminar.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex items-center justify-end gap-1">
        <StaffUserModal
          target={user}
          trigger={
            <button
              type="button"
              data-testid={`staff-edit-${user.id}`}
              title="Editar usuario y funciones"
              className="cursor-pointer rounded-lg p-2 text-gray-500 transition hover:bg-brand-light hover:text-brand"
            >
              <Pencil className="h-4 w-4" />
            </button>
          }
        />
        {!user.owner && (
          <button
            type="button"
            data-testid={`staff-del-${user.id}`}
            disabled={pending}
            onClick={() => { setErr(""); setConfirmOpen(true); }}
            title="Eliminar usuario"
            className="cursor-pointer rounded-lg p-2 text-gray-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </button>
        )}
      </div>
      {err && (
        <p className="mt-1 flex items-start justify-end gap-1 text-right text-[11px] font-semibold text-rose-600">
          <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" /> {err}
        </p>
      )}
      <ConfirmDialog
        open={confirmOpen}
        title={`¿Eliminar a ${user.name}?`}
        message={"Se borra su cuenta y ya no va a poder entrar al panel.\nEsta acción no se puede deshacer."}
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        tone="danger"
        busy={pending}
        onConfirm={remove}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
