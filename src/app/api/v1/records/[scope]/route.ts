import { after, NextResponse } from "next/server";
import { z } from "zod";
import { dbFailure } from "@/lib/api-db";
import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { databaseConfigured } from "@/lib/db/client";
import { ownerOnly } from "@/lib/notifications/api";
import { SCOPES, type Scope } from "@/lib/records";
import { syncMemoryCopy } from "@/lib/memory-store";
import { findSecrets } from "@/lib/schema/validate";
import { itemHistory, readRecords, writeRecords } from "@/lib/records-store";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
type Ctx = { params: Promise<{ scope: string }> };
async function scopeOf(params: Ctx["params"]): Promise<Scope | null> {
  const { scope } = await params;
  return SCOPES.find((s) => s === scope) ?? null;
}

const ChangesSchema = z.object({ changes: z.array(z.object({ key: z.string().min(1).max(260), value: z.unknown(), at: z.string().max(40) })).min(1).max(600) });

/** Données partagées d'un domaine ; `?historique=<fiche>` renvoie les choix successifs de cette fiche. */
export async function GET(request: Request, { params }: Ctx) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  const scope = await scopeOf(params);
  if (!scope) return jsonError(404, "Domaine inconnu");
  if (!databaseConfigured()) return NextResponse.json({ available: false, records: {} }, { headers });
  try {
    const item = new URL(request.url).searchParams.get("historique");
    if (item) return NextResponse.json({ history: await itemHistory(scope, item.slice(0, 120)) }, { headers });
    return NextResponse.json({ available: true, records: await readRecords(scope) }, { headers });
  } catch (error) {
    return dbFailure(error);
  }
}

export async function PUT(request: Request, { params }: Ctx) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const scope = await scopeOf(params);
  if (!scope) return jsonError(404, "Domaine inconnu");
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = ChangesSchema.safeParse(body.data);
  if (!parsed.success) return jsonError(422, "Changements invalides");
  if (scope === "memoire" && findSecrets(JSON.stringify(parsed.data.changes)).length) return jsonError(422, "Ce texte ressemble à un mot de passe ou à un jeton : il n'a rien à faire dans ta mémoire");
  try {
    const written = await writeRecords(scope, parsed.data.changes);
    if (scope !== "favorites") after(() => syncMemoryCopy().catch(() => {})); // nouvel essai au changement suivant
    return NextResponse.json({ available: true, ...written }, { headers });
  } catch (error) {
    return dbFailure(error);
  }
}
