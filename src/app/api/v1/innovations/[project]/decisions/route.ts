import { NextResponse } from "next/server";
import { z } from "zod";
import { dbFailure } from "@/lib/api-db";
import { authorizeApi, jsonError, readJsonBody } from "@/lib/auth/guard";
import { decide, decisions, undecide } from "@/lib/innovation-decisions";
import { loadInnovations } from "@/lib/innovations";
import { DECISIONS } from "@/lib/innovation-proposals";
import { isInnovationProject, type InnovationProject } from "@/lib/schema/innovation";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };
type Ctx = { params: Promise<{ project: string }> };

const itemId = z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9._-]*$/i, "Identifiant de fiche invalide");
const DecideSchema = z.object({
  id: itemId,
  decision: z.enum(DECISIONS),
  editionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date attendue au format AAAA-MM-JJ"),
});
const UndecideSchema = z.object({ id: itemId });

/** Écriture réservée à la session du propriétaire : ces choix se font depuis l'interface. */
async function sessionGuard(request: Request, mode: "read" | "write", params: Ctx["params"]): Promise<{ ok: true; project: InnovationProject } | { ok: false; response: NextResponse }> {
  const auth = await authorizeApi(request, mode);
  if (!auth.ok) return auth;
  if (auth.actor !== "session") return { ok: false, response: jsonError(403, "Les propositions se gardent ou s'archivent depuis l'interface") };
  const { project } = await params;
  if (!isInnovationProject(project)) return { ok: false, response: jsonError(404, "Projet inconnu : dars ou le-dernier-soleil") };
  return { ok: true, project };
}

function invalid(error: z.ZodError) {
  return jsonError(422, "Demande invalide", error.issues.map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`));
}

export async function GET(request: Request, { params }: Ctx) {
  const guard = await sessionGuard(request, "read", params);
  if (!guard.ok) return guard.response;
  try {
    return NextResponse.json({ decisions: await decisions(guard.project) }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

/** Garde ou archive une proposition : { id, decision: "kept" | "dismissed", editionDate }. */
export async function POST(request: Request, { params }: Ctx) {
  const guard = await sessionGuard(request, "write", params);
  if (!guard.ok) return guard.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = DecideSchema.safeParse(body.data);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const base = await loadInnovations(guard.project);
    if (!base.file.items.some((i) => i.id === parsed.data.id)) return jsonError(404, "Fiche introuvable dans la base");
  } catch {
    return jsonError(503, "Base des innovations indisponible");
  }
  try {
    const saved = await decide(guard.project, parsed.data.id, parsed.data.decision, parsed.data.editionDate);
    return NextResponse.json(saved, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

/** Retire la décision : { id }. */
export async function DELETE(request: Request, { params }: Ctx) {
  const guard = await sessionGuard(request, "write", params);
  if (!guard.ok) return guard.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = UndecideSchema.safeParse(body.data);
  if (!parsed.success) return invalid(parsed.error);
  try {
    return (await undecide(guard.project, parsed.data.id)) ? NextResponse.json({ deleted: true }, { headers: noStore }) : jsonError(404, "Aucune décision pour cette fiche");
  } catch (error) {
    return dbFailure(error);
  }
}
