import { NextResponse } from "next/server";
import { z } from "zod";
import { dbFailure } from "@/lib/api-db";
import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { ownerOnly } from "@/lib/notifications/api";
import { markReceived } from "@/lib/notifications/store";

export const dynamic = "force-dynamic";

/** Accusé de réception envoyé par le service worker de l'appareil. */
export async function POST(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = z.object({ id: z.uuid(), device: z.uuid() }).safeParse(body.data);
  if (!parsed.success) return jsonError(422, "Demande invalide");
  try {
    return (await markReceived(parsed.data.id, parsed.data.device)) ? NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } }) : jsonError(404, "Envoi inconnu");
  } catch (error) {
    return dbFailure(error);
  }
}
