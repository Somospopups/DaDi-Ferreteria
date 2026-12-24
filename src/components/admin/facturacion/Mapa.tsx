"use client";

/**
 * Ubicación de los envíos.
 *
 * Cuando en el paso "Entrega" se elige envío y se escribe la dirección, acá se
 * busca el punto exacto en OpenStreetMap (gratis, sin claves ni registro) y se
 * muestra un mapa chiquito con la chinche.
 *
 * El punto se guarda en ESTE navegador asociado al cliente (igual que los
 * comprobantes y las condiciones: no se escribe nada en la base). Después, en
 * la ficha del cliente, aparece el mini mapa y el botón para mandarle la
 * ubicación al transporte por WhatsApp.
 *
 * Si no hay internet o la dirección no aparece, no rompe nada: queda el texto
 * de la dirección y un botón para abrir Google Maps.
 */

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink, Loader2, MapPin, MessageCircle } from "lucide-react";

export type Geo = { lat: number; lon: number; dir: string; guardado?: string };

const CLAVE = "dadi-facturacion-geo";
const RADIO = 0.0032; // qué tanto se abre el mapa, en grados

/* ------------------------------- guardado ------------------------------- */

function leerTodo(): Record<string, Geo> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CLAVE);
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === "object" ? (obj as Record<string, Geo>) : {};
  } catch {
    return {};
  }
}

export function geoDe(id: number | string | null | undefined): Geo | null {
  if (id == null) return null;
  const g = leerTodo()[String(id)];
  return g && typeof g.lat === "number" && typeof g.lon === "number" ? g : null;
}

export function guardarGeo(id: number | string, geo: Geo) {
  if (typeof window === "undefined") return;
  try {
    const todo = leerTodo();
    todo[String(id)] = { ...geo, guardado: new Date().toISOString() };
    window.localStorage.setItem(CLAVE, JSON.stringify(todo));
  } catch {
    /* sin permiso de localStorage: se sigue igual */
  }
}

/* --------------------------------- links --------------------------------- */

export function srcMapa(lat: number, lon: number, radio = RADIO) {
  const bbox = [lon - radio, lat - radio, lon + radio, lat + radio].map((n) => n.toFixed(5)).join(",");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(5)},${lon.toFixed(5)}`;
}

export function linkOsm(lat: number, lon: number) {
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=17/${lat.toFixed(5)}/${lon.toFixed(5)}`;
}

