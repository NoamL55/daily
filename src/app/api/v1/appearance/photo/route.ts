import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { MAX_PHOTO, deletePhoto, isJpeg, loadPhoto, savePhoto } from "@/lib/appearance-store";
import { jsonError } from "@/lib/auth/guard";
import { ownerOnly } from "@/lib/notifications/api";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  try {
    const photo = await loadPhoto();
    if (!photo) return jsonError(404, "Aucune photo partagée");
    return new NextResponse(new Uint8Array(photo), { headers: { ...noStore, "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    return dbFailure(error);
  }
}

export async function PUT(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  if (Number(request.headers.get("content-length")) > MAX_PHOTO) return jsonError(413, "Photo trop lourde");
  const photo = Buffer.from(await request.arrayBuffer());
  if (photo.length > MAX_PHOTO) return jsonError(413, "Photo trop lourde");
  if (!isJpeg(photo)) return jsonError(422, "Photo JPEG attendue");
  try {
    return NextResponse.json({ id: await savePhoto(photo) }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

export async function DELETE(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  try {
    await deletePhoto();
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}
