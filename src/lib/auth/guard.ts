import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "./ratelimit";
import { SESSION_COOKIE, verifySessionToken } from "./session";

/** Contrôle d'accès côté serveur pour les pages (en plus du proxy). */
export async function requireSession(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) redirect("/login");
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function bearerMatches(header: string | null, expectedHashHex: string | undefined): boolean {
  if (!header?.startsWith("Bearer ") || !expectedHashHex || !/^[0-9a-f]{64}$/i.test(expectedHashHex)) return false;
  return timingSafeEqual(sha256(header.slice(7).trim()), Buffer.from(expectedHashHex, "hex"));
}

export type ApiAuth = { ok: true; actor: "session" | "publish-token" } | { ok: false; response: NextResponse };

export function jsonError(status: number, error: string, details?: string[], headers?: Record<string, string>) {
  return NextResponse.json({ error, ...(details ? { details } : {}) }, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") === "same-origin";
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Autorise une requête API : jeton de publication (machine) ou session du propriétaire.
 * Les requêtes d'écriture par session doivent venir du site lui-même (anti-CSRF).
 */
export async function authorizeApi(request: Request, mode: "read" | "write"): Promise<ApiAuth> {
  const ip = clientIp(request.headers);
  const limit = rateLimit(`api:${mode}:${ip}`, mode === "write" ? 30 : 120, 60_000);
  if (!limit.allowed) return { ok: false, response: jsonError(429, "Trop de requêtes", undefined, { "Retry-After": String(limit.retryAfter) }) };

  const authorization = request.headers.get("authorization");
  if (authorization) {
    if (bearerMatches(authorization, process.env.DAILY_PUBLISH_TOKEN_SHA256)) return { ok: true, actor: "publish-token" };
    const bad = rateLimit(`api:bad-token:${ip}`, 10, 10 * 60_000);
    if (!bad.allowed) return { ok: false, response: jsonError(429, "Trop de tentatives avec un jeton invalide", undefined, { "Retry-After": String(bad.retryAfter) }) };
    return { ok: false, response: jsonError(401, "Jeton invalide ou expiré", ["Renouveler le jeton de publication : voir DEPLOYMENT.md, section Rotation des secrets"]) };
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) return { ok: false, response: jsonError(401, "Authentification requise") };
  if (mode === "write" && !sameOrigin(request)) return { ok: false, response: jsonError(403, "Origine refusée") };
  return { ok: true, actor: "session" };
}

/**
 * Lecture du contexte personnel : session du propriétaire ou jeton dédié (DAILY_CONTEXT_TOKEN_SHA256).
 * Ce jeton n'ouvre aucune autre route : ni publication, ni écriture. Le révoquer = changer ou vider la variable.
 */
export async function authorizeContext(request: Request): Promise<NextResponse | null> {
  const ip = clientIp(request.headers);
  const limit = rateLimit(`api:context:${ip}`, 30, 10 * 60_000);
  if (!limit.allowed) return jsonError(429, "Trop de requêtes", undefined, { "Retry-After": String(limit.retryAfter) });
  const authorization = request.headers.get("authorization");
  if (authorization) {
    if (bearerMatches(authorization, process.env.DAILY_CONTEXT_TOKEN_SHA256)) return null;
    const bad = rateLimit(`api:bad-token:${ip}`, 10, 10 * 60_000);
    return bad.allowed ? jsonError(401, "Jeton invalide ou révoqué") : jsonError(429, "Trop de tentatives avec un jeton invalide", undefined, { "Retry-After": String(bad.retryAfter) });
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return (await verifySessionToken(token)) ? null : jsonError(401, "Authentification requise");
}

const MAX_BODY = 2_000_000;

export async function readJsonBody(request: Request): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const text = await request.text();
  if (text.length > MAX_BODY) return { ok: false, response: jsonError(413, "Corps trop volumineux (2 Mo maximum)") };
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, response: jsonError(400, "JSON invalide") };
  }
}
