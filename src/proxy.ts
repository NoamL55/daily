import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

const PUBLIC_PATHS = new Set(["/login", "/api/auth/login", "/api/auth/logout", "/api/v1/health", "/api/cron/notifications", "/manifest.webmanifest", "/sw.js", "/offline.html", "/icon.svg", "/apple-icon", "/favicon.ico", "/mcp", "/oauth/authorize", "/oauth/token", "/oauth/register", "/.well-known/oauth-authorization-server", "/api/webhooks/github"]);

// /mcp, /oauth/* et le signal GitHub vérifient eux-mêmes leur appelant (jeton, session ou signature).
/**
 * Première barrière : rien de privé n'est servi sans session valide.
 * Les pages et les routes API revérifient l'accès côté serveur (défense en profondeur).
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.has(pathname) || pathname.startsWith("/icons/") || pathname.startsWith("/.well-known/oauth-protected-resource")) return NextResponse.next();

  // Les appels machine (jeton de publication) sont authentifiés par la route elle-même.
  if (pathname.startsWith("/api/v1/") && request.headers.get("authorization")) return NextResponse.next();

  const valid = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (!valid) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Authentification requise" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export const config = {
  // Les appels internes de Vercel Workflow (.well-known/workflow) sont authentifiés par la plateforme.
  matcher: ["/((?!_next/static|_next/image|\\.well-known/workflow/).*)"],
};
