import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { INNOVATION_PROJECTS } from "@/lib/schema/innovation";
import { ProjectReposSchema, loadProjectRepos, saveProjectRepos } from "@/lib/github";
import { ownerOnly } from "@/lib/notifications/api";

export const dynamic = "force-dynamic";

/** Associe un dépôt à un projet : { project, repo } ; repo null pour le retirer. */
export async function PUT(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const { project, repo } = (body.data ?? {}) as { project?: string; repo?: unknown };
  if (!INNOVATION_PROJECTS.some((p) => p === project)) return jsonError(422, "Projet inconnu");
  try {
    const parsed = ProjectReposSchema.safeParse({ ...(await loadProjectRepos()), [project!]: repo });
    if (!parsed.success) return jsonError(422, parsed.error.issues[0].message);
    await saveProjectRepos(parsed.data);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return dbFailure(error);
  }
}
