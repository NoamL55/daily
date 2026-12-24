import { NextResponse } from "next/server";
import { authorizeApi, readJsonBody } from "@/lib/auth/guard";
import { reviewEdition } from "@/lib/review";

export const dynamic = "force-dynamic";

/**
 * Valide un briefing sans le publier (prévisualisation de l'administration, contrôle par un client de l'API).
 * Réponse : { valid, errors[], warnings[], infos[], issues[], briefing? } ; schéma non respecté : { valid: false, errors }.
 */
export async function POST(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return NextResponse.json(await reviewEdition(body.data), { headers: { "Cache-Control": "private, no-store" } });
}
