import { rideMinutes, directionTerminus, servesLeg } from "../commute";
import { LINE8 } from "../line8";
import type { AgendaEntry } from "../planner/agenda";
import type { DayType } from "../planner/daytype";
import { formatTime } from "../time";
import type { TripPlace, TripSettings } from "./settings";

/**
 * Calculs purs : durée d'un trajet, heure de départ, réveil conseillé, arrivée en partant maintenant.
 * Tout est calculé sur des instants réels (jamais des heures murales), donc juste les nuits de changement d'heure.
 * Une donnée manquante donne un résultat « incomplet » qui la nomme ; rien n'est supposé.
 */
const MIN = 60_000;
const minus = (d: Date, m: number) => new Date(d.getTime() - m * MIN);
const plus = (d: Date, m: number) => new Date(d.getTime() + m * MIN);

export type Route = { id: string; label: string; from: TripPlace; to: TripPlace };

export function routes(s: TripSettings): Route[] {
  return [
    { id: "domicile-travail", label: "Maison → travail", from: { ...s.home, total: null }, to: s.work },
    { id: "travail-domicile", label: "Travail → maison", from: s.work, to: { ...s.home, total: null } },
    { id: "domicile-ecole", label: "Maison → école", from: { ...s.home, total: null }, to: s.school },
    { id: "ecole-domicile", label: "École → maison", from: s.school, to: { ...s.home, total: null } },
    ...s.custom.map((c) => ({ id: c.id, label: c.label, from: { ...c.from, total: null }, to: c.to })),
  ];
}

export type RouteTime = {
  /** Porte à porte, hors attente et hors marge. */
  minutes: number;
  /** Du départ jusqu'au quai ; null si la durée est donnée d'un bloc. */
  toPlatform: number | null;
  ride: number | null;
  after: number | null;
  leg: { from: string; to: string; fromIndex: number; toIndex: number; terminus: string; stops: number } | null;
};

/** Durée d'un trajet, ou la liste de ce qu'il manque pour la calculer. */
export function routeTime(r: Route, s: Pick<TripSettings, "access" | "minutesPerStop">): RouteTime | { missing: string[] } {
  const total = r.to.total ?? r.from.total ?? null;
  if (total !== null) return { minutes: total, toPlatform: null, ride: null, after: null, leg: null };
  const missing: string[] = [];
  if (!r.from.station) missing.push("station de départ");
  if (!r.to.station) missing.push("station d'arrivée");
  if (r.from.walk === null) missing.push("marche jusqu'à la station de départ");
  if (r.to.walk === null) missing.push("marche depuis la station d'arrivée");
  if (missing.length) return { missing };
  const a = LINE8.indexOf(r.from.station!);
  const b = LINE8.indexOf(r.to.station!);
  if (a === b) return { missing: ["deux stations différentes"] };
  const ride = rideMinutes(Math.abs(b - a), s.minutesPerStop);
  const toPlatform = r.from.walk! + s.access;
  return { minutes: toPlatform + ride + r.to.walk!, toPlatform, ride, after: r.to.walk!, leg: { from: LINE8[a], to: LINE8[b], fromIndex: a, toIndex: b, terminus: directionTerminus(a, b), stops: Math.abs(b - a) } };
}

/** Effet d'une perturbation confirmée : retard ajouté, ou trajet bloqué (aucune heure fiable). */
export type Impact = { kind: "none" | "partial" | "blocking"; extra: number; text: string | null };
export const NO_IMPACT: Impact = { kind: "none", extra: 0, text: null };

export type DayPlan = {
  date: string;
  dayLabel: string;
  /** free : rien d'imposé ; unknown : horaires non connus ; incomplete : réglage manquant ; ready : heures calculées. */
  status: "free" | "unknown" | "incomplete" | "ready";
  destination: "work" | "school" | "remote" | null;
  title: string | null;
  start: string | null;
  end: string | null;
  /** Vrai si l'horaire vient de MyGES, de l'agenda ou d'un briefing confirmé, et pas de l'habitude. */
  confirmed: boolean;
  leaveAt: string | null;
  trainAt: string | null;
  wakeAt: string | null;
  bedAt: string | null;
  /** Retour : départ à la fin de la journée, arrivée à la maison hors attente. */
  homeAt: string | null;
  prep: number;
  appointments: Array<{ title: string; start: string }>;
  impact: Impact;
  missing: string[];
  message: string;
};

