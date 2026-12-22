import "server-only";
import { loadAgenda } from "./planner/load";
import { loadDayTypes } from "./planner/days";
import { listOpenTasks } from "./planner/repo";
import { parisInstant } from "./notifications/policy";
import { readProfile } from "./profile";
import { addDays, formatTime, todayParis } from "./time";
import { loadPlan } from "./trips/load";
import type { DayPlan } from "./trips/plan";

/**
 * Contexte personnel minimal pour rédiger le briefing. Volontairement absents : notes, absences, mails,
 * adresses, stations du trajet, identifiants et jetons. Chaque source indique sa fraîcheur ou son absence.
 */
const trip = (p: DayPlan) => ({
  date: p.date,
  type: p.dayLabel,
  statut: p.status,
  activite: p.title,
  debut: p.start && formatTime(p.start),
  fin: p.end && formatTime(p.end),
  confirme: p.confirmed,
  reveilConseille: p.wakeAt && formatTime(p.wakeAt),
  departConseille: p.leaveAt && formatTime(p.leaveAt),
  estimation: true,
  message: p.message,
});

export async function buildContext(now = new Date(), options: { profile?: boolean } = {}) {
  const today = todayParis(now);
  const end = addDays(today, 7);
  const [agenda, types, tasks, plans, profile] = await Promise.all([
    loadAgenda(parisInstant(today, "00:00"), parisInstant(end, "00:00"), { sync: false }).catch(() => null),
    loadDayTypes(today, addDays(today, 6)),
    listOpenTasks().catch(() => null),
    Promise.all([loadPlan(today, now), loadPlan(addDays(today, 1), now)]).catch(() => null),
    options.profile === false ? null : readProfile().catch(() => ({ status: "error" as const, content: null })),
  ]);
  const ready = Boolean(agenda?.databaseReady && !agenda.error);
  return {
    version: 1,
    genereLe: now.toISOString(),
    fuseau: "Europe/Paris",
    ...(profile ? { profil: profile } : {}),
    fraicheur: { agenda: ready ? "ok" : "indisponible", taches: tasks ? "ok" : "indisponible", myges: agenda?.myges ? { statut: agenda.myges.status, derniereSynchro: agenda.myges.lastSyncAt } : null },
    jours: [...types.values()].map((d) => ({ date: d.date, type: d.kind, libelle: d.label, presume: d.presumed ?? false, alerte: d.conflict ?? null })),
    trajets: plans?.map(trip) ?? null,
    evenements: ready ? agenda!.entries.map((e) => ({ titre: e.title, source: e.source, categorie: e.category, debut: e.start, fin: e.end, echeance: e.due, salle: e.location ?? null, statut: e.status ?? null, changements: e.changes ?? [] })) : null,
    taches: tasks?.map((t) => ({ titre: t.title, type: t.kind, echeance: t.dueAt, priorite: t.priority, dureeMinutes: t.estimateMinutes })) ?? null,
  };
}
