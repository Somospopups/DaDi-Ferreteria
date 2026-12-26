import { SignJWT, jwtVerify } from "jose";

export type Role = "admin" | "vendor" | "buyer";

export type SessionPayload = {
  uid: number;
  name: string;
  email: string;
  role: Role;
  storeId: number | null;
  /** Perfil creado automáticamente en el checkout: puede ver su pedido, pero debe crear contraseña para usar la cuenta completa. */
  isGuest?: boolean;
};

export const SESSION_COOKIE = "dadi_session";

const secret = new TextEncoder().encode(
  process.env.AUTH_SECRET ?? "dadi-ferreteria-demo-secret-2026-change-me-in-prod"
);

export async function signSession(payload: SessionPayload, days = 1): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${days}d`)
    .sign(secret);
}

export async function verifySession(
  token: string | undefined | null
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    if (typeof payload.uid !== "number") return null;
    return {
      uid: payload.uid,
      name: String(payload.name ?? ""),
      email: String(payload.email ?? ""),
      role: payload.role as Role,
      storeId: typeof payload.storeId === "number" ? payload.storeId : null,
      isGuest: payload.isGuest === true,
    };
  } catch {
    return null;
  }
}