const FREE = "Pas de réveil imposé. Profite de ton repos.";
const isRemote = (e: AgendaEntry) => /distan|remote|en ligne|visio/i.test(`${e.modality ?? ""} ${e.location ?? ""}`);

export function planDay(input: { date: string; day: DayType; entries: AgendaEntry[]; settings: TripSettings; at: (hhmm: string) => Date; impact?: Impact; rest?: Array<{ start: string; end: string }> }): DayPlan {
  const { date, day, settings: s, at } = input;
  const impact = input.impact ?? NO_IMPACT;
  const prep = s.prep[s.prep.mode];
  const timed = input.entries.filter((e) => e.start && !e.allDay && e.status !== "cancelled" && e.status !== "done").sort((a, b) => Date.parse(a.start!) - Date.parse(b.start!));
  const appointments = timed.filter((e) => e.category === "appointment").map((e) => ({ title: e.title, start: e.start! }));
  const base: DayPlan = { date, dayLabel: day.label, status: "free", destination: null, title: null, start: null, end: null, confirmed: false, leaveAt: null, trainAt: null, wakeAt: null, bedAt: null, homeAt: null, prep, appointments, impact, missing: [], message: FREE };
  const withAppointments = (p: DayPlan): DayPlan => (appointments.length && p.status === "free" ? { ...p, message: `Rendez-vous à ${formatTime(appointments[0].start)} : ${appointments[0].title}. Aucun réveil calculé pour ce déplacement.` } : p);
  if (day.kind === "vacation" && day.reasons.includes("à confirmer avec ton école")) return withAppointments({ ...base, message: "Pas d'école prévue d'après le calendrier officiel, à confirmer avec la tienne. Aucun réveil imposé." });
  if (day.kind !== "work" && day.kind !== "school") return withAppointments(base);

  const wanted = timed.filter((e) => e.category === day.kind && e.kind !== "work-task");
  const real = wanted.filter((e) => e.source !== "default" && e.confirmation !== "assumed");
  let start: Date | null = null;
  let end: Date | null = null;
  let title = day.kind === "work" ? "Travail" : "École";
  let destination: DayPlan["destination"] = day.kind;
  if (real.length) {
    const onSite = real.filter((e) => !isRemote(e));
    const kept = onSite.length ? onSite : real;
    if (!onSite.length) destination = "remote";
    start = new Date(kept[0].start!);
    end = new Date(Math.max(...kept.map((e) => Date.parse(e.end ?? e.start!))));
    title = kept[0].title;
  } else if (day.kind === "work") {
    // Horaires réglés dans DAILY, sinon ceux du planning habituel.
    start = s.workStart ? at(s.workStart) : wanted[0]?.start ? new Date(wanted[0].start) : null;
    end = s.workEnd ? at(s.workEnd) : wanted[0]?.end ? new Date(wanted[0].end) : null;
  }
  const known = { ...base, destination, title, start: start?.toISOString() ?? null, end: end?.toISOString() ?? null, confirmed: real.length > 0 };
  if (!start) return { ...known, status: "unknown", message: day.kind === "school" ? "École, horaires pas encore publiés par MyGES : aucun réveil calculé." : "Horaire de travail non réglé : aucun réveil calculé." };

  const ready = (leave: Date | null, train: Date | null, home: Date | null): DayPlan => {
    const wake = minus(leave ?? start!, prep);
    // Un réveil qui tomberait pendant Chabbat ou une fête n'est jamais conseillé.
    if (input.rest?.some((w) => wake.getTime() >= Date.parse(w.start) && wake.getTime() < Date.parse(w.end))) return { ...known, status: "free", message: FREE };
    return { ...known, status: "ready", leaveAt: leave?.toISOString() ?? null, trainAt: train?.toISOString() ?? null, wakeAt: wake.toISOString(), bedAt: minus(wake, s.sleepHours * 60).toISOString(), homeAt: home?.toISOString() ?? null, message: leave ? `Réveil conseillé à ${formatTime(wake)}, départ à ${formatTime(leave)}.` : `À distance : réveil conseillé à ${formatTime(wake)}.` };
  };
  if (destination === "remote") return ready(null, null, null);

  const all = routes(s);
  const there = routeTime(all.find((r) => r.id === (day.kind === "work" ? "domicile-travail" : "domicile-ecole"))!, s);
  const back = routeTime(all.find((r) => r.id === (day.kind === "work" ? "travail-domicile" : "ecole-domicile"))!, s);
  if ("missing" in there) return { ...known, status: "incomplete", missing: there.missing, message: `À régler pour calculer le départ : ${there.missing.join(", ")}.` };
  if (impact.kind === "blocking") return { ...known, status: "incomplete", message: `${impact.text ?? "Ton trajet est bloqué"}. Aucune heure fiable : regarde les alternatives.` };
  const leave = minus(start, there.minutes + s.margin + impact.extra);
  return ready(leave, there.toPlatform === null ? null : plus(leave, there.toPlatform), end && !("missing" in back) ? plus(end, back.minutes) : null);
}

