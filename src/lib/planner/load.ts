import "server-only";
import { databaseConfigured } from "../db/client";
import { storedCourses, syncIfStale, accountStatus } from "../myges/sync";
import { buildAgenda, type AgendaEntry } from "./agenda";
import { listItems } from "./repo";

export type AgendaLoad = { entries: AgendaEntry[]; myges: Awaited<ReturnType<typeof accountStatus>> | null; databaseReady: boolean; error?: string };

/** Agenda d'une période : synchro MyGES si elle date de plus de 2 h, puis fusion avec les éléments manuels. */
export async function loadAgenda(from: Date, to: Date, options: { sync?: boolean } = {}): Promise<AgendaLoad> {
  if (!databaseConfigured()) return { entries: [], myges: null, databaseReady: false };
  try {
    if (options.sync !== false) await syncIfStale(120).catch(() => null);
    const [courses, items, myges] = await Promise.all([storedCourses(from, to), listItems(from, to, { includeUndated: false }), accountStatus()]);
    return { entries: buildAgenda(courses, items, from, to), myges, databaseReady: true };
  } catch (error) {
    return { entries: [], myges: null, databaseReady: true, error: error instanceof Error ? error.message : "Agenda indisponible" };
  }
}
