import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { createBlock, createEntry, createSubject, type Outcome } from "@/lib/grades/repo";
import { ownerOnly, respond } from "@/lib/school/api";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ resource: string }> };

const CREATE: Record<"blocs" | "matieres" | "notes", (input: unknown) => Promise<Outcome<unknown>>> = { blocs: createBlock, matieres: createSubject, notes: createEntry };

/** Création : /blocs, /matieres ou /notes (note toujours « manuelle »). */
export async function POST(request: Request, { params }: Ctx) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const { resource } = await params;
  if (!(resource in CREATE)) return jsonError(404, "Ressource inconnue (blocs, matieres ou notes)");
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return respond(() => CREATE[resource as keyof typeof CREATE](body.data), 201);
}
