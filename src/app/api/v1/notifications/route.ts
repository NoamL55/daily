import { NextResponse } from "next/server";
import { z } from "zod";
import { dbFailure } from "@/lib/api-db";
import { jsonError, readJsonBody } from "@/lib/auth/guard";
import { ownerOnly } from "@/lib/notifications/api";
import { listNotifications, markRead, removeNotifications, unreadCount } from "@/lib/notifications/store";
import { CATEGORIES, type Category } from "@/lib/notifications/types";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };
const ids = z.array(z.uuid()).min(1).max(200);

/** Historique du centre ; `?compteur=1` ne renvoie que le nombre de non lues. */
export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  const p = new URL(request.url).searchParams;
  const category = p.get("categorie");
  if (category && !CATEGORIES.includes(category as Category)) return jsonError(400, "Catégorie inconnue");
  const before = p.get("avant");
  if (before && Number.isNaN(Date.parse(before))) return jsonError(400, "Date invalide");
  try {
    const unread = await unreadCount();
    if (p.get("compteur")) return NextResponse.json({ unread }, { headers: noStore });
    return NextResponse.json({ unread, notifications: await listNotifications({ category: category as Category | null, before }) }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

/** { ids | null (toutes), read } */
export async function PATCH(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = z.object({ ids: ids.nullable(), read: z.boolean() }).safeParse(body.data);
  if (!parsed.success) return jsonError(422, "Demande invalide");
  try {
    await markRead(parsed.data.ids, parsed.data.read);
    return NextResponse.json({ unread: await unreadCount() }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}

export async function DELETE(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = z.object({ ids }).safeParse(body.data);
  if (!parsed.success) return jsonError(422, "Demande invalide");
  try {
    await removeNotifications(parsed.data.ids);
    return NextResponse.json({ unread: await unreadCount() }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}
