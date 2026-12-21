import "server-only";
import { jsonError } from "./auth/guard";
import { DatabaseUnavailable } from "./db/client";

export function dbFailure(error: unknown) {
  if (error instanceof DatabaseUnavailable) return jsonError(503, error.message);
  return jsonError(500, "Erreur interne");
}

export function parseRange(url: string, defaultDays = 7): { from: Date; to: Date } | null {
  const p = new URL(url).searchParams;
  const from = p.get("from") ? new Date(p.get("from")!) : new Date(new Date().toISOString().slice(0, 10));
  const to = p.get("to") ? new Date(p.get("to")!) : new Date(from.getTime() + defaultDays * 86400_000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from || to.getTime() - from.getTime() > 400 * 86400_000) return null;
  return { from, to };
}
