import { NextResponse } from "next/server";
import { dbFailure, parseRange } from "@/lib/api-db";
import { authorizeApi, jsonError, readJsonBody } from "@/lib/auth/guard";
import { loadAgenda } from "@/lib/planner/load";
import { createItem, listOpenTasks } from "@/lib/planner/repo";
import { pokeSoon } from "@/lib/notifications/loop";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };

/** Agenda fusionné (MyGES + manuel) d'une période, et tâches ouvertes. */
export async function GET(request: Request) {
  const auth = await authorizeApi(request, "read");
  if (!auth.ok) return auth.response;
  const range = parseRange(request.url);
  if (!range) return jsonError(400, "Période invalide (from/to ISO, 400 jours maximum)");
  try {
    const agenda = await loadAgenda(range.from, range.to);
    if (!agenda.databaseReady) return jsonError(503, "Base de données non configurée");
    return NextResponse.json({ from: range.from.toISOString(), to: range.to.toISOString(), ...agenda, tasks: await listOpenTasks() }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

export async function POST(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  if (auth.actor !== "session") return jsonError(403, "Les tâches se gèrent depuis l'interface");
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  try {
    const r = await createItem(body.data);
    if (!r.ok) return jsonError(422, "Élément refusé", r.errors);
    pokeSoon();
    return NextResponse.json(r.item, { status: 201, headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}
