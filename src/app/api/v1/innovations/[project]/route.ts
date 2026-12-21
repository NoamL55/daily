import { NextResponse } from "next/server";
import { storeFailure } from "@/lib/api";
import { authorizeApi, jsonError, readJsonBody } from "@/lib/auth/guard";
import { renderInnovationsMarkdown } from "@/lib/innovation-markdown";
import { loadInnovations, upsertInnovations } from "@/lib/innovations";
import { isInnovationProject } from "@/lib/schema/innovation";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };
type Ctx = { params: Promise<{ project: string }> };

/** Lit la base cumulative d'un projet. `?format=markdown` renvoie la version lisible par les agents. */
export async function GET(request: Request, { params }: Ctx) {
  const auth = await authorizeApi(request, "read");
  if (!auth.ok) return auth.response;
  const { project } = await params;
  if (!isInnovationProject(project)) return jsonError(404, "Projet inconnu : dars ou le-dernier-soleil");
  try {
    const { file, errors } = await loadInnovations(project);
    if (errors.length) return jsonError(422, "La base enregistrée est invalide", errors);
    if (new URL(request.url).searchParams.get("format") === "markdown") {
      return new NextResponse(renderInnovationsMarkdown(file), { headers: { ...noStore, "Content-Type": "text/markdown; charset=utf-8" } });
    }
    return NextResponse.json(file, { headers: noStore });
  } catch (error) {
    return storeFailure(error);
  }
}

/** Ajoute ou actualise des fiches : { "items": [ … ] }. Jamais de doublon : même identifiant ou même nom = mise à jour. */
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  const { project } = await params;
  if (!isInnovationProject(project)) return jsonError(404, "Projet inconnu : dars ou le-dernier-soleil");
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  try {
    const result = await upsertInnovations(project, (body.data as { items?: unknown } | null)?.items, auth.actor);
    if (!result.ok) return jsonError(422, "Innovations refusées", result.errors);
    return NextResponse.json(result, { status: result.created.length ? 201 : 200, headers: noStore });
  } catch (error) {
    return storeFailure(error);
  }
}
