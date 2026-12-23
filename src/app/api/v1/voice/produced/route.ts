import { jsonError } from "@/lib/auth/guard";
import { ownerOnly } from "@/lib/notifications/api";
import { getStore } from "@/lib/store";
import { soundResponse } from "@/lib/voice/respond";

export const dynamic = "force-dynamic";

/** Son préproduit d'une édition (dépôt privé), réservé au propriétaire. */
export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const name = params.get("fichier") ?? "";
  if (name === "manifest.json") return jsonError(400, "Fichier son attendu");
  const data = await getStore().readAudio(params.get("date") ?? "", name).catch(() => null);
  return data ? soundResponse(request, data, name.endsWith(".m4a") ? "audio/mp4" : "audio/mpeg") : jsonError(404, "Enregistrement introuvable");
}
