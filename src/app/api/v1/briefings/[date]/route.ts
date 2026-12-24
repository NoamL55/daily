import { NextResponse } from "next/server";
import { authorizeApi, jsonError, readJsonBody } from "@/lib/auth/guard";
import { loadBriefing } from "@/lib/briefings";
import { confirmPublication } from "@/lib/confirm";
import { pokeSoon } from "@/lib/notifications/loop";
import { publicOrigin } from "@/lib/public-origin";
import { publishUpdate } from "@/lib/publish";
import { DATE_RE } from "@/lib/store";
import { storeFailure } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const noStore = { "Cache-Control": "private, no-store" };
type Ctx = { params: Promise<{ date: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const auth = await authorizeApi(request, "read");
  if (!auth.ok) return auth.response;
  const { date } = await params;
  if (!DATE_RE.test(date)) return jsonError(400, "Date attendue au format AAAA-MM-JJ");
  try {
    const outcome = await loadBriefing(date);
    if (outcome === null) return jsonError(404, `Aucun briefing pour le ${date}`);
    if (!outcome.ok) return jsonError(422, "Le briefing publié est invalide", outcome.errors);
    return NextResponse.json({ date, appliedUpdates: outcome.value.appliedUpdates, rejectedUpdates: outcome.value.rejectedUpdates, briefing: outcome.value.briefing }, { headers: noStore });
  } catch (error) {
    return storeFailure(error);
  }
}

/** Actualisation partielle : seules les rubriques présentes dans le corps sont modifiées. */
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  const { date } = await params;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const startedAt = Date.now();
  try {
    const data = body.data as Record<string, unknown> | null;
    const note = typeof data?._note === "string" ? data._note.slice(0, 300) : undefined;
    if (data && typeof data === "object") delete data._note;
    const result = await publishUpdate(date, data, auth.actor, { note });
    const publication = await confirmPublication(result, { date, channel: auth.actor === "session" ? "admin" : "api", action: "rubrique", origin: publicOrigin(request), startedAt });
    if (!result.ok) return jsonError(result.status === "not-found" ? 404 : 422, "Actualisation refusée", result.errors);
    pokeSoon();
    return NextResponse.json({ ...result, publication }, { status: result.status === "created" ? 201 : 200, headers: noStore });
  } catch (error) {
    return storeFailure(error);
  }
}
