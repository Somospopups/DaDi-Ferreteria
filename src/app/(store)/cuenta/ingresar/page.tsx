import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "@/components/AuthForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ingresar" };

export default async function IngresarPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const session = await getSession();
  const next = sp.next ?? "";
  // El invitado del checkout también tiene cookie: debe poder ingresar a su cuenta real.
  if (session && !session.isGuest) redirect(next.startsWith("/") ? next : "/cuenta");

  return (
    <div className="container-x flex justify-center py-12">
      <div className="w-full max-w-md">
        <div className="card p-7">
          <div className="mb-6 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/brand/dadi-logo.png" alt="DA-DI Ferretería" className="mx-auto h-16 w-auto" />
            <h1 className="mt-3 text-xl font-extrabold text-gray-900">Iniciá sesión en tu cuenta</h1>
            <p className="mt-1 text-sm text-gray-500">Una sola cuenta para todo el ecosistema.</p>
          </div>
          <LoginForm next={next} audience="tienda" />
          <p className="mt-5 text-center text-sm text-gray-500">
            ¿No tenés cuenta?{" "}
            <Link href={`/cuenta/registro${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand hover:underline">
              Registrate gratis
            </Link>
          </p>
          <div className="mt-5 rounded-lg bg-gray-50 p-3 text-xs text-gray-500">
            <p className="font-semibold text-gray-700">Cuentas de prueba</p>
            <p>Comprador: comprador@dadiferreteria.com.ar / comprador123</p>
            <p>Vendedor: vendedor@dadiferreteria.com.ar / vendedor123</p>
            <p>Administrador: admin@dadiferreteria.com.ar / admin123</p>
          </div>
        </div>
      </div>
    </div>
  );
}
