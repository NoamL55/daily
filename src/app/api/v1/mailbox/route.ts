import { NextResponse } from "next/server";
import { authorizeApi, jsonError } from "@/lib/auth/guard";
import { BoxError, boxState, closeBox, openBox, readBox, sendContext } from "@/lib/mailbox/box";
import { pokeSoon } from "@/lib/notifications/loop";
import { publicOrigin } from "@/lib/public-origin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Boîte de dépôt, propriétaire connecté seulement : ouvrir, fermer, lire tout de suite, envoyer le contexte. */
export async function POST(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  if (auth.actor !== "session") return jsonError(403, "Réservé au propriétaire connecté");
  const body = (await request.json().catch(() => null)) as { action?: string } | null;
  try {
    let read = 0;
    if (body?.action === "ouvrir") await openBox();
    else if (body?.action === "fermer") await closeBox();
    else if (body?.action === "contexte") await sendContext();
    else if (body?.action === "lire") read = await readBox(publicOrigin());
    else return jsonError(400, "Action inconnue");
    pokeSoon();
    return NextResponse.json({ ...(await boxState()), read }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(503, error instanceof BoxError ? error.message : "La boîte ne répond pas. Réessaie dans un instant.");
  }
}
