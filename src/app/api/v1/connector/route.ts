import { NextResponse } from "next/server";
import { authorizeApi, jsonError } from "@/lib/auth/guard";
import { KINDS, revokeAll, type GrantKind } from "@/lib/oauth/server";

export const dynamic = "force-dynamic";

/** Coupe l'accès de ChatGPT, tout de suite : `?origine=cloud` ou `bureau`, sinon les deux. */
export async function DELETE(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  if (auth.actor !== "session") return jsonError(403, "Réservé au propriétaire connecté");
  const kind = new URL(request.url).searchParams.get("origine");
  if (kind !== null && !Object.hasOwn(KINDS, kind)) return jsonError(400, "Origine inconnue");
  try {
    return NextResponse.json({ revoked: await revokeAll((kind as GrantKind | null) ?? undefined) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return jsonError(503, "La base de DAILY ne répond pas. Réessaie dans un instant.");
  }
}
