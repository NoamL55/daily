import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { compactProfile } from "@/lib/memory-store";
import { ownerOnly } from "@/lib/notifications/api";

export const dynamic = "force-dynamic";

/** Version courte de la mémoire, à coller dans une tâche ChatGPT. Réservée au propriétaire connecté. */
export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  try {
    return NextResponse.json({ texte: await compactProfile() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return dbFailure(error);
  }
}
