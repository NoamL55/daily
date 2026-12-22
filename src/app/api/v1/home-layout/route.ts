import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { HomeLayoutSchema } from "@/lib/home-layout";
import { resetHomeLayout, saveHomeLayout } from "@/lib/home-layout-store";
import { ownerOnly } from "@/lib/notifications/api";

export const dynamic = "force-dynamic";
const ok = () => NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });

export async function PUT(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = HomeLayoutSchema.safeParse(body.data);
  if (!parsed.success) return jsonError(422, "Accueil refusé", parsed.error.issues.map((i) => i.message));
  try {
    await saveHomeLayout(parsed.data);
    return ok();
  } catch (error) {
    return dbFailure(error);
  }
}

/** Retour à la mise en page d'origine. */
export async function DELETE(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  try {
    await resetHomeLayout();
    return ok();
  } catch (error) {
    return dbFailure(error);
  }
}
