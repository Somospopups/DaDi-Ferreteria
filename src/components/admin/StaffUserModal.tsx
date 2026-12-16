"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X, Loader2, UserPlus, AlertCircle, CheckCircle2, ShieldCheck, Pencil } from "lucide-react";
import { createStaffUserAction, updateStaffUserAction } from "@/lib/actions/users";
import { IosModal } from "@/components/ui/IosDialog";
import {
  FUNCS,
  PRESETS,
  KIND_LABEL,
  KIND_DESC,
  type StaffKind,
  type FuncKey,
} from "@/lib/panel-shared";

export type StaffEditTarget = {
  id: number;
  name: string;
  email: string;
  kind: StaffKind;
  perms: FuncKey[];
  owner: boolean;
};

const KINDS: StaffKind[] = ["administrativo", "caja", "vendedor"];

const KIND_ICON: Record<StaffKind, string> = {
  administrativo: "bg-navy text-yellow",
  caja: "bg-yellow text-ink",
  vendedor: "bg-brand-light text-brand-dark",
};

/**
 * v28 — Alta y edición de usuarios del equipo (solo el dueño).
 * Tipo (administrativo / caja / vendedor) con funciones predeterminadas
 * + checkboxes para tildar/destildar funciones por persona.
 * Diálogo propio estilo iOS (v26).
 */
