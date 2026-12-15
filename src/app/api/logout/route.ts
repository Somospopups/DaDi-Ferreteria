import { destroySession } from "@/lib/auth";

/** 303 redirect with a relative Location so it works behind any proxy/host. */
export async function POST() {
  await destroySession();
  return new Response(null, { status: 303, headers: { Location: "/" } });
}
