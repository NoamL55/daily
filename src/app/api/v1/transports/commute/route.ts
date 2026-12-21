import { NextResponse } from "next/server";
import { authorizeApi, jsonError } from "@/lib/auth/guard";
import { rateLimit } from "@/lib/auth/ratelimit";
import { loadCommute } from "@/lib/commute-load";

export const dynamic = "force-dynamic";

/**
 * Trajet du jour (deux sens, prochains passages PRIM, heure de départ conseillée).
 * Réservé à la session du propriétaire : la clé PRIM reste côté serveur et n'est jamais renvoyée.
 */
export async function GET(request: Request) {
  const auth = await authorizeApi(request, "read");
  if (!auth.ok) return auth.response;
  if (auth.actor !== "session") return jsonError(403, "Réservé à l'interface");
  // Le cache serveur (30 s) ménage déjà PRIM ; cette limite protège le quota contre un onglet emballé.
  const limit = rateLimit("transports-commute", 20, 60_000);
  if (!limit.allowed) return jsonError(429, "Trop d'actualisations", undefined, { "Retry-After": String(limit.retryAfter) });
  try {
    return NextResponse.json(await loadCommute(), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return jsonError(500, "Trajet indisponible");
  }
}