export default function StaffUserModal({
  target,
  trigger,
}: {
  /** Si viene, el modal abre en modo edición sobre este usuario. */
  target?: StaffEditTarget;
  /** Botón que abre el modal (si no viene, se muestra el botón «Nuevo usuario»). */
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const editing = !!target;
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);

  const [name, setName] = useState(target?.name ?? "");
  const [email, setEmail] = useState(target?.email ?? "");
  const [password, setPassword] = useState("");
  const [kind, setKind] = useState<StaffKind>(target?.kind ?? "vendedor");
  const [perms, setPerms] = useState<FuncKey[]>(target?.perms ?? PRESETS.vendedor);
  const ownerLocked = !!target?.owner;

  // al abrir de nuevo, resetear el formulario
  useEffect(() => {
    if (!open) return;
    setError("");
    setOk(false);
    setName(target?.name ?? "");
    setEmail(target?.email ?? "");
    setPassword("");
    setKind(target?.kind ?? "vendedor");
    setPerms(target?.perms ?? PRESETS.vendedor);
  }, [open, target]);

  function pickKind(k: StaffKind) {
    setKind(k);
    // al cambiar el tipo, se cargan sus funciones predeterminadas (después se pueden personalizar)
    setPerms(PRESETS[k]);
  }

  function togglePerm(k: FuncKey) {
    setPerms((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const fd = new FormData(e.currentTarget);
    // los checkboxes no marcados no viajan: mandamos el array completo a mano
    fd.delete("perms");
    for (const k of perms) fd.append("perms", k);
    fd.set("perms_present", "1");
    fd.set("kind", kind);

    startTransition(async () => {
      const res = editing ? await updateStaffUserAction(fd) : await createStaffUserAction(fd);
      if (!res.ok) {
        setError(res.error ?? "No se pudo guardar.");
        return;
      }
      setOk(true);
      router.refresh();
      window.setTimeout(() => {
        setOpen(false);
        setOk(false);
      }, 900);
    });
  }

  const permsChanged =
    !ownerLocked &&
    JSON.stringify([...perms].sort()) !== JSON.stringify([...PRESETS[kind]].sort());

  return (
    <>
      {trigger ? (
        <span onClick={() => setOpen(true)} className="contents">{trigger}</span>
      ) : (
        <button onClick={() => setOpen(true)} className="btn-primary" data-testid="btn-nuevo-usuario">
          <UserPlus className="h-4 w-4" /> Nuevo usuario
        </button>
      )}

      <IosModal
        open={open}
        onClose={() => { if (!pending) setOpen(false); }}
        className="max-w-xl"
        testId="ios-modal-usuario"
      >
        <div className="bg-white">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <h3 className="flex items-center gap-2 text-lg font-bold text-gray-900" data-testid="staff-modal-title">
              {editing ? <Pencil className="h-4 w-4 text-amber" /> : <UserPlus className="h-4 w-4 text-amber" />}
              {editing ? `Editar ${target?.owner ? "dueño" : "usuario"}` : "Nuevo usuario del panel"}
            </h3>
            <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100" aria-label="Cerrar">
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={submit} className="space-y-4 p-5">
            {editing && <input type="hidden" name="id" value={target!.id} />}

            {error && (
              <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-700" data-testid="staff-error">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
              </p>
            )}
            {ok && (
              <p className="flex items-start gap-2 rounded-lg bg-brand-light p-3 text-sm font-semibold text-brand-dark">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {editing ? "Cambios guardados." : "Usuario creado."}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Nombre y apellido *</label>
                <input
                  name="name" required value={name} onChange={(e) => setName(e.target.value)}
                  className="input py-2.5" placeholder="Ej: María López"
                />
              </div>
              <div>
                <label className="label">Correo electrónico *</label>
                <input
                  name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                  className="input py-2.5" placeholder="usuario@dadiferreteria.com.ar"
                  readOnly={editing} disabled={editing}
                  title={editing ? "El correo no se cambia" : undefined}
                />
              </div>
            </div>

            <div>
              <label className="label">{editing ? "Nueva contraseña (opcional)" : "Contraseña inicial *"}</label>
              <input
                name="password" type="password" required={!editing} minLength={6} autoComplete="new-password"
                value={password} onChange={(e) => setPassword(e.target.value)}
                className="input py-2.5" placeholder={editing ? "Dejala vacía para no cambiarla" : "Mínimo 6 caracteres"}
              />
            </div>

            {/* Tipo de usuario */}
            <div>
              <label className="label">Tipo de usuario</label>
              {ownerLocked ? (
                <p className="flex items-start gap-2 rounded-xl bg-navy p-3 text-sm text-white">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-yellow" />
                  <span>
                    <b className="text-yellow">Dueño.</b> Tiene acceso a absolutamente todo el sistema (incluidos Usuarios y
                    Super Admin). No se le puede quitar nada.
                  </span>
                </p>
              ) : (
                <>
                  <div className="grid gap-2 sm:grid-cols-3" data-testid="staff-kind-picker">
                    {KINDS.map((k) => (
                      <button
                        type="button"
                        key={k}
                        data-testid={`kind-${k}`}
                        onClick={() => pickKind(k)}
                        aria-pressed={kind === k}
                        className={`rounded-xl border-[1.5px] px-3 py-2.5 text-left transition ${
                          kind === k
                            ? "border-amber bg-yellow/15 shadow-sm"
                            : "border-gray-200 bg-white hover:border-amber/50"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-black ${KIND_ICON[k]}`}>
                            {KIND_LABEL[k].slice(0, 1)}
                          </span>
                          <b className="text-sm font-extrabold text-gray-900">{KIND_LABEL[k]}</b>
                        </span>
                        <span className="mt-1 block text-[11px] leading-snug text-gray-500">{KIND_DESC[k]}</span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-gray-400">
                    Al elegir un tipo se tildan sus <b>funciones predeterminadas</b>; abajo podés personalizarlas.
                  </p>
                </>
              )}
            </div>

            {/* Funciones */}
            <div>
              <div className="flex items-center justify-between">
                <label className="label">Funciones de este usuario</label>
                {!ownerLocked && (
                  <button
                    type="button"
                    onClick={() => setPerms(PRESETS[kind])}
                    className={`text-[11px] font-bold hover:underline ${permsChanged ? "text-amber" : "text-gray-300 pointer-events-none"}`}
                  >
                    Volver a las predeterminadas ({KIND_LABEL[kind]})
                  </button>
                )}
              </div>
              <div
                className={`divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 ${ownerLocked ? "bg-gray-50" : "bg-white"}`}
                data-testid="staff-perms"
              >
                {FUNCS.map((f) => {
                  const on = ownerLocked || perms.includes(f.key);
                  return (
                    <label
                      key={f.key}
                      data-testid={`perm-${f.key}`}
                      className={`flex items-center gap-3 px-3.5 py-2.5 ${ownerLocked ? "cursor-not-allowed opacity-70" : "cursor-pointer hover:bg-bone/50"}`}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={ownerLocked}
                        onChange={() => togglePerm(f.key)}
                        className="h-[18px] w-[18px] accent-[#A16207]"
                      />
                      <span className="min-w-0 flex-1">
                        <b className="block text-sm font-bold text-gray-800">{f.label}</b>
                        <span className="block text-[11px] leading-snug text-gray-500">{f.desc}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {ownerLocked && (
                <p className="mt-1.5 text-[11px] text-gray-400">El dueño tiene todas las funciones siempre.</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setOpen(false)} className="btn-outline" disabled={pending}>
                Cancelar
              </button>
              <button type="submit" disabled={pending} className="btn-primary" data-testid="staff-submit">
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : editing ? <Pencil className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {editing ? "Guardar cambios" : "Crear usuario"}
              </button>
            </div>
          </form>
        </div>
      </IosModal>
    </>
  );
}
