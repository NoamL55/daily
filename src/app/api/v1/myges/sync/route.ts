import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { authorizeApi, jsonError } from "@/lib/auth/guard";
import { rateLimit } from "@/lib/auth/ratelimit";
import { syncMyges } from "@/lib/myges/sync";
import { pokeSoon } from "@/lib/notifications/loop";

export const dynamic = "force-dynamic";

/** Actualisation manuelle, limitée à une toutes les 2 minutes pour ménager MyGES. */
export async function POST(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  if (auth.actor !== "session") return jsonError(403, "Réservé à l'interface");
  const limit = rateLimit("myges-sync", 1, 2 * 60_000);
  if (!limit.allowed) return jsonError(429, `Actualisation déjà faite récemment, réessayer dans ${limit.retryAfter} s`, undefined, { "Retry-After": String(limit.retryAfter) });
  try {
    const result = await syncMyges();
    if (result.ok) pokeSoon();
    return NextResponse.json(result, { status: result.ok ? 200 : 502, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return dbFailure(error);
  }
}
