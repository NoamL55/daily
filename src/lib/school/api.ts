import "server-only";
import { NextResponse } from "next/server";
import { dbFailure } from "../api-db";
import { authorizeApi, jsonError } from "../auth/guard";
import type { Outcome } from "../grades/repo";

export const noStore = { "Cache-Control": "private, no-store" };

/** Données scolaires personnelles : session du propriétaire uniquement, jamais le jeton de publication. */
export async function ownerOnly(request: Request, mode: "read" | "write") {
  const auth = await authorizeApi(request, mode);
  if (!auth.ok) return auth.response;
  if (auth.actor !== "session") return jsonError(403, "Réservé à la session du propriétaire, depuis l'interface de DAILY");
  return null;
}

/** Traduit le résultat d'une opération du carnet de notes en réponse HTTP. */
export async function respond<T>(run: () => Promise<Outcome<T>>, status = 200) {
  try {
    const r = await run();
    if (!r.ok) return jsonError(r.status, r.error, r.details);
    return NextResponse.json(r.value, { status, headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}
