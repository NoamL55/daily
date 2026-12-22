import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { authorizeApi, jsonError, readJsonBody } from "@/lib/auth/guard";
import { deleteItem, restoreItem, updateItem } from "@/lib/planner/repo";
import { pokeSoon } from "@/lib/notifications/loop";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
const noStore = { "Cache-Control": "private, no-store" };

async function sessionWrite(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  if (auth.actor !== "session") return jsonError(403, "Les tâches se gèrent depuis l'interface");
  return null;
}

export async function PATCH(request: Request, { params }: Ctx) {
  const denied = await sessionWrite(request);
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  try {
    const r = await updateItem((await params).id, body.data);
    if (r === null) return jsonError(404, "Élément introuvable");
    if (!r.ok) return jsonError(422, "Modification refusée", r.errors);
    pokeSoon();
    return NextResponse.json(r.item, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const denied = await sessionWrite(request);
  if (denied) return denied;
  try {
    const done = await deleteItem((await params).id);
    if (done) pokeSoon();
    return done ? NextResponse.json({ deleted: true }, { headers: noStore }) : jsonError(404, "Élément introuvable");
  } catch (error) {
    return dbFailure(error);
  }
}

/** Annuler une suppression. */
export async function POST(request: Request, { params }: Ctx) {
  const denied = await sessionWrite(request);
  if (denied) return denied;
  try {
    const done = await restoreItem((await params).id);
    if (done) pokeSoon();
    return done ? NextResponse.json({ restored: true }, { headers: noStore }) : jsonError(404, "Élément introuvable");
  } catch (error) {
    return dbFailure(error);
  }
}
