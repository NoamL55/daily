import { NextResponse } from "next/server";
import { authorizeApi, jsonError } from "@/lib/auth/guard";
import { MATCH_ID, matchDetail, providerInfo, psgOverview } from "@/lib/football";

export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "private, no-store" };

/**
 * Données football du PSG pour le rafraîchissement côté client.
 * `?vue=overview` : prochains et derniers matchs ; `?vue=match&id=…` : détail d'un match.
 * Les réponses passent par le cache partagé du serveur : aucun appel direct au fournisseur.
 */
export async function GET(request: Request) {
  const auth = await authorizeApi(request, "read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const vue = url.searchParams.get("vue") ?? "overview";
  const { id, label, attribution, partial } = providerInfo();
  const provider = { id, label, attribution, partial };

  if (vue === "overview") {
    const data = await psgOverview();
    return NextResponse.json({ vue, provider, data }, { headers: HEADERS });
  }

  if (vue === "match") {
    const matchId = url.searchParams.get("id") ?? "";
    if (!MATCH_ID.test(matchId)) return jsonError(400, "Identifiant de match invalide", ["Paramètre id attendu : identifiant d'un match affiché par DAILY"], HEADERS);
    const data = await matchDetail(matchId);
    if (!data.value && !data.stale) return jsonError(404, "Match introuvable chez le fournisseur", undefined, HEADERS);
    return NextResponse.json({ vue, provider, data }, { headers: HEADERS });
  }

  return jsonError(400, "Vue inconnue", ["Valeurs acceptées pour vue : overview, match"], HEADERS);
}
