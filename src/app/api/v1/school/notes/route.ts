import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { ownerOnly } from "@/lib/notifications/api";
import { deleteCourseNote, saveCourseNote } from "@/lib/school/notes";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };

export async function PUT(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  try {
    const r = await saveCourseNote(body.data);
    return r.ok ? NextResponse.json(r.note, { headers: noStore }) : jsonError(r.status, r.errors[0], r.errors);
  } catch (error) {
    return dbFailure(error);
  }
}

export async function DELETE(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  try {
    return (await deleteCourseNote(id)) ? NextResponse.json({ ok: true }, { headers: noStore }) : jsonError(404, "Résumé introuvable");
  } catch (error) {
    return dbFailure(error);
  }
}
