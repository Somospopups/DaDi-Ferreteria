"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2, LogIn, UserPlus, AlertCircle } from "lucide-react";
import { loginAction, registerAction, type AuthState } from "@/lib/actions/auth";

export function LoginForm({ next, audience = "tienda" }: { next?: string; audience?: "tienda" | "panel" }) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(loginAction, undefined);
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <input type="hidden" name="audience" value={audience} />
      {state?.error && (
        <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm font-medium text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
        </p>
      )}
      <div>
        <label className="label" htmlFor="email">Correo electrónico</label>
        <input id="email" name="email" type="email" required defaultValue={state?.email ?? ""} className="input py-2.5" placeholder="tu@correo.com" autoComplete="email" />
      </div>
      <div>
        <label className="label" htmlFor="password">Contraseña</label>
        <input id="password" name="password" type="password" required className="input py-2.5" placeholder="••••••••" autoComplete="current-password" />
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-600">
        <input type="checkbox" name="remember" className="h-4 w-4 rounded border-gray-300 accent-[#15814b]" /> Recuérdame
      </label>
      <button type="submit" disabled={pending} className="btn-primary w-full py-2.5">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />} Iniciar sesión
      </button>
    </form>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(registerAction, undefined);
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      {state?.error && (
        <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm font-medium text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
        </p>
      )}
      <div>
        <label className="label" htmlFor="rname">Nombre y apellido</label>
        <input id="rname" name="name" required className="input py-2.5" placeholder="Ej: Lucía Fernández" autoComplete="name" />
      </div>
      <div>
        <label className="label" htmlFor="remail">Correo electrónico</label>
        <input id="remail" name="email" type="email" required className="input py-2.5" placeholder="tu@correo.com" autoComplete="email" />
      </div>
      <div>
        <label className="label" htmlFor="rphone">Teléfono (opcional)</label>
        <input id="rphone" name="phone" className="input py-2.5" placeholder="351 400 0000" autoComplete="tel" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="rpass">Contraseña</label>
          <input id="rpass" name="password" type="password" required minLength={6} className="input py-2.5" placeholder="Mínimo 6 caracteres" autoComplete="new-password" />
        </div>
        <div>
          <label className="label" htmlFor="rpass2">Repetir contraseña</label>
          <input id="rpass2" name="password2" type="password" required minLength={6} className="input py-2.5" placeholder="Repetí la contraseña" autoComplete="new-password" />
        </div>
      </div>
      <button type="submit" disabled={pending} className="btn-primary w-full py-2.5">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} Crear cuenta gratuita
      </button>
      <p className="text-center text-[11px] text-gray-400">
        Tu cuenta es gratuita y sirve para todo el ecosistema. Al registrarte aceptás los <Link href="#" className="underline">términos y condiciones</Link>.
      </p>
    </form>
  );
}
