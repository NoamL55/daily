import { NextResponse } from "next/server";
import { z } from "zod";
import { dbFailure } from "@/lib/api-db";
import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { encryptionConfigured } from "@/lib/crypto";
import { ownerOnly } from "@/lib/notifications/api";
import { savePrimKey } from "@/lib/trips/load";

export const dynamic = "force-dynamic";
const Body = z.object({ key: z.string().trim().regex(/^[\w-]{16,200}$/, "Clé inattendue").nullable() });

/** Enregistre (ou retire avec null) la clé Île-de-France Mobilités, chiffrée. Elle n'est jamais relue par le navigateur. */
export async function PUT(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = Body.safeParse(body.data);
  if (!parsed.success) return jsonError(422, "Clé refusée : vérifie que tu l'as copiée en entier");
  if (!encryptionConfigured()) return jsonError(503, "Chiffrement non configuré sur le serveur");
  try {
    await savePrimKey(parsed.data.key);
    return NextResponse.json({ configured: parsed.data.key !== null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return dbFailure(error);
  }
}
