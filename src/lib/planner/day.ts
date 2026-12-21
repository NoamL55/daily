import "server-only";
import { entryOnDay, parisInstant } from "../../components/sections/agenda/shared";
import { listEditions, loadBriefing } from "../briefings";
import type { ScheduleEvent } from "../schema/briefing";
import { addDays } from "../time";
import type { AgendaEntry } from "./agenda";
import { composeDay, footballToEntries, sortEntries } from "./compose";
import type { DayType } from "./daytype";
import { dayTypesFromEntries, weekRhythm } from "./days";
import { loadAgenda, type AgendaLoad, type AgendaSync } from "./load";

/**
 * SOURCE COMMUNE d'une journée, utilisée par le planning, l'agenda (et à terme l'accueil).
 * Fusionne : cours MyGES, éléments du planificateur (rendez-vous, devoirs, congés, périodes…),
 * créneaux du briefing publié, journée par défaut (type de jour : férié, congé, école, travail, vacances, repos)
 * et, en option, les matchs du PSG. Dédoublonnage par identité stable (voir compose.ts).
 */
export type DayPlan = {
  date: string;
  day: DayType;
  entries: AgendaEntry[];
  /** "agenda" si MyGES ou le planificateur fournissent quelque chose ce jour, sinon "edition" (briefing), sinon "habitual". */
  origin: "agenda" | "edition" | "habitual";
  hasEdition: boolean;
};

export type DaysLoad = Omit<AgendaLoad, "entries"> & {
  days: DayPlan[];
  /** Toutes les entrées de la période, sans doublon (une entrée sur plusieurs jours n'apparaît qu'une fois). */
  entries: AgendaEntry[];
  rhythmErrors: string[];
  football: { enabled: boolean; error?: string };
};

/** Au-delà, les briefings les plus anciens de la période ne sont pas relus (vue Année). */
export const MAX_BRIEFINGS = 42;

/** Réglage serveur : matchs du PSG dans le planning et l'agenda (désactivé par défaut). */
export function footballInAgenda(): boolean {
  return /^(1|true|oui|yes|on)$/i.test(process.env.DAILY_AGENDA_FOOTBALL ?? "");
}

async function briefingSchedules(from: string, to: string): Promise<{ schedules: Map<string, ScheduleEvent[]>; editions: Set<string> }> {
  const editions = await listEditions().catch(() => [] as string[]);
  const inRange = editions.filter((d) => d >= from && d <= to).sort();
  const schedules = new Map<string, ScheduleEvent[]>();
  await Promise.all(
    inRange.slice(-MAX_BRIEFINGS).map(async (d) => {
      const r = await loadBriefing(d).catch(() => null);
      if (r?.ok && r.value.briefing.status !== "draft") schedules.set(d, r.value.briefing.schedule);
    }),
  );
  return { schedules, editions: new Set(inRange) };
}

async function footballEntries(from: string, to: string): Promise<{ entries: AgendaEntry[]; error?: string }> {
  if (process.env.DAILY_DISABLE_LIVE === "1") return { entries: [] };
  try {
    const { psgOverview } = await import("../football");
    const { next, last } = await psgOverview();
    const start = parisInstant(from).getTime();
    const end = parisInstant(addDays(to, 1)).getTime();
    const entries = footballToEntries([...last.value, ...next.value]).filter((e) => Date.parse(e.start!) >= start && Date.parse(e.start!) < end);
    return { entries, error: next.error ?? last.error };
  } catch (error) {
    return { entries: [], error: error instanceof Error ? error.message : "Fournisseur sportif indisponible" };
  }
}

/** Journées de [from, to] (AAAA-MM-JJ, inclus). */
export async function loadDays(from: string, to: string, options: { sync?: AgendaSync | boolean; football?: boolean } = {}): Promise<DaysLoad> {
  const withFootball = options.football ?? footballInAgenda();
  const [agenda, briefings, football] = await Promise.all([
    loadAgenda(parisInstant(from), parisInstant(addDays(to, 1)), { sync: options.sync }),
    briefingSchedules(from, to),
    withFootball ? footballEntries(from, to) : Promise.resolve({ entries: [] as AgendaEntry[], error: undefined }),
  ]);
  const base = agenda.databaseReady && !agenda.error ? agenda.entries : [];
  const types = dayTypesFromEntries(from, to, base);
  const all = [...base, ...football.entries];

  const days: DayPlan[] = [];
  const union = new Map<string, AgendaEntry>();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const day = types.get(d)!;
    const entries = composeDay(d, all.filter((e) => entryOnDay(e, d)), briefings.schedules.get(d) ?? null, day);
    for (const e of entries) if (!union.has(e.key)) union.set(e.key, e);
    const origin = entries.some((e) => e.source === "myges" || e.source === "manual") ? "agenda" : entries.some((e) => e.source === "briefing") ? "edition" : "habitual";
    days.push({ date: d, day, entries, origin, hasEdition: briefings.editions.has(d) });
  }

  return {
    ...agenda,
    entries: sortEntries([...union.values()]),
    days,
    rhythmErrors: weekRhythm().errors,
    football: { enabled: withFootball, error: football.error },
  };
}

/** Une seule journée (même calcul que loadDays). */
export async function loadDay(date: string, options: { sync?: AgendaSync | boolean; football?: boolean } = {}): Promise<DayPlan & Omit<DaysLoad, "days" | "entries">> {
  const r = await loadDays(date, date, options);
  const { days, entries: _all, ...rest } = r;
  void _all;
  return { ...rest, ...days[0] };
}
