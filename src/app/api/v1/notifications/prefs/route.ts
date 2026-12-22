import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { ownerOnly } from "@/lib/notifications/api";
import { pokeSoon } from "@/lib/notifications/loop";
import { getPrefs, savePrefs } from "@/lib/notifications/store";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  try {
    return NextResponse.json(await getPrefs(), { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

export async function PUT(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  try {
    const r = await savePrefs(body.data);
    if (!r.ok) return jsonError(422, "Réglages refusés", r.errors);
    pokeSoon();
    return NextResponse.json(r.prefs, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}
