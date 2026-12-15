"use client";

import { useState, useTransition } from "react";
import { ReceiptText, Loader2, Check, ExternalLink, ShieldCheck, KeyRound, FileKey2, AlertTriangle, X } from "lucide-react";
import { saveFeConfigAction } from "@/lib/actions/settings";

export default function FeConfigCard({
  cuit,
  ptoVta,
  emisorCond,
  env,
  hasCert,
  hasKey,
  ready,
  missing,
}: {
  cuit: string;
  ptoVta: string;
  emisorCond: string;
  env: string;
  hasCert: boolean;
  hasKey: boolean;
  ready: boolean;
  missing: string[];
}) {
  const [form, setForm] = useState({
    cuit: cuit || "",
    ptoVta: ptoVta || "",
    emisorCond: emisorCond === "6" ? "6" : "1",
    env: env === "homologacion" ? "homologacion" : "produccion",
  });
  const [cert, setCert] = useState("");
  const [key, setKey] = useState("");
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  function set<K extends "cuit" | "ptoVta" | "emisorCond" | "env">(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function readFile(e: React.ChangeEvent<HTMLInputElement>, setter: (v: string) => void) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setter(text);
  }

  function save(clear = false) {
    setMsg(null);
    if (!clear && (!hasCert || !hasKey) && (!cert.trim() || !key.trim())) {
      setMsg({ tone: "err", text: "Cargá el certificado y la clave privada (o pegá su contenido)." });
      return;
    }
    startTransition(async () => {
      const res = await saveFeConfigAction({
        cuit: form.cuit,
        ptoVta: form.ptoVta,
        emisorCond: form.emisorCond,
        env: form.env,
        cert,
        key,
        clearCert: clear,
      });
      if (!res.ok) {
        setMsg({ tone: "err", text: res.error ?? "No se pudo guardar." });
        return;
      }
      setMsg({ tone: "ok", text: clear ? "Certificado y clave eliminados ✓" : "Facturación ARCA guardada ✓" });
      if (!clear) {
        setCert("");
        setKey("");
      }
      window.setTimeout(() => window.location.reload(), 800);
    });
  }

  return (
    <section className="mx-auto mt-8 max-w-3xl">
      <h3 className="mb-2 flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-widest text-gray-500">
        <ReceiptText className="h-4 w-4 text-amber" /> Facturación electrónica ARCA (WSFEv1 · CAE + QR)
      </h3>
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              ready ? "bg-brand-light text-brand-dark" : "bg-yellow/30 text-ink"
            }`}
          >
            {ready ? <ShieldCheck className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
            {ready ? "Lista para facturar en ARCA" : `Falta: ${missing.join(", ")}`}
          </span>
          <span className="text-xs text-gray-400">
            SDK open source @ramiidv/arca-facturacion (MIT) · {env === "homologacion" ? "Homologación (pruebas)" : "Producción"}
          </span>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-gray-600">
          Con esto configurado, la sección <b>Clientes → Facturas</b> puede emitir la <b>factura electrónica real</b> de
          ARCA: Factura A, B o C con <b>CAE</b>, vencimiento y <b>QR oficial</b> para imprimir. El mismo certificado
          habilita el <b>padrón real</b> (botón «Buscar en ARCA» en la ficha del cliente).
        </p>

        <details className="mt-3 rounded-lg bg-bone p-3 text-xs leading-relaxed text-gray-600" open={!ready}>
          <summary className="cursor-pointer font-bold text-gray-800">
            <KeyRound className="mr-1 inline h-3.5 w-3.5 text-amber" /> Cómo obtener el certificado (una sola vez)
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>
              Con la clave fiscal de DA-DI, en{" "}
              <a href="https://www.afip.gob.ar/ws/documentacion/certificados.asp" target="_blank" rel="noreferrer" className="font-semibold text-amber underline">
                ARCA → Administración de Certificados Digitales <ExternalLink className="inline h-3 w-3" />
              </a>
              : generá una clave privada y un pedido de certificado (CSR).
            </li>
            <li>Subí el pedido y ARCA te devuelve el certificado (.crt). Guardá los dos archivos.</li>
            <li>
              En «Administrador de Relaciones de Clave Fiscal» asociá el certificado a los servicios <b>wsfe</b> (facturación)
              y <b>ws_sr_constancia_inscripcion</b> (padrón).
            </li>
            <li>
              En «Administración de puntos de venta y domicilios» creá un punto de venta <b>«RECE para aplicativo y web
              services»</b> y anotá su número.
            </li>
            <li>Para probar sin validez fiscal: <b>WSASS</b> (homologación) — mismo trámite en otro portal.</li>
          </ol>
          <p className="mt-2 text-gray-500">
            ¿Solo querés el padrón (sin facturar)? También sirve la clave gratuita de{" "}
            <a href="https://arca.api.com.ar/crear-cuenta" target="_blank" rel="noreferrer" className="font-semibold text-amber underline">
              arca.api.com.ar <ExternalLink className="inline h-3 w-3" />
            </a>{" "}
            (50 consultas por mes), que se carga en la tarjeta de abajo.
          </p>
        </details>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="fe-cuit">CUIT de DA-DI (emisora del certificado)</label>
            <input id="fe-cuit" value={form.cuit} onChange={(e) => set("cuit", e.target.value)} className="input py-2.5" placeholder="30-71234567-1" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="fe-pto">Punto de venta</label>
              <input id="fe-pto" value={form.ptoVta} onChange={(e) => set("ptoVta", e.target.value)} className="input py-2.5" placeholder="1" inputMode="numeric" />
            </div>
            <div>
              <label className="label" htmlFor="fe-cond">Condición de DA-DI</label>
              <select id="fe-cond" value={form.emisorCond} onChange={(e) => set("emisorCond", e.target.value)} className="input py-2.5">
                <option value="1">Responsable Inscripto</option>
                <option value="6">Monotributista</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="fe-env">Ambiente</label>
            <select id="fe-env" value={form.env} onChange={(e) => set("env", e.target.value)} className="input py-2.5">
              <option value="produccion">Producción (facturas reales)</option>
              <option value="homologacion">Homologación (pruebas, sin validez)</option>
            </select>
          </div>
          <div className="flex items-end">
            <p className="rounded-lg bg-bone px-3 py-2 text-[11px] leading-snug text-gray-500">
              RI → Factura A a RI/Monotributo y B al resto. Monotributo → siempre Factura C.
            </p>
          </div>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label flex items-center gap-1.5">
              <FileKey2 className="h-3.5 w-3.5 text-amber" /> Certificado (.crt / .pem)
              {hasCert && <span className="rounded-full bg-brand-light px-2 py-0.5 text-[10px] font-bold text-brand-dark">cargado ✓</span>}
            </label>
            <input type="file" accept=".crt,.pem,.cer,.txt" onChange={(e) => readFile(e, setCert)} className="block w-full cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-yellow file:px-2.5 file:py-1.5 file:text-xs file:font-bold file:text-ink" />
            <textarea
              value={cert}
              onChange={(e) => setCert(e.target.value)}
              rows={2}
              className="input mt-1.5 w-full font-mono text-[10px] leading-snug"
              placeholder={hasCert ? "•••• (certificado guardado — pegá uno nuevo para reemplazarlo)" : "o pegá acá el contenido -----BEGIN CERTIFICATE-----"}
            />
          </div>
          <div>
            <label className="label flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-amber" /> Clave privada (.key)
              {hasKey && <span className="rounded-full bg-brand-light px-2 py-0.5 text-[10px] font-bold text-brand-dark">cargada ✓</span>}
            </label>
            <input type="file" accept=".key,.pem,.txt" onChange={(e) => readFile(e, setKey)} className="block w-full cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-yellow file:px-2.5 file:py-1.5 file:text-xs file:font-bold file:text-ink" />
            <textarea
              value={key}
              onChange={(e) => setKey(e.target.value)}
              rows={2}
              className="input mt-1.5 w-full font-mono text-[10px] leading-snug"
              placeholder={hasKey ? "•••• (clave guardada — pegá una nueva para reemplazarla)" : "o pegá acá el contenido -----BEGIN PRIVATE KEY-----"}
            />
          </div>
        </div>

        {msg && (
          <p className={`mt-3 rounded-lg px-3 py-2 text-sm font-semibold ${msg.tone === "ok" ? "bg-brand-light text-brand-dark" : "bg-rose-50 text-rose-700"}`}>
            {msg.text}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button onClick={() => save(false)} disabled={pending} className="btn-primary gap-1.5 px-4 py-2 text-sm">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar facturación ARCA
          </button>
          {(hasCert || hasKey) && (
            <button onClick={() => save(true)} disabled={pending} className="inline-flex items-center gap-1 text-xs font-bold text-rose-500 hover:text-rose-700">
              <X className="h-3.5 w-3.5" /> Quitar certificado y clave
            </button>
          )}
          <span className="text-xs text-gray-400">Los archivos se guardan en la base del sitio, nunca se muestran de vuelta.</span>
        </div>
      </div>
    </section>
  );
}
