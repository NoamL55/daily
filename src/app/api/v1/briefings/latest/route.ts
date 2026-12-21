import { NextResponse } from "next/server";
import { authorizeApi, jsonError } from "@/lib/auth/guard";
import { getEdition } from "@/lib/briefings";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authorizeApi(request, "read");
  if (!auth.ok) return auth.response;
  const edition = await getEdition();
  if (edition.storeError) return jsonError(503, edition.storeError);
  if (!edition.loaded) return jsonError(404, "Aucun briefing valide publié", edition.failures.flatMap((f) => f.errors.map((e) => `${f.date} : ${e}`)));
  return NextResponse.json(
    {
      date: edition.loaded.briefing.date,
      isToday: edition.isToday,
      publication: { state: edition.isToday ? "published" : "waiting", failures: edition.failures },
      appliedUpdates: edition.loaded.appliedUpdates,
      rejectedUpdates: edition.loaded.rejectedUpdates,
      briefing: edition.loaded.briefing,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
