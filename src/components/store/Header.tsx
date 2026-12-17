"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Search,
  ShoppingCart,
  User,
  Menu,
  X,
  ChevronDown,
  ClipboardList,
  LogOut,
  Package,
  LayoutDashboard,
  Phone,
  MapPin,
  Loader2,
  Camera,
  ImagePlus,
} from "lucide-react";
import { CategoryIcon } from "@/components/icons";
import { readCart, cartCount, CART_EVENT, type CartItem } from "@/lib/cart";
import { fmtARS, foldText } from "@/lib/format";
import type { SessionPayload } from "@/lib/session";

type Cat = { id: number; name: string; slug: string; icon: string | null; children: { id: number; name: string; slug: string }[] };

type SearchResult = {
  id: number;
  slug: string;
  name: string;
  brand: string | null;
  description: string | null;
  price: number;
  unit: string;
  image: string | null;
  store_name: string;
  category_name: string | null;
};

export default function Header({
  categories,
  session,
  quoteCount,
  features,
}: {
  categories: Cat[];
  session: SessionPayload | null;
  quoteCount: number;
  features?: Partial<Record<string, boolean>>;
}) {
  const showQuotes = features?.presupuestos !== false;
  const showVender = features?.vender_en_dadi !== false;
  const comprasOnline = features?.compras_online !== false;
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState("");
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [openCat, setOpenCat] = useState(false);
  const [openUser, setOpenUser] = useState(false);
  const [openMobile, setOpenMobile] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [imageSearching, setImageSearching] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageLabels, setImageLabels] = useState<string[]>([]);
  const [imageMode, setImageMode] = useState(false);
  const [compacto, setCompacto] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const mobileImageInputRef = useRef<HTMLInputElement>(null);

  // Al bajar, el encabezado se achica y queda SOLO la barra de búsqueda a la vista.
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        setCompacto(window.scrollY > 320);
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const update = () => setCartItems(readCart());
    update();
    window.addEventListener(CART_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(CART_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  useEffect(() => {
    setOpenCat(false);
    setOpenUser(false);
    setOpenMobile(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (userRef.current && !userRef.current.contains(e.target as Node)) setOpenUser(false);
      const t = e.target as Node;
      const inDesktop = searchRef.current?.contains(t);
      const inMobile = mobileSearchRef.current?.contains(t);
      if (!inDesktop && !inMobile) setSearchOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (term.length < 2) {
      abortRef.current?.abort();
      if (!imageMode) {
        setResults([]);
        setSearchOpen(false);
      }
      setSearchLoading(false);
      return;
    }

    // si el usuario escribe, salimos de modo imagen
    if (imageMode) {
      setImageMode(false);
      setImageError(null);
      setImageLabels([]);
      if (imagePreview) { URL.revokeObjectURL(imagePreview); setImagePreview(null); }
    }

    debounceRef.current = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setSearchLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { items: SearchResult[] };
        setResults(data.items ?? []);
        setSearchOpen(true);
      } catch (err) {
        if ((err as { name?: string }).name !== "AbortError") {
          setResults([]);
          setSearchOpen(false);
        }
      } finally {
        if (!ctrl.signal.aborted) setSearchLoading(false);
      }
    }, 220);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [q]);

  const count = cartCount(cartItems);
  const isPanel = session && (session.role === "admin" || session.role === "vendor");

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearchOpen(false);
    router.push(q.trim() ? `/productos?q=${encodeURIComponent(q.trim())}` : "/productos");
  }

  async function handleImageSelected(file: File | null) {
    if (!file) return;
    setImageError(null);
    setImageLabels([]);
    setImageMode(true);
    setSearchOpen(true);
    setResults([]);

    // preview
    try {
      const previewUrl = URL.createObjectURL(file);
      setImagePreview((prev) => { if (prev) URL.revokeObjectURL(prev); return previewUrl; });
    } catch {}

    // Comprimir/redimensionar en cliente (rápido y barato en datos)
    const blob = await compressImage(file, 768);
    const form = new FormData();
    form.append("image", blob, file.name || "foto.jpg");

    setImageSearching(true);
    try {
      const res = await fetch("/api/search/image", { method: "POST", body: form });
      const data = (await res.json()) as { items?: SearchResult[]; labels?: string[]; error?: string; bestScore?: number; confidence?: "high" | "medium" | "low" };
      if (!res.ok) throw new Error(data.error || "No se pudo buscar por imagen.");
      const items = data.items ?? [];
      setResults(items);
      setImageLabels(data.labels ?? []);
      setSearchOpen(true);
      if (items.length === 0) {
        setImageError("No encontré coincidencias claras. Probá con otra foto más cerca, con buena luz y fondo simple.");
      } else if (data.confidence === "low" || data.confidence === "medium") {
        setImageError("Coincidencias aproximadas: revisá las opciones o probá otra foto más cerca/con mejor luz.");
      }
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "No se pudo buscar por imagen.");
      setResults([]);
    } finally {
      setImageSearching(false);
    }
  }

  function clearImageSearch() {
    setImageMode(false);
    setImageError(null);
    setImageLabels([]);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
    setResults([]);
  }

  async function compressImage(file: File, maxSize: number): Promise<Blob> {
    // Redimensiona en canvas para subir menos datos (mejor velocidad).
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return file;
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);
    const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    return blob ?? file;
  }

  function highlight(text: string, term: string) {
    const t = term.trim();
    if (!t) return text;
    const parts = foldText(t).split(" ").filter(Boolean);
    if (parts.length === 0) return text;
    // Resalta por coincidencia "suave" (ignora acentos/mayúsculas), manteniendo el texto original.
    const ranges: Array<[number, number]> = [];
    const folded = foldText(text);
    // Mapa índice (texto normalizado) -> índice (original)
    const map: number[] = [];
    {
      let fi = 0;
      for (let oi = 0; oi < text.length && fi < folded.length; oi++) {
        const ch = foldText(text[oi]);
        for (let k = 0; k < ch.length && fi < folded.length; k++) { map[fi] = oi; fi++; }
      }
      map[fi] = text.length;
    }
    for (const part of parts) {
      let from = 0;
      while (from <= folded.length - part.length) {
        const idx = folded.indexOf(part, from);
        if (idx === -1) break;
        const startI = map[idx] ?? 0;
        const endI = map[idx + part.length] ?? text.length;
        if (endI > startI) ranges.push([startI, endI]);
        from = idx + part.length;
      }
    }
    if (ranges.length === 0) return text;
    ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const merged: Array<[number, number]> = [];
    for (const r of ranges) {
      const last = merged[merged.length - 1];
      if (!last || r[0] > last[1]) merged.push([r[0], r[1]]);
      else last[1] = Math.max(last[1], r[1]);
    }
    const out: ReactNode[] = [];
    let pos = 0;
    merged.forEach((r, i) => {
      if (r[0] > pos) out.push(text.slice(pos, r[0]));
      out.push(<mark key={i} className="rounded bg-yellow/40 px-0.5 text-inherit">{text.slice(r[0], r[1])}</mark>);
      pos = r[1];
    });
    if (pos < text.length) out.push(text.slice(pos));
    return out;
  }

  function SearchDropdown() {
    const term = q.trim();
    const showImage = imageMode || imageSearching;
    if (!searchOpen || (!showImage && term.length < 2)) return null;
    return (
      <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl">
        {showImage && (
          <div className="flex items-center gap-3 border-b border-gray-100 bg-amber-50/60 px-3 py-2">
            {imagePreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imagePreview} alt="Foto buscada" className="h-12 w-12 rounded-lg border border-amber-200 object-cover" />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-amber-200 bg-white">
                <Camera className="h-5 w-5 text-amber" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-900">
                {imageSearching ? "Analizando foto..." : "Resultados por foto"}
              </p>
              <p className="truncate text-xs text-gray-500">
                {imageSearching
                  ? "La IA está comparando la imagen con el catálogo (puede tardar la primera vez)."
                  : imageLabels.length > 0
                    ? `Detectado: ${imageLabels.slice(0, 3).join(", ")}`
                    : "Coincidencias visuales en el catálogo"}
              </p>
            </div>
            <button
              type="button"
              onClick={clearImageSearch}
              className="rounded-md px-2 py-1 text-xs font-semibold text-gray-500 hover:bg-white hover:text-gray-800"
            >
              Cerrar
            </button>
          </div>
        )}

        {imageSearching && results.length === 0 ? (
          <div className="flex items-center gap-2 px-4 py-4 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin text-amber" /> Buscando productos parecidos...
          </div>
        ) : searchLoading && results.length === 0 ? (
          <div className="flex items-center gap-2 px-4 py-4 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin text-amber" /> Buscando productos...
          </div>
        ) : imageError && results.length === 0 ? (
          <div className="px-4 py-4 text-sm text-gray-600">
            <p className="font-medium text-gray-800">{imageError}</p>
            <p className="mt-1 text-xs text-gray-500">Tip: acercá la cámara a la pieza, con buena luz y fondo simple.</p>
          </div>
        ) : results.length === 0 ? (
          <div className="px-4 py-4 text-sm text-gray-500">
            {showImage ? "No encontramos coincidencias para esta foto." : <>No encontramos resultados para <span className="font-semibold text-gray-800">“{term}”</span>.</>}
          </div>
        ) : (
          <>
            <div className="max-h-[420px] overflow-y-auto p-2">
              {showImage && !imageSearching && (
                <div className="px-2 pb-1 pt-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                    Coincidencias sugeridas
                  </p>
                  {imageError && <p className="mt-1 text-[11px] text-amber-700">{imageError}</p>}
                </div>
              )}
              {results.map((p) => (
                <Link
                  key={p.id}
                  href={`/productos/${p.slug}`}
                  onClick={() => { setSearchOpen(false); clearImageSearch(); }}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-yellow/10"
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-gray-100 bg-gray-50">
                    {p.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.image} alt={p.name} className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Package className="h-5 w-5 text-gray-300" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900">{highlight(p.name, showImage ? "" : term)}</p>
                    <p className="truncate text-xs text-gray-500">
                      {p.brand ? <>{highlight(p.brand, showImage ? "" : term)} · </> : null}
                      {p.category_name ?? p.store_name}
                    </p>
                    {p.description ? (
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-gray-400">{highlight(p.description, showImage ? "" : term)}</p>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-extrabold text-gray-900">{fmtARS(p.price)}</p>
                    <p className="text-[10px] text-gray-400">por {p.unit}</p>
                  </div>
                </Link>
              ))}
            </div>
            {!showImage && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setSearchOpen(false);
                  router.push(`/productos?q=${encodeURIComponent(term)}`);
                }}
                className="flex w-full items-center justify-between border-t border-gray-100 bg-gray-50 px-4 py-3 text-sm font-semibold text-amber hover:bg-yellow/10"
              >
                <span>Ver todos los resultados para “{term}”</span>
                <Search className="h-4 w-4" />
              </button>
            )}
            {showImage && !imageSearching && (
              <div className="border-t border-gray-100 bg-gray-50 px-4 py-3 text-xs text-gray-500">
                ¿No es el repuesto? Probá otra foto más cerca o <a href="https://wa.me/5493583404907" target="_blank" rel="noreferrer" className="font-semibold text-amber hover:underline">enviánosla por WhatsApp</a>.
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <header
      className={`sticky top-0 z-50 bg-white transition-shadow duration-300 ${compacto ? "shadow-[0_10px_30px_rgba(0,0,0,.14)]" : "shadow-sm"}`}
      data-compacto={compacto ? "si" : "no"}
    >
      {/* Top strip (se pliega al scrollear) */}
      <div
        className="overflow-hidden bg-navy text-white transition-[max-height,opacity] duration-400 ease-out"
        style={{ maxHeight: compacto ? 0 : 40, opacity: compacto ? 0 : 1 }}
      >
        <div className="container-x flex h-9 items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <span className="hidden items-center gap-1.5 sm:flex">
              <Phone className="h-3.5 w-3.5 text-yellow" /> (03583) 481-603 · WhatsApp 3583 404-907
            </span>
            <span className="flex items-center gap-1.5 sm:hidden">
              <Phone className="h-3.5 w-3.5 text-yellow" /> 3583 404-907
            </span>
            <span className="hidden items-center gap-1.5 md:flex">
              <MapPin className="h-3.5 w-3.5 text-yellow" /> San Juan 441, Mattaldi, Córdoba
            </span>
          </div>
          <div className="flex items-center gap-4">
            {showVender && (
              <Link href="/vender" className="hover:text-yellow">
                Vendé en DA-DI
              </Link>
            )}
            <Link href="/login" className="hidden hover:text-yellow sm:inline">
              Acceso vendedores
            </Link>
          </div>
        </div>
      </div>

      {/* Main bar */}
      <div
        className="container-x flex items-center gap-4 transition-[height] duration-300 ease-out"
        style={{ height: compacto ? 58 : 76 }}
      >
        <button
          className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 lg:hidden"
          onClick={() => setOpenMobile((v) => !v)}
          aria-label="Menú"
        >
          {openMobile ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>

        <Link href="/" className="flex shrink-0 items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/img/brand/dadi-logo.png"
            alt="DA-DI Ferretería"
            className="w-auto transition-[height] duration-300"
            style={{ height: compacto ? 34 : 46 }}
          />
        </Link>

        <div className="relative hidden flex-1 md:block" ref={searchRef}>
          <form onSubmit={submitSearch} className="relative">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onFocus={() => { if ((q.trim().length >= 2 && results.length > 0) || imageMode) setSearchOpen(true); }}
              placeholder="Buscar por nombre o subí una foto del repuesto..."
              className="w-full rounded-full border border-gray-300 bg-gray-50 py-2.5 pl-5 pr-20 text-sm outline-none transition focus:border-yellow focus:bg-white focus:ring-2 focus:ring-yellow/25"
              autoComplete="off"
            />
            <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-1">
              <button
                type="button"
                aria-label="Buscar por foto"
                title="Buscar por foto (sacá o subí una imagen)"
                onClick={() => imageInputRef.current?.click()}
                className="flex h-9 w-9 items-center justify-center rounded-full text-gray-500 hover:bg-yellow/15 hover:text-amber"
              >
                {imageSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              </button>
              <button
                type="submit"
                aria-label="Buscar"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-yellow text-ink hover:bg-yellow-dark"
              >
                {searchLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              </button>
            </div>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ""; void handleImageSelected(f); }}
            />
          </form>
          <SearchDropdown />
        </div>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {showQuotes && (
          <Link
            href="/presupuestos"
            className="relative hidden items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-yellow/10 hover:text-amber sm:flex"
          >
            <ClipboardList className="h-5 w-5" />
            <span className="hidden lg:inline">Presupuestos</span>
            {quoteCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-yellow px-1 text-[10px] font-bold text-ink">
                {quoteCount}
              </span>
            )}
          </Link>
          )}

          {/* User menu */}
          <div className="relative" ref={userRef}>
            {session ? (
              <>
                <button
                  onClick={() => setOpenUser((v) => !v)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                  <User className="h-5 w-5" />
                  <span className="hidden max-w-[110px] truncate lg:inline">{session.name.split(" ")[0]}</span>
                  <ChevronDown className="hidden h-3.5 w-3.5 lg:inline" />
                </button>
                {openUser && (
                  <div className="absolute right-0 mt-1 w-56 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg">
                    <div className="border-b border-gray-100 px-4 py-2">
                      <p className="truncate text-sm font-semibold">{session.name}</p>
                      <p className="truncate text-xs text-gray-500">{session.email}</p>
                    </div>
                    {isPanel && (
                      <Link href="/admin" className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-yellow/10">
                        <LayoutDashboard className="h-4 w-4 text-amber" /> Panel de administración
                      </Link>
                    )}
                    {session.role === "buyer" && (
                      <>
                        <Link href="/cuenta" className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-yellow/10">
                          <User className="h-4 w-4 text-amber" /> Mi cuenta
                        </Link>
                        <Link href="/cuenta/pedidos" className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-yellow/10">
                          <Package className="h-4 w-4 text-amber" /> Mis compras
                        </Link>
                        {showQuotes && (
                          <Link href="/presupuestos" className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-yellow/10">
                            <ClipboardList className="h-4 w-4 text-amber" /> Mis presupuestos
                          </Link>
                        )}
                      </>
                    )}
                    <form action="/api/logout" method="post">
                      <button className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-rose-600 hover:bg-rose-50">
                        <LogOut className="h-4 w-4" /> Cerrar sesión
                      </button>
                    </form>
                  </div>
                )}
              </>
            ) : (
              <Link href="/cuenta/ingresar" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100">
                <User className="h-5 w-5" />
                <span className="hidden sm:inline">Ingresar</span>
              </Link>
            )}
          </div>

          <Link
            href="/carrito"
            className="relative flex items-center gap-2 rounded-full bg-navy px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-black"
          >
            <ShoppingCart className="h-5 w-5" />
            <span className="hidden lg:inline">Carrito</span>
            {count > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-yellow px-1 text-[11px] font-bold text-ink ring-2 ring-white">
                {count}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Mobile search */}
      <div className="container-x pb-3 md:hidden" ref={mobileSearchRef}>
        <form onSubmit={submitSearch} className="relative">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => { if ((q.trim().length >= 2 && results.length > 0) || imageMode) setSearchOpen(true); }}
            placeholder="Buscar o subir foto del repuesto..."
            className="w-full rounded-full border border-gray-300 bg-gray-50 py-2 pl-4 pr-20 text-sm outline-none focus:border-yellow"
            autoComplete="off"
          />
          <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
            <button
              type="button"
              aria-label="Buscar por foto"
              title="Buscar por foto"
              onClick={() => mobileImageInputRef.current?.click()}
              className="flex h-8 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-yellow/15 hover:text-amber"
            >
              {imageSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            </button>
            <button type="submit" aria-label="Buscar" className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow text-ink">
              {searchLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </button>
          </div>
          <input
            ref={mobileImageInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ""; void handleImageSelected(f); }}
          />
          <SearchDropdown />
        </form>
      </div>

      {/* Category nav (desktop, se pliega al scrollear) */}
      <nav
        className="hidden overflow-hidden border-t border-gray-100 bg-white transition-[max-height,opacity] duration-400 ease-out lg:block"
        style={{ maxHeight: compacto ? 0 : 48, opacity: compacto ? 0 : 1 }}
      >
        <div className="container-x flex h-12 items-center gap-1 text-[13.5px] font-medium text-gray-700">
          <Link href="/" className="rounded-md px-3 py-2 hover:bg-yellow/10 hover:text-amber">
            Inicio
          </Link>
          <Link href="/productos" className="rounded-md px-3 py-2 hover:bg-yellow/10 hover:text-amber">
            Productos
          </Link>
          <div className="relative" onMouseEnter={() => setOpenCat(true)} onMouseLeave={() => setOpenCat(false)}>
            <button className="flex items-center gap-1.5 rounded-md bg-yellow px-3 py-2 font-bold text-ink hover:bg-yellow-dark">
              <Menu className="h-4 w-4" /> Categorías <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {openCat && (
              <div className="absolute left-0 top-full z-50 grid w-[900px] grid-cols-3 gap-0 rounded-b-xl border border-t-0 border-gray-200 bg-white p-2 shadow-xl">
                {categories.map((c) => (
                  <div key={c.id} className="p-2">
                    <Link href={`/productos?cat=${c.slug}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-semibold text-navy hover:bg-yellow/10 hover:text-amber">
                      <CategoryIcon name={c.icon} className="h-4 w-4 text-amber" />
                      {c.name}
                    </Link>
                    <div className="mt-1 space-y-0.5 border-l border-gray-100 pl-4">
                      {c.children.map((s) => (
                        <Link
                          key={s.id}
                          href={`/productos?cat=${s.slug}`}
                          className="block truncate rounded px-2 py-1 text-[12.5px] font-normal text-gray-600 hover:bg-yellow/10 hover:text-amber"
                        >
                          {s.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {categories.slice(0, 5).map((c) => (
            <Link
              key={c.id}
              href={`/productos?cat=${c.slug}`}
              className="hidden rounded-md px-3 py-2 hover:bg-yellow/10 hover:text-amber xl:block"
            >
              {c.name.split(",")[0]}
            </Link>
          ))}
        </div>
      </nav>
      {/* Banda degradé DA-DI */}
      <div className="banda-dadi h-1 w-full" />

      {/* Mobile menu */}
      {openMobile && (
        <div className="border-t border-gray-200 bg-white px-4 py-3 lg:hidden">
          <div className="mb-2 flex items-center gap-2">
            <Link href="/productos" className="btn-primary flex-1 justify-center">
              Todos los productos
            </Link>
          </div>
          <div className="max-h-[60vh] space-y-1 overflow-y-auto">
            {categories.map((c) => (
              <details key={c.id} className="rounded-lg border border-gray-100">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-semibold text-navy">
                  <CategoryIcon name={c.icon} className="h-4 w-4 text-amber" />
                  {c.name}
                </summary>
                <div className="pb-2 pl-9 pr-3">
                  {c.children.map((s) => (
                    <Link key={s.id} href={`/productos?cat=${s.slug}`} className="block rounded px-2 py-1.5 text-[13px] text-gray-600 hover:bg-yellow/10">
                      {s.name}
                    </Link>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
