import "server-only";
import { jsonError } from "./auth/guard";
import { StoreError } from "./store";

/** Traduit une erreur de stockage en réponse HTTP explicite (jamais de succès simulé). */
export function storeFailure(error: unknown) {
  if (error instanceof StoreError) {
    const status = error.code === "unauthorized" ? 502 : error.code === "conflict" ? 409 : error.code === "invalid" ? 400 : 503;
    return jsonError(status, error.message, error.code === "unauthorized" ? ["Le jeton GitHub du site a expiré ou a été révoqué : voir DEPLOYMENT.md, section Reconnexion"] : undefined);
  }
  return jsonError(500, "Erreur interne");
}