export type NowOption = { trainAt: string | null; realtime: boolean; arriveAt: string; slack: number | null };
export type NowPlan = { ok: true; route: { id: string; label: string }; leg: RouteTime["leg"]; options: NowOption[]; estimate: boolean; impact: Impact; note: string } | { ok: false; route: { id: string; label: string }; missing: string[] };

/**
 * « Je pars maintenant » : les trois prochains métros qu'on peut encore attraper et l'arrivée de chacun.
 * Un métro qui part avant l'arrivée sur le quai est écarté. Sans horaires réels, une seule estimation, hors attente.
 */
export function planNow(r: Route, s: TripSettings, now: Date, departures: Array<{ at: string; destinationIndex: number; realtime: boolean }> | null, impact: Impact = NO_IMPACT): NowPlan {
  const route = { id: r.id, label: r.label };
  const t = routeTime(r, s);
  if ("missing" in t) return { ok: false, route, missing: t.missing };
  if (t.leg && departures) {
    const platform = plus(now, t.toPlatform!);
    const options = departures
      .filter((d) => servesLeg(d.destinationIndex, t.leg!.fromIndex, t.leg!.toIndex) && Date.parse(d.at) >= platform.getTime())
      .slice(0, 3)
      .map((d) => ({ trainAt: d.at, realtime: d.realtime, arriveAt: plus(new Date(d.at), t.ride! + t.after! + impact.extra).toISOString(), slack: Math.floor((Date.parse(d.at) - platform.getTime()) / MIN) }));
    if (options.length) return { ok: true, route, leg: t.leg, options, estimate: false, impact, note: "Horaires de passage d'Île-de-France Mobilités ; durée du métro et marche estimées." };
  }
  return { ok: true, route, leg: t.leg, options: [{ trainAt: null, realtime: false, arriveAt: plus(now, t.minutes + impact.extra).toISOString(), slack: null }], estimate: true, impact, note: t.leg ? "Estimation sans horaires réels, hors attente sur le quai." : "Estimation d'après la durée réglée." };
}

/** Texte de la notification du soir. */
export function eveningText(p: DayPlan): string {
  const what = p.title && p.start && p.status !== "free" ? `${p.title} à ${formatTime(p.start)}${p.confirmed ? "" : " (horaire habituel)"}. ` : p.status === "free" ? `${p.dayLabel}. ` : "";
  const train = p.status === "ready" && p.trainAt ? ` Métro au plus tard à ${formatTime(p.trainAt)}.` : "";
  const bed = p.status === "ready" && p.bedAt ? ` Coucher vers ${formatTime(p.bedAt)}.` : "";
  return `${what}${p.message}${train}${bed}`;
}

/** Le départ du matin a-t-il assez avancé depuis la veille pour prévenir ? Un départ plus tardif n'est pas une urgence. */
export function morningChange(before: { leaveAt: string | null } | null, after: DayPlan, threshold: number): number | null {
  if (!before?.leaveAt || !after.leaveAt) return null;
  const earlier = Math.round((Date.parse(before.leaveAt) - Date.parse(after.leaveAt)) / MIN);
  return earlier >= threshold ? earlier : null;
}
