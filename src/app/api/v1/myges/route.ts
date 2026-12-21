import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { authorizeApi, jsonError, readJsonBody } from "@/lib/auth/guard";
import { clientIp, rateLimit } from "@/lib/auth/ratelimit";
import { encryptionConfigured } from "@/lib/crypto";
import { MygesError } from "@/lib/myges/client";
import { accountStatus, connect, disconnect, syncMyges } from "@/lib/myges/sync";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };

/** Réservé à la session du propriétaire, depuis le site : jamais au jeton de publication. */
async function ownerOnly(request: Request, mode: "read" | "write") {
  const auth = await authorizeApi(request, mode);
  if (!auth.ok) return auth.response;
  if (auth.actor !== "session") return jsonError(403, "La connexion MyGES se gère uniquement depuis l'interface de DAILY");
  return null;
}

export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  try {
    return NextResponse.json({ ...(await accountStatus()), encryptionReady: encryptionConfigured() }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

/** Connexion : { username, password }. Le mot de passe n'est ni stocké, ni journalisé, ni renvoyé. */
export async function POST(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  if (!encryptionConfigured()) return jsonError(503, "DAILY_ENCRYPTION_KEY manquant : impossible de stocker le jeton de façon sûre");
  const limit = rateLimit(`myges-login:${clientIp(request.headers)}`, 5, 15 * 60_000);
  if (!limit.allowed) return jsonError(429, "Trop de tentatives de connexion MyGES", undefined, { "Retry-After": String(limit.retryAfter) });
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const { username, password } = (body.data ?? {}) as { username?: unknown; password?: unknown };
  if (typeof username !== "string" || typeof password !== "string" || !username.trim() || !password) return jsonError(400, "Identifiant et mot de passe requis");
  try {
    const status = await connect(username.slice(0, 200), password.slice(0, 500));
    const sync = await syncMyges();
    return NextResponse.json({ ...status, firstSync: sync }, { headers: noStore });
  } catch (error) {
    if (error instanceof MygesError) return jsonError(error.kind === "credentials" ? 401 : error.kind === "unavailable" ? 503 : 502, error.message);
    return dbFailure(error);
  }
}

/** Déconnexion et révocation locale. `?purge=1` efface aussi les données synchronisées. */
export async function DELETE(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  try {
    await disconnect({ purge: new URL(request.url).searchParams.get("purge") === "1" });
    return NextResponse.json({ disconnected: true }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}
