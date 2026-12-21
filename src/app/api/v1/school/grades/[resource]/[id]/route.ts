import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { deleteBlock, deleteEntry, deleteSubject, updateBlock, updateEntry, updateSubject, type Outcome } from "@/lib/grades/repo";
import { ownerOnly, respond } from "@/lib/school/api";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ resource: string; id: string }> };

type Resource = "blocs" | "matieres" | "notes";
const UPDATE: Record<Resource, (id: string, patch: unknown) => Promise<Outcome<unknown>>> = { blocs: updateBlock, matieres: updateSubject, notes: updateEntry };
const DELETE_: Record<Resource, (id: string) => Promise<Outcome<unknown>>> = { blocs: deleteBlock, matieres: deleteSubject, notes: deleteEntry };

export async function PATCH(request: Request, { params }: Ctx) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const { resource, id } = await params;
  if (!(resource in UPDATE)) return jsonError(404, "Ressource inconnue (blocs, matieres ou notes)");
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return respond(() => UPDATE[resource as Resource](id, body.data));
}

export async function DELETE(request: Request, { params }: Ctx) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const { resource, id } = await params;
  if (!(resource in DELETE_)) return jsonError(404, "Ressource inconnue (blocs, matieres ou notes)");
  return respond(() => DELETE_[resource as Resource](id));
}
