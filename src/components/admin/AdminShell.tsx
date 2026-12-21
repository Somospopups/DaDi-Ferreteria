"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
  Contact,
  ReceiptText,
  WalletCards,
  SlidersHorizontal,
  ExternalLink,
  LogOut,
  Menu,
  X,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import type { PanelUser, FuncKey } from "@/lib/panel-shared";
import { KIND_LABEL } from "@/lib/panel-shared";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  /** función del panel que hace falta para verlo (v28) */
  perm?: FuncKey;
  /** solo el dueño (v28) */
  ownerOnly?: boolean;
};

const NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/products", label: "Productos", icon: Package, perm: "productos" },
  { href: "/admin/orders", label: "Pedidos", icon: ShoppingCart, perm: "pedidos" },
  { href: "/admin/clientes", label: "Clientes", icon: Contact, perm: "clientes" },
  { href: "/admin/facturacion", label: "Facturación", icon: ReceiptText, perm: "facturacion" },
  { href: "/admin/gastos", label: "Rendición de gastos", icon: WalletCards, perm: "gastos" },
  { href: "/admin/customers", label: "Equipo", icon: Users, ownerOnly: true },
  { href: "/admin/control", label: "Super Admin", icon: SlidersHorizontal, ownerOnly: true },
];

export default function AdminShell({ user, children }: { user: PanelUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // v28: el menú se arma según quién es (dueño = todo) y las funciones tildadas
  const nav = NAV.filter((n) => {
    if (n.ownerOnly) return user.owner;
    if (n.perm) return user.owner || user.perms.includes(n.perm);
    return true;
  });

  const roleLabel = user.owner ? "Dueño" : KIND_LABEL[user.kind];

  const title =
    [...nav].reverse().find((n) => (n.exact ? pathname === n.href : pathname.startsWith(n.href)))?.label ?? "Dashboard";

  const sidebar = (
    <div className="flex h-full flex-col bg-navy text-white">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <Link href="/admin" className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/brand/dadi-logo-sm.png" alt="DA-DI" className="h-9 w-auto" />
        </Link>
        <button onClick={() => setOpen(false)} className="rounded p-1 text-gray-400 hover:bg-white/10 lg:hidden" aria-label="Cerrar menú">
          <X className="h-5 w-5" />
        </button>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {nav.map((n) => {
          const active = n.exact ? pathname === n.href : pathname === n.href || pathname.startsWith(n.href + "/");
          return (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                active ? "bg-yellow font-bold text-ink" : "text-gray-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <n.icon className="h-[18px] w-[18px]" />
              {n.label}
              {active && <ChevronRight className="ml-auto h-4 w-4" />}
            </Link>
          );
        })}
      </nav>
      <div className="space-y-1 border-t border-white/10 p-3">
        {/* v30: los datos de quién está conectado viven acá, una sola vez */}
        <div className="flex items-center gap-2.5 rounded-lg px-3 py-2" data-testid="panel-user-box">
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${user.owner ? "bg-yellow text-ink" : user.kind === "vendedor" ? "bg-brand" : "bg-amber"}`}>
            {user.name.slice(0, 1)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-white">{user.name}</span>
            </span>
            <span className="flex items-center gap-1 text-[11px] font-bold text-yellow">
              <ShieldCheck className="h-3 w-3" /> {roleLabel}
            </span>
          </span>
        </div>
        <Link href="/" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white">
          <ExternalLink className="h-4 w-4" /> Ver la web pública
        </Link>
        <form action="/api/logout" method="post">
          <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/15">
            <LogOut className="h-4 w-4" /> Cerrar sesión
          </button>
        </form>
      </div>
      <div className="banda-dadi h-1 w-full shrink-0" />
    </div>
  );

  return (
    <div className="flex min-h-screen bg-bone">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 lg:block">{sidebar}</aside>
      {/* Mobile sidebar */}
      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 lg:hidden">{sidebar}</aside>
        </>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        {/* v30: sin barra superior en escritorio (repetía el nombre de la sección que ya está en el menú y en el título).
            En celular queda solo la tira con el botón de menú y el nombre de la sección. */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-gray-200 bg-white px-4 sm:px-6 lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Abrir menú">
            <Menu className="h-5 w-5" />
          </button>
          <h1 className="text-base font-bold text-gray-900">{title}</h1>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
