import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "@/components/AuthForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "DA-DI Admin — Iniciar sesión" };

export default async function AdminLoginPage() {
  const session = await getSession();
  if (session && (session.role === "admin" || session.role === "vendor")) redirect("/admin");
  if (session && session.role === "buyer") redirect("/cuenta");

  return (
    <div className="flex min-h-screen flex-col bg-bone">
      <header className="flex h-16 items-center border-b border-gray-200 bg-white px-6">
        <Link href="/" className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/brand/dadi-logo.png" alt="DA-DI Ferretería" className="h-10 w-auto" />
          <span className="rounded-md bg-orange px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-ink">admin</span>
        </Link>
      </header>
      <div className="banda-dadi h-1 w-full" />
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-[400px]">
          <div className="rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
            <h1 className="text-xl font-extrabold text-gray-900">Iniciá sesión en tu cuenta</h1>
            <p className="mt-1 text-sm text-gray-500">Panel de gestión de DA-DI Ferretería</p>
            <div className="mt-6">
              <LoginForm audience="panel" />
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-dashed border-gray-300 bg-white/60 p-4 text-xs text-gray-500">
            <p className="mb-1 font-bold text-gray-700">Cuentas de demostración</p>
            <p><b>Administrador:</b> admin@dadiferreteria.com.ar / admin123</p>
            <p><b>Vendedor:</b> vendedor@dadiferreteria.com.ar / vendedor123</p>
            <p className="mt-2"><Link href="/" className="font-semibold text-orange-dark hover:underline">← Volver a la tienda</Link></p>
          </div>
        </div>
      </main>
    </div>
  );
}
