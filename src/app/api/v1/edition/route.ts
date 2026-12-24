import { NextResponse } from "next/server";
import { authorizeApi, jsonError } from "@/lib/auth/guard";
import { getEdition } from "@/lib/briefings";
import { publicOrigin } from "@/lib/public-origin";
import { CHECK, logPublication } from "@/lib/publication-log";
import { todayParis } from "@/lib/time";
import { checkVisible } from "@/lib/visibility";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Version de l'édition courante, en une réponse minuscule : une page déjà ouverte sait ainsi si elle est dépassée. */
export async function GET(request: Request) {
  const auth = await authorizeApi(request, "read");
  if (!auth.ok) return auth.response;
  const edition = await getEdition();
  const loaded = edition.loaded;
  return NextResponse.json({ today: edition.today, date: loaded?.briefing.date ?? null, version: loaded?.fingerprint ?? null }, { status: edition.storeError ? 503 : 200, headers: { "Cache-Control": "private, no-store" } });
}

/** Contrôle réel de l'affichage du jour, à la demande du propriétaire. N'écrit aucune édition. */
export async function POST(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  if (auth.actor !== "session") return jsonError(403, "Réservé au propriétaire connecté");
  const startedAt = Date.now();
  const date = todayParis();
  const seen = await checkVisible(date, publicOrigin(request));
  await logPublication({ channel: "admin", action: CHECK, edition: date, ok: seen.visible, visible: seen.visible, ms: Date.now() - startedAt, errors: seen.reason ? [seen.reason] : [] });
  return NextResponse.json({ date, ...seen }, { headers: { "Cache-Control": "private, no-store" } });
}