export function linkMaps(dir: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dir)}`;
}

export function textoTransporte(dir: string, lat?: number, lon?: number) {
  const punto = lat != null && lon != null ? `\n🗺️ ${linkOsm(lat, lon)}` : "";
  return `📍 Envío: ${dir}${punto}\n🚚 DaDi Ferretería · San Juan 441, Mattaldi`;
}

/* ------------------------------ geocodificar ------------------------------ */

export async function buscarDireccion(q: string): Promise<Geo | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ar&q=${encodeURIComponent(q)}`;
  const r = await fetch(url, { headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error("no respondió");
  const j = (await r.json()) as { lat: string; lon: string; display_name: string }[];
  if (!Array.isArray(j) || j.length === 0) return null;
  return { lat: Number(j[0].lat), lon: Number(j[0].lon), dir: j[0].display_name };
}

/* -------------------------- mapa del paso Envío -------------------------- */

export function MapaEnvio({
  direccion,
  ciudad,
  clienteId,
  clienteNombre,
}: {
  direccion: string;
  ciudad: string;
  clienteId: number | null;
  clienteNombre: string;
}) {
  const [estado, setEstado] = useState<"vacio" | "buscando" | "ok" | "nada" | "error">("vacio");
  const [geo, setGeo] = useState<Geo | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    const dir = direccion.trim();
    if (dir.length < 5) {
      setEstado("vacio");
      setGeo(null);
      return;
    }
    const q = `${dir}, ${ciudad.trim() || "Mattaldi"}, Córdoba, Argentina`;
    let vivo = true;
    setEstado("buscando");
    const t = window.setTimeout(() => {
      buscarDireccion(q)
        .then((g) => {
          if (!vivo) return;
          if (!g) {
            setEstado("nada");
            setGeo(null);
            return;
          }
          setGeo(g);
          setEstado("ok");
          if (clienteId != null) guardarGeo(clienteId, { ...g, dir: [dir, ciudad.trim()].filter(Boolean).join(", ") });
        })
        .catch(() => {
          if (vivo) {
            setEstado("error");
            setGeo(null);
          }
        });
    }, 800);
    return () => {
      vivo = false;
      window.clearTimeout(t);
    };
  }, [direccion, ciudad, clienteId]);

  const escrito = [direccion.trim(), ciudad.trim()].filter(Boolean).join(", ");

  if (estado === "vacio") {
    return (
      <div className="mt-1.5 flex h-[64px] items-center justify-center gap-2 rounded-lg border border-dashed border-[#d8d2c4] bg-[#fbf9f3]">
        <MapPin className="dadi-pulse h-4 w-4 text-gray-400" />
        <p className="text-[11px] font-semibold text-gray-500">Escribí la dirección y el mapa la ubica solo.</p>
      </div>
    );
  }

  if (estado === "buscando") {
    return (
      <div className="mt-1.5 flex h-[64px] items-center justify-center gap-2 rounded-lg border border-[#eae5da] bg-[#fbf9f3]">
        <Loader2 className="h-4 w-4 animate-spin text-brand" />
        <p className="text-[11px] font-semibold text-gray-500">Buscando la dirección en el mapa…</p>
      </div>
    );
  }

  if (estado === "nada" || estado === "error") {
    return (
      <div className="mv-bajar mt-1.5 flex items-center gap-2 rounded-lg border border-[#f5d9a8] bg-[#fffbf0] px-2.5 py-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
        <p className="min-w-0 flex-1 text-[11px] font-semibold leading-snug text-gray-700">
          {estado === "nada"
            ? "No encontré esa dirección. Probá agregando el barrio o abrila en el mapa a mano."
            : "No hay conexión para el mapa. La dirección queda escrita igual."}
        </p>
        <a
          href={linkMaps(escrito)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e0dbcd] bg-white px-2 py-1 text-[10.5px] font-bold text-gray-600 hover:border-ink hover:text-ink"
        >
          <ExternalLink className="h-3 w-3" /> Abrir
        </a>
      </div>
    );
  }

  const g = geo as Geo;
  return (
    <div className="mv-bajar mt-1.5 overflow-hidden rounded-lg border border-[#e0dbcd] bg-white">
      <iframe
        title="Ubicación del envío"
        src={srcMapa(g.lat, g.lon)}
        className="block h-[168px] w-full border-0"
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
      <div className="flex flex-wrap items-center gap-1.5 border-t border-[#eee9dd] px-2 py-1.5">
        <span className="inline-flex min-w-0 flex-1 items-center gap-1 text-[10.5px] font-semibold text-gray-600">
          <MapPin className="h-3 w-3 shrink-0 text-brand" />
          <span className="truncate">{escrito}</span>
        </span>
        {clienteId != null ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand-dark">
            <Check className="h-3 w-3" /> Guardado en {clienteNombre.split(" ")[0]}
          </span>
        ) : (
          <span className="shrink-0 text-[10px] font-semibold text-gray-400">queda en esta venta</span>
        )}
        <button
          type="button"
          onClick={() => {
            const url = linkOsm(g.lat, g.lon);
            navigator.clipboard?.writeText(url).then(
              () => {
                setCopiado(true);
                window.setTimeout(() => setCopiado(false), 1600);
              },
              () => setCopiado(false),
            );
          }}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e0dbcd] bg-white px-2 py-0.5 text-[10px] font-bold text-gray-600 transition hover:border-ink hover:text-ink active:scale-95"
        >
          {copiado ? <Check className="h-3 w-3 text-brand" /> : <Copy className="h-3 w-3" />}
          {copiado ? "copiado" : "copiar link"}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(textoTransporte(escrito, g.lat, g.lon))}`}
          target="_blank"
          rel="noreferrer"
          title="Mandar la ubicación al transporte"
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#25d366]/15 px-2 py-0.5 text-[10px] font-bold text-[#128C4B] transition hover:bg-[#25d366]/25 active:scale-95"
        >
          <MessageCircle className="h-3 w-3" /> al transporte
        </a>
      </div>
    </div>
  );
}

/* --------------------- mini mapa para la ficha del cliente --------------------- */

export function MiniMapa({ id, dirFull }: { id: number | null; dirFull: string }) {
  const [geo, setGeo] = useState<Geo | null>(null);

  useEffect(() => {
    setGeo(geoDe(id));
  }, [id]);

  if (!geo) return null;

  return (
    <div className="mt-2 overflow-hidden rounded-xl border border-gray-200 bg-white" data-testid="ficha-mapa">
      <iframe
        title="Ubicación guardada del cliente"
        src={srcMapa(geo.lat, geo.lon, 0.004)}
        className="block h-[150px] w-full border-0"
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 px-2.5 py-1.5">
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-dark">
          <MapPin className="h-3 w-3" /> Ubicación de envío guardada
        </span>
        <span className="font-mono text-[10px] text-gray-500">
          {geo.lat.toFixed(5)}, {geo.lon.toFixed(5)}
        </span>
        <a
          href={linkMaps(dirFull || geo.dir)}
          target="_blank"
          rel="noreferrer"
          className="ml-auto inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-[10.5px] font-bold text-gray-600 hover:border-amber hover:text-amber"
        >
          <ExternalLink className="h-3 w-3" /> abrir
        </a>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(textoTransporte(dirFull || geo.dir, geo.lat, geo.lon))}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-full bg-[#25d366]/10 px-2 py-0.5 text-[10.5px] font-bold text-[#128C4B] hover:bg-[#25d366]/20"
        >
          <MessageCircle className="h-3 w-3" /> al transporte
        </a>
      </div>
    </div>
  );
}
