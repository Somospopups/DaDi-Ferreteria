"use client";

import { useState, useTransition } from "react";
import { Sparkles, Loader2, Check, ExternalLink, KeyRound } from "lucide-react";
import { saveArcaConfigAction } from "@/lib/actions/settings";

export default function ArcaConfigCard({
  hasKey,
  representada,
  env,
}: {
  hasKey: boolean;
  representada: string;
  env: string;
}) {
  const [apiKey, setApiKey] = useState("");
  const [rep, setRep] = useState(representada);
  const [ambiente, setAmbiente] = useState(env === "homologacion" ? "homologacion" : "produccion");
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  function save(clearKey = false) {
    setMsg(null);
    startTransition(async () => {
      const res = await saveArcaConfigAction({ apiKey: clearKey ? "" : apiKey, representada: rep, env: ambiente, clearKey });
      if (!res.ok) {
        setMsg({ tone: "err", text: res.error ?? "No se pudo guardar." });
        return;
      }
      setMsg({ tone: "ok", text: clearKey ? "Clave eliminada ✓" : "Conexión ARCA guardada ✓" });
      setApiKey("");
    });
  }

  return (
    <section className="mx-auto mt-8 max-w-3xl">
      <h3 className="mb-2 flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-widest text-gray-500">
        <Sparkles className="h-4 w-4 text-amber" /> Respaldo: API key de arca.api.com.ar (opcional)
      </h3>
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
        <p className="text-sm leading-relaxed text-gray-600">
          En la ficha de un cliente alcanza con escribir el <b>CUIT / CUIL</b> y tocar <b>«Buscar en ARCA»</b>: se
          completan solos la razón social / nombre, el domicilio fiscal y la condición frente al IVA.
        </p>
        <p className="mt-1.5 rounded-lg bg-brand-light px-3 py-2 text-xs font-semibold leading-relaxed text-brand-dark">
          Si ya cargaste el certificado arriba, el padrón ya funciona por los web services de ARCA (ws_sr_constancia_inscripcion):
          esta clave es solo un respaldo por si preferís no asociar ese servicio.
        </p>

        <div className="mt-3 rounded-lg bg-bone p-3 text-xs leading-relaxed text-gray-600">
          <p className="flex items-center gap-1.5 font-bold text-gray-800">
            <KeyRound className="h-3.5 w-3.5 text-amber" /> Cómo conseguir la clave (gratis, sin tarjeta):
          </p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-5">
            <li>
              Entrá a{" "}
              <a href="https://arca.api.com.ar/crear-cuenta" target="_blank" rel="noreferrer" className="font-semibold text-amber underline">
                arca.api.com.ar/crear-cuenta <ExternalLink className="inline h-3 w-3" />
              </a>{" "}
              y creá la cuenta con tu correo (plan gratuito: 50 consultas de padrón por mes).
            </li>
            <li>En el panel del servicio, agregá el CUIT de DA-DI y copiá tu <b>API key</b>.</li>
            <li>Pegala acá abajo y guardá. Listo: el botón «Buscar en ARCA» queda funcionando en todas las fichas.</li>
          </ol>
          <p className="mt-1.5 text-gray-500">
            Si no cargás clave, el sistema intenta igual con el padrón público de ARCA (puede no estar disponible).
            La validación del dígito del CUIT funciona siempre, sin internet.
          </p>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="arca-key">API key de arca.api.com.ar</label>
            <input
              id="arca-key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="input py-2.5 font-mono text-sm"
              placeholder={hasKey ? "•••••••• (clave guardada — escribí una nueva para cambiarla)" : "Pegá acá tu API key"}
              autoComplete="off"
            />
          </div>
          <div>
            <label className="label" htmlFor="arca-rep">CUIT que consulta (representada)</label>
            <input
              id="arca-rep"
              value={rep}
              onChange={(e) => setRep(e.target.value)}
              className="input py-2.5"
              placeholder="30-71234567-8"
            />
          </div>
          <div>
            <label className="label" htmlFor="arca-env">Ambiente</label>
            <select id="arca-env" value={ambiente} onChange={(e) => setAmbiente(e.target.value)} className="input py-2.5">
              <option value="produccion">Producción (datos reales)</option>
              <option value="homologacion">Homologación (pruebas)</option>
            </select>
          </div>
        </div>

        {msg && (
          <p className={`mt-3 rounded-lg px-3 py-2 text-sm font-semibold ${msg.tone === "ok" ? "bg-brand-light text-brand-dark" : "bg-rose-50 text-rose-700"}`}>
            {msg.text}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button onClick={() => save(false)} disabled={pending} className="btn-primary gap-1.5 px-4 py-2 text-sm">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar conexión
          </button>
          {hasKey && (
            <button onClick={() => save(true)} disabled={pending} className="text-xs font-bold text-rose-500 hover:text-rose-700">
              Quitar clave guardada
            </button>
          )}
          <span className="text-xs text-gray-400">
            {hasKey ? "Hay una clave guardada (no se muestra por seguridad). Dejá el campo vacío para conservarla." : "Todavía no hay clave guardada."}
          </span>
        </div>
      </div>
    </section>
  );
}
