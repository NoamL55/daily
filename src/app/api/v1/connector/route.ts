import { NextResponse } from "next/server";
import { authorizeApi, jsonError } from "@/lib/auth/guard";
import { revokeAll } from "@/lib/oauth/server";

export const dynamic = "force-dynamic";

/** Coupe l'accès de ChatGPT, tout de suite. */
export async function DELETE(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  if (auth.actor !== "session") return jsonError(403, "Réservé au propriétaire connecté");
  try {
    return NextResponse.json({ revoked: await revokeAll() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return jsonError(503, "La base de DAILY ne répond pas. Réessaie dans un instant.");
  }
}
