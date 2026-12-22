import "server-only";
import { authorizeApi, jsonError } from "@/lib/auth/guard";

/** Les notifications ne se gèrent que depuis l'interface : le jeton de publication n'y a aucun accès. */
export async function ownerOnly(request: Request, mode: "read" | "write") {
  const auth = await authorizeApi(request, mode);
  if (!auth.ok) return auth.response;
  return auth.actor === "session" ? null : jsonError(403, "Réservé à l'interface");
}
