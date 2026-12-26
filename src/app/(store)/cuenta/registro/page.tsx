import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { RegisterForm } from "@/components/AuthForm";
import { isFeatureOn } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Crear cuenta" };

export default async function RegistroPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const session = await getSession();
  const next = sp.next ?? "";
  if (session) redirect(session.isGuest ? "/cuenta" : next.startsWith("/") ? next : "/cuenta");

  if (!(await isFeatureOn("registro_clientes"))) {
    return (
      <div className="container-x flex flex-col items-center py-20 text-center">
        <h1 className="text-2xl font-extrabold text-gray-900">Registro pausado</h1>
        <p className="mt-1 max-w-md text-sm text-gray-500">
          Por ahora no estamos creando cuentas nuevas online. Escribinos por WhatsApp al 3583 404-907.
        </p>
        <Link href="/cuenta/ingresar" className="btn-primary mt-5 px-6 py-3">Ya tengo cuenta · Ingresar</Link>
      </div>
    );
  }

  return (
    <div className="container-x flex justify-center py-12">
      <div className="w-full max-w-lg">
        <div className="card p-7">
          <div className="mb-6 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/brand/dadi-logo.png" alt="DA-DI Ferretería" className="mx-auto h-16 w-auto" />
            <h1 className="mt-3 text-xl font-extrabold text-gray-900">Creá tu cuenta gratuita</h1>
            <p className="mt-1 text-sm text-gray-500">Cotizá, presupuestá y comprá materiales en un solo lugar.</p>
          </div>
          <RegisterForm next={next} />
          <p className="mt-5 text-center text-sm text-gray-500">
            ¿Ya tenés cuenta?{" "}
            <Link href={`/cuenta/ingresar${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand hover:underline">
              Iniciá sesión
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
