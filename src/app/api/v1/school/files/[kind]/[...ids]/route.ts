import { dbFailure } from "@/lib/api-db";
import { jsonError } from "@/lib/auth/guard";
import { rateLimit } from "@/lib/auth/ratelimit";
import { ownerOnly } from "@/lib/school/api";
import { relayMygesFile } from "@/lib/school/download";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
type Ctx = { params: Promise<{ kind: string; ids: string[] }> };

/**
 * Téléchargement d'un support de cours (/cours/{cours}/{support}) ou d'un fichier de projet
 * (/projet/{fichier}) : relayé en flux depuis MyGES, jamais copié côté serveur.
 */
export async function GET(request: Request, { params }: Ctx) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  const limit = rateLimit("school-download", 60, 10 * 60_000);
  if (!limit.allowed) return jsonError(429, "Trop de téléchargements d'affilée : réessaie dans un moment", undefined, { "Retry-After": String(limit.retryAfter) });
  const { kind, ids } = await params;
  try {
    const r = await relayMygesFile(kind, ids);
    if (r instanceof Response) return r;
    return jsonError(r.status, r.error, r.details);
  } catch (error) {
    return dbFailure(error);
  }
}
