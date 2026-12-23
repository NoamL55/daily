import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { cleanPatch } from "@/lib/appearance-sync";
import { loadShared, saveShared } from "@/lib/appearance-store";
import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { ownerOnly } from "@/lib/notifications/api";

export const dynamic = "force-dynamic";
const current = async () => NextResponse.json(await loadShared(), { headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  try {
    return await current();
  } catch (error) {
    return dbFailure(error);
  }
}

/** Enregistre les seuls réglages envoyés et renvoie l'apparence commune. */
export async function PUT(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const patch = cleanPatch(body.data);
  if (!patch) return jsonError(422, "Aucun réglage d'apparence valide");
  try {
    await saveShared(patch);
    return await current();
  } catch (error) {
    return dbFailure(error);
  }
}
