"use client";

import { useState, useTransition } from "react";
import {
  Power,
  Truck,
  Store,
  CreditCard,
  Landmark,
  Banknote,
  ClipboardList,
  UserPlus,
  Rocket,
  Star,
  Loader2,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { setFeatureAction } from "@/lib/actions/settings";
import type { FeatureKey } from "@/lib/settings";

type FeatureDef = { key: FeatureKey; label: string; desc: string; group: string; danger?: boolean };

const ICONS: Record<FeatureKey, React.ComponentType<{ className?: string }>> = {
  compras_online: Power,
  envio_domicilio: Truck,
  retiro_local: Store,
  pago_mercado_pago: CreditCard,
  pago_transferencia: Landmark,
  pago_tarjeta: CreditCard,
  pago_efectivo: Banknote,
  presupuestos: ClipboardList,
  registro_clientes: UserPlus,
  vender_en_dadi: Rocket,
  ofertas_destacados: Star,
};

const ORDER = ["General", "Entrega", "Medios de pago", "Funciones de la tienda"];

export default function ControlPanel({
  features,
  groups,
}: {
  features: Record<FeatureKey, boolean>;
  groups: FeatureDef[];
}) {
  const [state, setState] = useState(features);
  const [saving, setSaving] = useState<FeatureKey | null>(null);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();

  function toggle(key: FeatureKey) {
    const next = !state[key];
    setState((s) => ({ ...s, [key]: next }));
    setSaving(key);
    setError("");
    startTransition(async () => {
      const res = await setFeatureAction(key, next);
      setSaving(null);
      if (!res.ok) {
        setState((s) => ({ ...s, [key]: !next })); // revertir
        setError(res.error ?? "No se pudo guardar el cambio.");
      }
    });
  }

  const apagadas = (Object.keys(state) as FeatureKey[]).filter((k) => !state[k]).length;
  const comprasOff = !state.compras_online;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-gray-900">
            <ShieldCheck className="h-6 w-6 text-brand" /> Super Admin
          </h2>
          <p className="mt-1 max-w-xl text-sm text-gray-500">
            Prendé y apagá funciones de la tienda con un interruptor. Los cambios se aplican al instante en toda la
            web, sin tocar código.
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1.5 text-xs font-bold ${
            apagadas === 0 ? "bg-brand-light text-brand-dark" : "bg-yellow/30 text-ink"
          }`}
        >
          {apagadas === 0 ? "Todo encendido" : `${apagadas} función${apagadas > 1 ? "es" : ""} apagada${apagadas > 1 ? "s" : ""}`}
        </span>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          <AlertTriangle className="h-4 w-4" /> {error}
        </div>
      )}

      {comprasOff && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-yellow bg-yellow/20 px-4 py-3 text-sm text-ink">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <b>La tienda está en modo catálogo.</b> Los clientes pueden mirar productos pero verán un aviso de que las
            compras online están pausadas, en vez del botón de comprar.
          </div>
        </div>
      )}

      {ORDER.map((groupName) => {
        const items = groups.filter((g) => g.group === groupName);
        if (!items.length) return null;
        return (
          <section key={groupName} className="mb-6">
            <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-widest text-gray-500">{groupName}</h3>
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
              {items.map((f, i) => {
                const Icon = ICONS[f.key];
                const on = state[f.key];
                const isSaving = saving === f.key;
                return (
                  <div
                    key={f.key}
                    className={`flex items-center gap-4 px-4 py-3.5 sm:px-5 ${i > 0 ? "border-t border-gray-100" : ""}`}
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                        on ? "bg-brand-light text-brand-dark" : "bg-gray-100 text-gray-400"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-bold ${on ? "text-gray-900" : "text-gray-500"}`}>
                        {f.label}
                        {f.danger && (
                          <span className="ml-2 rounded bg-yellow px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-ink">
                            general
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-gray-500">{f.desc}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={`${on ? "Apagar" : "Prender"} ${f.label}`}
                      disabled={isSaving}
                      onClick={() => toggle(f.key)}
                      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                        on ? "bg-brand" : "bg-gray-300"
                      } ${isSaving ? "opacity-70" : ""}`}
                    >
                      <span
                        className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all ${
                          on ? "left-[22px]" : "left-0.5"
                        }`}
                      >
                        {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <p className="px-1 text-xs leading-relaxed text-gray-400">
        Los interruptores se guardan en la base de datos del sitio y valen para todos los visitantes. Se pueden cambiar
        en cualquier momento; los cambios quedan registrados con fecha y hora.
      </p>
    </div>
  );
}
