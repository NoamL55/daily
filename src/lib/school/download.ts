import "server-only";
import { MygesError, apiGetBinary, type MygesAnnualProject } from "../myges/client";
import { currentToken, storedData, type CourseFilesPayload } from "../myges/sync";
import { MAX_FILE_BYTES, SAFE_ID, contentDisposition, mimeOf, nameFromDisposition, safeFileName, type FileKind } from "./files";

export type DownloadFailure = { ok: false; status: number; error: string; details?: string[] };
export type DownloadTarget = { path: string; knownName: string | null };

/** Chemin MyGES et nom connu (métadonnées synchronisées) d'un fichier demandé. */
export async function resolveTarget(kind: string, ids: string[]): Promise<DownloadTarget | DownloadFailure> {
  if (!ids.every((id) => SAFE_ID.test(id))) return { ok: false, status: 400, error: "Identifiant de fichier invalide" };
  if (kind === "cours") {
    if (ids.length !== 2) return { ok: false, status: 400, error: "Lien attendu : /cours/{cours}/{support}" };
    const [rcId, fileId] = ids;
    const files = (await storedData<CourseFilesPayload>("course-files"))?.data.byCourse[rcId]?.files ?? [];
    return { path: `/me/${rcId}/files/${fileId}`, knownName: files.find((f) => f.id === fileId)?.name ?? null };
  }
  if (kind === "projet") {
    if (ids.length !== 1) return { ok: false, status: 400, error: "Lien attendu : /projet/{fichier}" };
    const projects = (await storedData<MygesAnnualProject[]>("annual-projects"))?.data ?? [];
    const file = projects.flatMap((p) => p.files).find((f) => f.id === ids[0]);
    return { path: `/me/projectFiles/${ids[0]}`, knownName: file?.name ?? null };
  }
  return { ok: false, status: 404, error: "Type de fichier inconnu (cours ou projet)" };
}

/** Coupe le flux s'il dépasse la taille maximale (cas d'un amont sans Content-Length). */
function capped(body: ReadableStream<Uint8Array>, max: number): ReadableStream<Uint8Array> {
  let total = 0;
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        total += chunk.byteLength;
        if (total > max) controller.error(new Error("Fichier trop volumineux"));
        else controller.enqueue(chunk);
      },
    }),
  );
}

/**
 * Relaie un fichier MyGES en flux : rien n'est écrit côté serveur.
 * Erreurs : jeton expiré : 401 avec message de reconnexion ; introuvable : 404 ; trop gros : 413.
 */
export async function relayMygesFile(kind: FileKind | string, ids: string[], fetchImpl?: typeof fetch): Promise<Response | DownloadFailure> {
  const target = await resolveTarget(kind, ids);
  if ("ok" in target) return target;
  try {
    const token = await currentToken();
    const upstream = await apiGetBinary(token, target.path, fetchImpl);
    const length = Number(upstream.headers.get("content-length"));
    if (Number.isFinite(length) && length > MAX_FILE_BYTES) {
      await upstream.body?.cancel().catch(() => undefined);
      return { ok: false, status: 413, error: "Fichier trop volumineux (200 Mo au plus) : télécharge-le directement sur MyGES" };
    }
    if (!upstream.body) return { ok: false, status: 502, error: "Fichier vide renvoyé par MyGES" };
    const name = safeFileName(target.knownName ?? nameFromDisposition(upstream.headers.get("content-disposition")) ?? `${kind}-${ids.join("-")}`);
    const headers = new Headers({
      "Content-Type": mimeOf(name),
      "Content-Disposition": contentDisposition(name),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (Number.isFinite(length) && length > 0) headers.set("Content-Length", String(length));
    return new Response(capped(upstream.body, MAX_FILE_BYTES), { status: 200, headers });
  } catch (error) {
    if (error instanceof MygesError) {
      if (error.kind === "expired") return { ok: false, status: 401, error: "Session MyGES expirée : reconnecte MyGES dans les réglages puis relance le téléchargement", details: ["/reglages/integrations/myges"] };
      if (error.kind === "credentials") return { ok: false, status: 403, error: "MyGES refuse l'accès à ce fichier" };
      if (error.kind === "unavailable") return { ok: false, status: 503, error: error.message };
      return { ok: false, status: 404, error: error.message };
    }
    throw error;
  }
}
