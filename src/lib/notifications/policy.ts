import { parisOffsetMinutes } from "@/lib/planner/agenda";
import { addDays, todayParis, toMinutes, parisParts } from "@/lib/time";
import { CATEGORY_META, type Category, type Prefs } from "./types";

/** Règles pures : heures de Paris, horaires silencieux, Chabbat, contenu de l'écran verrouillé. */

export type Window = { start: string; end: string };

/** Instant réel d'une heure murale de Paris (« 2026-03-29 », « 07:00 »), changement d'heure compris. */
export function parisInstant(date: string, time: string): Date {
  const wall = Date.parse(`${date}T${time}:00Z`);
  let t = wall - parisOffsetMinutes(new Date(wall)) * 60_000;
  t = wall - parisOffsetMinutes(new Date(t)) * 60_000;
  return new Date(t);
}

/** Période silencieuse en cours, ou null. Passe minuit si le début est après la fin. */
export function quietWindow(prefs: Prefs, now: Date): Window | null {
  const { enabled, start, end } = prefs.quiet;
  if (!enabled || start === end) return null;
  const today = todayParis(now);
  const minutes = parisParts(now).minutes;
  const s = toMinutes(start)!;
  const e = toMinutes(end)!;
  if (s < e) return minutes >= s && minutes < e ? { start: parisInstant(today, start).toISOString(), end: parisInstant(today, end).toISOString() } : null;
  if (minutes >= s) return { start: parisInstant(today, start).toISOString(), end: parisInstant(addDays(today, 1), end).toISOString() };
  if (minutes < e) return { start: parisInstant(addDays(today, -1), start).toISOString(), end: parisInstant(today, end).toISOString() };
  return null;
}

export type Suppression = { reason: "chabbat" | "silence"; until: string };

export function suppression(prefs: Prefs, shabbat: Window[], now: Date): Suppression | null {
  const t = now.getTime();
  const sh = prefs.shabbat.enabled ? shabbat.find((w) => t >= Date.parse(w.start) && t < Date.parse(w.end)) : undefined;
  if (sh) return { reason: "chabbat", until: sh.end };
  const q = quietWindow(prefs, now);
  return q ? { reason: "silence", until: q.end } : null;
}

/** Prochain début de silence ou de Chabbat : une alerte envoyée avant ne doit pas arriver après (durée de vie du message). */
export function nextSuppressionStart(prefs: Prefs, shabbat: Window[], now: Date): Date | null {
  const t = now.getTime();
  const starts: number[] = [];
  if (prefs.shabbat.enabled) for (const w of shabbat) if (Date.parse(w.start) > t) starts.push(Date.parse(w.start));
  if (prefs.quiet.enabled && prefs.quiet.start !== prefs.quiet.end) {
    const today = todayParis(now);
    for (const d of [today, addDays(today, 1)]) {
      const s = parisInstant(d, prefs.quiet.start).getTime();
      if (s > t) starts.push(s);
    }
  }
  return starts.length ? new Date(Math.min(...starts)) : null;
}

/** Le vendredi et le samedi, sans horaires pour ce Chabbat, la suspension ne peut pas être garantie : on le dit. */
export function shabbatCoverage(prefs: Prefs, windows: Window[], now: Date): "off" | "ok" | "missing" {
  if (!prefs.shabbat.enabled) return "off";
  const today = todayParis(now);
  const friday = addDays(today, (5 - parisParts(now).weekday + 7) % 7);
  const target = parisParts(now).weekday === 6 ? addDays(today, -1) : friday;
  return windows.some((w) => todayParis(new Date(w.start)) <= target && todayParis(new Date(w.end)) > target) ? "ok" : "missing";
}

const GENERIC: Partial<Record<Category, string>> = {
  taches: "Un rappel t'attend dans DAILY.",
  agenda: "Un rendez-vous approche.",
  devoirs: "Une échéance approche.",
  cours: "Un cours vient de se terminer.",
  trajet: "Ton prochain départ est prêt.",
  myges: "Du nouveau côté école.",
  github: "Du nouveau sur un projet suivi.",
};

/** Contenu envoyé à l'appareil : générique par défaut pour les catégories sensibles. */
export function lockScreenContent(n: { category: Category; title: string; body: string }, prefs: Prefs): { title: string; body: string } {
  if (prefs.preview === "full" || !CATEGORY_META[n.category].sensitive) return { title: n.title, body: n.body };
  return { title: "DAILY", body: GENERIC[n.category] ?? "Nouvelle notification." };
}
