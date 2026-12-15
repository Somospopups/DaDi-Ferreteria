import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "@/components/AuthForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "XCONS Admin — Iniciar sesión" };

export default async function AdminLoginPage() {
  const session = await getSession();
  if (session && (session.role === "admin" || session.role === "vendor")) redirect("/admin");
  if (session && session.role === "buyer") redirect("/cuenta");

  return (
    <div className="flex min-h-screen flex-col bg-[#f0f2f5]">
      <header className="flex h-14 items-center border-b border-gray-200 bg-white px-6">
        <Link href="/" className="text-lg font-black tracking-tight text-brand">
          xcons <span className="font-semibold text-gray-400">admin</span>
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-[400px]">
          <div className="rounded-lg border border-gray-200 bg-white p-8 shadow-sm">
            <h1 className="text-xl font-bold text-gray-900">Inicia sesión en tu cuenta</h1>
            <p className="mt-1 text-sm text-gray-500">Panel de gestión del ecosistema</p>
            <div className="mt-6">
              <LoginForm audience="panel" />
            </div>
          </div>
          <div className="mt-4 rounded-lg border border-dashed border-gray-300 bg-white/60 p-4 text-xs text-gray-500">
            <p className="mb-1 font-bold text-gray-700">Cuentas de demostración</p>
            <p><b>Administrador:</b> admin@xcons.com.ar / admin123</p>
            <p><b>Vendedor:</b> vendedor@xcons.com.ar / vendedor123</p>
            <p className="mt-2"><Link href="/" className="font-semibold text-brand hover:underline">← Volver a la tienda</Link></p>
          </div>
        </div>
      </main>
    </div>
  );
}
