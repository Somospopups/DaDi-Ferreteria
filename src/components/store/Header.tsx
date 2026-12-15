"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
  Store,
  Phone,
  MapPin,
} from "lucide-react";
import { CategoryIcon } from "@/components/icons";
import { readCart, cartCount, CART_EVENT, type CartItem } from "@/lib/cart";
import type { SessionPayload } from "@/lib/session";

type Cat = { id: number; name: string; slug: string; icon: string | null; children: { id: number; name: string; slug: string }[] };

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
  const userRef = useRef<HTMLDivElement>(null);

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
  }, [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (userRef.current && !userRef.current.contains(e.target as Node)) setOpenUser(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const count = cartCount(cartItems);
  const isPanel = session && (session.role === "admin" || session.role === "vendor");

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    router.push(q.trim() ? `/productos?q=${encodeURIComponent(q.trim())}` : "/productos");
  }

  return (
    <header className="sticky top-0 z-50 bg-white shadow-sm">
      {/* Top strip */}
      <div className="bg-navy text-white">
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
      <div className="container-x flex h-[76px] items-center gap-4">
        <button
          className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 lg:hidden"
          onClick={() => setOpenMobile((v) => !v)}
          aria-label="Menú"
        >
          {openMobile ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>

        <Link href="/" className="flex shrink-0 items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/brand/dadi-logo.png" alt="DA-DI Ferretería" className="h-[46px] w-auto" />
        </Link>

        <form onSubmit={submitSearch} className="relative hidden flex-1 md:block">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar cemento, ladrillos, hierro, pintura…"
            className="w-full rounded-full border border-gray-300 bg-gray-50 py-2.5 pl-5 pr-12 text-sm outline-none transition focus:border-yellow focus:bg-white focus:ring-2 focus:ring-yellow/25"
          />
          <button
            type="submit"
            aria-label="Buscar"
            className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-yellow text-ink hover:bg-yellow-dark"
          >
            <Search className="h-4 w-4" />
          </button>
        </form>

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
      <div className="container-x pb-3 md:hidden">
        <form onSubmit={submitSearch} className="relative">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar productos…"
            className="w-full rounded-full border border-gray-300 bg-gray-50 py-2 pl-4 pr-10 text-sm outline-none focus:border-yellow"
          />
          <button type="submit" aria-label="Buscar" className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-yellow text-ink">
            <Search className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Category nav (desktop) */}
      <nav className="hidden border-t border-gray-100 bg-white lg:block">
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
          <Link href="/tiendas" className="ml-auto flex items-center gap-1.5 rounded-md px-3 py-2 text-amber hover:bg-yellow/10">
            <Store className="h-4 w-4" /> Tiendas oficiales
          </Link>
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
            <Link href="/tiendas" className="btn-outline flex-1 justify-center">
              Tiendas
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
