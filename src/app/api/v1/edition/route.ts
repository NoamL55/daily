import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/auth/guard";
import { getEdition } from "@/lib/briefings";

export const dynamic = "force-dynamic";

/** Version de l'édition courante, en une réponse minuscule : une page déjà ouverte sait ainsi si elle est dépassée. */
export async function GET(request: Request) {
  const auth = await authorizeApi(request, "read");
  if (!auth.ok) return auth.response;
  const edition = await getEdition();
  const loaded = edition.loaded;
  return NextResponse.json({ today: edition.today, date: loaded?.briefing.date ?? null, version: loaded?.fingerprint ?? null }, { status: edition.storeError ? 503 : 200, headers: { "Cache-Control": "private, no-store" } });
}
