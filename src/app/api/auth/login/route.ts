import { NextResponse } from "next/server";
import { verifyPassword } from "@/lib/auth/password";
import { clientIp, rateLimit, resetRateLimit } from "@/lib/auth/ratelimit";
import { SESSION_COOKIE, authConfigured, createSessionToken, sessionCookieOptions } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const noStore = { "Cache-Control": "no-store" };
  if (!authConfigured()) {
    return NextResponse.json({ error: "Authentification non configurée sur ce déploiement (voir DEPLOYMENT.md)" }, { status: 503, headers: noStore });
  }
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const originHost = origin ? (URL.canParse(origin) ? new URL(origin).host : null) : host;
  if (originHost !== host) return NextResponse.json({ error: "Origine refusée" }, { status: 403, headers: noStore });

  const key = `login:${clientIp(request.headers)}`;
  const limit = rateLimit(key, 5, 15 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: `Trop de tentatives. Réessayer dans ${Math.ceil(limit.retryAfter / 60)} min.` }, { status: 429, headers: { ...noStore, "Retry-After": String(limit.retryAfter) } });
  }
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password.slice(0, 500) : "";
  const valid = await verifyPassword(password, process.env.DAILY_PASSWORD_HASH);
  if (!valid) {
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "Mot de passe incorrect" }, { status: 401, headers: noStore });
  }
  resetRateLimit(key);
  const response = NextResponse.json({ ok: true }, { headers: noStore });
  response.cookies.set(SESSION_COOKIE, await createSessionToken(), sessionCookieOptions());
  return response;
}
