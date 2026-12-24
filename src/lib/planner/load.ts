import "server-only";
import { after } from "next/server";
import { databaseConfigured } from "../db/client";
import { knownCampuses, storedCourses, syncIfStale, accountStatus, type AccountStatus } from "../myges/sync";
import { buildAgenda, type AgendaEntry } from "./agenda";
import { paintCampuses } from "./campus";
import { listItems } from "./repo";
import { listEditions, loadBriefing } from "../briefings";
import type { CourseSummary } from "../schema/briefing";
import { listCourseNotes, notesAsSummaries } from "../school/notes";
import { attachSummaries } from "./summaries";

export type AgendaLoad = {
  entries: AgendaEntry[];
  myges: Awaited<ReturnType<typeof accountStatus>> | null;
  databaseReady: boolean;
  error?: string;
  /** Vrai si une synchro MyGES a été lancée en arrière-plan : les données affichées seront rafraîchies. */
  syncPending?: boolean;
};

/**
 * Mode de synchronisation MyGES :
 * - "background" (défaut) : on lit la base tout de suite, la synchro part après l'envoi de la réponse si elle a plus de 2 h ;
 * - "blocking" : on attend la synchro avant de lire (cas explicites) ;
 * - false : aucune synchro.
 */
export type AgendaSync = "background" | "blocking" | false;

export const SYNC_MAX_AGE_MINUTES = 120;

/** Vrai si MyGES est connecté et que la dernière synchro a plus de `maxAgeMinutes` (ou n'a jamais eu lieu). */
export function syncIsStale(status: AccountStatus | null, maxAgeMinutes = SYNC_MAX_AGE_MINUTES, now = Date.now()): boolean {
  if (!status || status.status !== "connected") return false;
  return !status.lastSyncAt || now - Date.parse(status.lastSyncAt) >= maxAgeMinutes * 60_000;
}

// Une seule synchro à la fois par processus, même si plusieurs rendus la demandent.
let inflight: Promise<unknown> | null = null;

function runSync(maxAgeMinutes: number) {
  if (!inflight) {
    inflight = syncIfStale(maxAgeMinutes)
      .catch(() => null)
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/**
 * Programme la synchro MyGES APRÈS l'envoi de la réponse (`after` de next/server), si elle est périmée.
 * Hors d'une requête (script, test), elle part simplement sans être attendue.
 * Renvoie vrai si une synchro est lancée ou déjà en cours.
 */
export function scheduleMygesSync(status: AccountStatus | null, maxAgeMinutes = SYNC_MAX_AGE_MINUTES): boolean {
  if (!syncIsStale(status, maxAgeMinutes)) return inflight !== null;
  try {
    after(() => runSync(maxAgeMinutes));
  } catch {
    void runSync(maxAgeMinutes);
  }
  return true;
}

/** Agenda d'une période : lecture immédiate de la base (cours MyGES et éléments manuels), synchro MyGES en arrière-plan par défaut. */
export async function loadAgenda(from: Date, to: Date, options: { sync?: AgendaSync | boolean } = {}): Promise<AgendaLoad> {
  if (!databaseConfigured()) return { entries: [], myges: null, databaseReady: false };
  const mode: AgendaSync = options.sync === undefined || options.sync === true ? "background" : options.sync;
  try {
    if (mode === "blocking") await syncIfStale(SYNC_MAX_AGE_MINUTES).catch(() => null);
    const [courses, items, myges, campuses] = await Promise.all([storedCourses(from, to), listItems(from, to, { includeUndated: false }), accountStatus(), knownCampuses().catch(() => [])]);
    const syncPending = mode === "background" ? scheduleMygesSync(myges) : false;
    const [published, own] = await Promise.all([courseSummariesBetween(from, to).catch(() => [] as CourseSummary[]), listCourseNotes(from, to).catch(() => [])]);
    const summaries = [...notesAsSummaries(own), ...published];
    return { entries: attachSummaries(paintCampuses(buildAgenda(courses, items, from, to), campuses), summaries), myges, databaseReady: true, syncPending };
  } catch (error) {
    return { entries: [], myges: null, databaseReady: true, error: error instanceof Error ? error.message : "Agenda indisponible" };
  }
}

const parisDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });

/**
 * Résumés de cours publiés dans les éditions qui couvrent la période (et les 3 jours suivants,
 * un résumé pouvant arriver dans l'édition du lendemain). 14 éditions relues au plus.
 */
async function courseSummariesBetween(from: Date, to: Date): Promise<CourseSummary[]> {
  const start = parisDate.format(from);
  const end = parisDate.format(new Date(to.getTime() + 3 * 86400_000));
  const editions = (await listEditions()).filter((d) => d >= start && d <= end).slice(0, 14);
  const out: CourseSummary[] = [];
  for (const d of editions) {
    const r = await loadBriefing(d).catch(() => null);
    if (r?.ok) out.push(...r.value.briefing.courseSummaries);
  }
  return out;
}
