import { NextResponse } from "next/server";
import { jsonError } from "@/lib/auth/guard";
import { rateLimit } from "@/lib/auth/ratelimit";
import { ownerOnly } from "@/lib/notifications/api";
import { loadNow } from "@/lib/trips/load";

export const dynamic = "force-dynamic";

/** « Je pars maintenant » : ?trajet=<identifiant>. La clé d'Île-de-France Mobilités reste côté serveur. */
export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  const limit = rateLimit("trips-now", 20, 60_000);
  if (!limit.allowed) return jsonError(429, "Trop de demandes, réessaie dans une minute", undefined, { "Retry-After": String(limit.retryAfter) });
  try {
    const plan = await loadNow(new URL(request.url).searchParams.get("trajet") ?? "");
    return plan ? NextResponse.json(plan, { headers: { "Cache-Control": "private, no-store" } }) : jsonError(404, "Trajet inconnu");
  } catch {
    return jsonError(503, "Calcul indisponible pour le moment");
  }
}
