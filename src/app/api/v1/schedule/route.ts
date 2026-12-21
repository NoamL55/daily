import { NextResponse } from "next/server";
import { parseRange } from "@/lib/api-db";
import { authorizeApi, jsonError } from "@/lib/auth/guard";
import { loadAgenda } from "@/lib/planner/load";
import { listOpenTasks } from "@/lib/planner/repo";
import { storedData } from "@/lib/myges/sync";

export const dynamic = "force-dynamic";

/**
 * Planning structuré pour ChatGPT (jeton de publication) ou l'interface : cours, événements,
 * échéances et projets. Aucun identifiant ni jeton MyGES n'est jamais renvoyé.
 */
export async function GET(request: Request) {
  const auth = await authorizeApi(request, "read");
  if (!auth.ok) return auth.response;
  const range = parseRange(request.url, 7);
  if (!range) return jsonError(400, "Période invalide");
  const agenda = await loadAgenda(range.from, range.to, { sync: false });
  if (!agenda.databaseReady) return jsonError(503, "Base de données non configurée");
  const tasks = await listOpenTasks().catch(() => []);
  const projects = await storedData("projects").catch(() => null);
  return NextResponse.json(
    {
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      timezone: "Europe/Paris",
      myges: agenda.myges ? { status: agenda.myges.status, lastSyncAt: agenda.myges.lastSyncAt } : null,
      events: agenda.entries.map((e) => ({ id: e.key, source: e.source, title: e.title, category: e.category, start: e.start, end: e.end, due: e.due, room: e.location ?? null, campus: e.campus ?? null, teacher: e.teacher ?? null, status: e.status ?? null, changes: e.changes ?? [] })),
      tasks: tasks.map((t) => ({ id: t.id, title: t.title, kind: t.kind, due: t.dueAt, priority: t.priority, status: t.status, estimateMinutes: t.estimateMinutes })),
      projects: projects?.data ?? [],
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
