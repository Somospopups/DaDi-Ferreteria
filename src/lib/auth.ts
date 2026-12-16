import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SessionPayload, signSession, verifySession } from "./session";
import { loadPanelUser, type PanelUser } from "./panel";

export async function createSessionCookie(payload: SessionPayload, remember = false) {
  const days = remember ? 30 : 1;
  const token = await signSession(payload, days);
  const jar = await cookies();
  // Behind the HTTPS preview proxy the app runs inside an iframe (third-party context):
  // SameSite=None + Secure keeps the session cookie working there. Locally (http) fall back to Lax.
  const h = await headers();
  const isHttps = (h.get("x-forwarded-proto") ?? "").includes("https") || process.env.COOKIE_SECURE === "1";
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: isHttps ? "none" : "lax",
    secure: isHttps,
    path: "/",
    maxAge: days * 24 * 60 * 60,
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  return verifySession(token);
}

/** For buyer-area pages: requires any logged user, redirects to login with ?next= */
export async function requireUser(nextUrl: string): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) redirect(`/cuenta/ingresar?next=${encodeURIComponent(nextUrl)}`);
  return session;
}

/** For admin panel pages: requires admin or vendor role */
export async function requirePanel(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session || (session.role !== "admin" && session.role !== "vendor")) {
    redirect("/login");
  }
  return session;
}

/**
 * v28: igual que requirePanel, pero devuelve el usuario del panel con su rol,
 * dueño y funciones frescos desde la base (dueño → acceso total).
 */
export async function requirePanelUser(): Promise<PanelUser> {
  const session = await getSession();
  if (!session || (session.role !== "admin" && session.role !== "vendor")) {
    redirect("/login");
  }
  const user = await loadPanelUser(session);
  if (!user) {
    // la cuenta cambió de rol o ya no existe: afuera del panel
    redirect("/login");
  }
  return user;
}
