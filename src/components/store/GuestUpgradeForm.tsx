"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, ShieldCheck } from "lucide-react";
import { completeGuestRegistrationAction } from "@/lib/actions/auth";

/** Convierte el perfil invitado creado en el checkout en una cuenta completa (solo pide contraseña). */
export default function GuestUpgradeForm({ name, email }: { name: string; email: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }
    if (password !== password2) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    startTransition(async () => {
      const res = await completeGuestRegistrationAction(password, password2);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <section className="rounded-xl border border-brand/30 bg-brand-light p-5" aria-labelledby="guest-upgrade-title">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-dark" />
        <div className="min-w-0 flex-1">
          <h2 id="guest-upgrade-title" className="text-base font-extrabold text-brand-dark">
            Guardá tu cuenta para la próxima compra
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Ya guardamos tus datos (<b className="font-semibold text-gray-800">{name}</b>, {email}). Solo agregá una contraseña: tus pedidos quedan asociados y no los tenés que volver a cargar.
          </p>
          <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2" aria-busy={pending}>
            <div>
              <label className="label" htmlFor="upgrade-password">Contraseña (mín. 6 caracteres)</label>
              <input
                id="upgrade-password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                minLength={6}
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="upgrade-password2">Repetir contraseña</label>
              <input
                id="upgrade-password2"
                type="password"
                className="input"
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                minLength={6}
                required
              />
            </div>
            {error && (
              <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700 sm:col-span-2" role="alert">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
              </p>
            )}
            <div className="sm:col-span-2">
              <button type="submit" disabled={pending} className="btn-primary px-6 py-2.5">
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Crear mi cuenta"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
