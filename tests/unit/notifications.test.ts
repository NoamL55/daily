import { describe, expect, it } from "vitest";
import { matchEvents, mygesEvents, repoEvents, type MatchState, type MygesCourse, type MygesInput } from "@/lib/notifications/detect";
import { lockScreenContent, nextSuppressionStart, parisInstant, quietWindow, shabbatCoverage, suppression } from "@/lib/notifications/policy";
import { classify } from "@/lib/notifications/push";
import { planBriefingReminders, planReminders } from "@/lib/notifications/reminders";
import { nextBriefingPoll } from "@/lib/notifications/scheduler";
import { windowsFromItems } from "@/lib/notifications/shabbat";
import { parseSubscription, pushService } from "@/lib/notifications/store";
import { DEFAULT_PREFS, PrefsSchema, type Prefs } from "@/lib/notifications/types";
import type { Match } from "@/lib/football/types";
import { expandRecurrence } from "@/lib/planner/agenda";
import type { PlannerItem } from "@/lib/planner/schema";

const prefs = (o: Partial<Prefs> = {}): Prefs => ({ ...DEFAULT_PREFS, ...o });
const noQuiet = { enabled: false, start: "23:00", end: "07:00" };
const at = (s: string) => new Date(s);
const item = (o: Partial<PlannerItem>): PlannerItem => ({ id: "t1", kind: "personal-project", title: "Tâche fictive", status: "todo", category: "personal", priority: "normal", allDay: false, startAt: null, endAt: null, dueAt: null, reminders: [], recurrence: null, updatedAt: "2026-01-01T00:00:00.000Z", ...o }) as unknown as PlannerItem;

describe("heures de Paris et heures silencieuses", () => {
  it("suit le changement d'heure", () => {
    expect(parisInstant("2026-01-10", "07:00").toISOString()).toBe("2026-01-10T06:00:00.000Z");
    expect(parisInstant("2026-07-10", "07:00").toISOString()).toBe("2026-07-10T05:00:00.000Z");
    expect(parisInstant("2026-03-29", "07:00").toISOString()).toBe("2026-03-29T05:00:00.000Z");
    expect(parisInstant("2026-10-25", "07:00").toISOString()).toBe("2026-10-25T06:00:00.000Z");
  });
  it("couvre minuit, bornes comprises comme prévu", () => {
    expect(quietWindow(prefs(), at("2026-12-22T22:30:00+01:00"))).toBeNull();
    expect(quietWindow(prefs(), at("2026-12-22T23:00:00+01:00"))?.end).toBe("2026-12-23T06:00:00.000Z");
    expect(quietWindow(prefs(), at("2026-12-23T03:00:00+01:00"))?.end).toBe("2026-12-23T06:00:00.000Z");
    expect(quietWindow(prefs(), at("2026-12-23T07:00:00+01:00"))).toBeNull();
    // Nuit du passage à l'heure d'été : fin à 7 h de Paris, soit 5 h UTC.
    expect(quietWindow(prefs(), at("2026-03-28T23:30:00+01:00"))?.end).toBe("2026-03-29T05:00:00.000Z");
  });
  it("gère une période en journée et l'interrupteur", () => {
    const day = prefs({ quiet: { enabled: true, start: "12:00", end: "14:00" } });
    expect(quietWindow(day, at("2026-12-22T13:00:00+01:00"))).not.toBeNull();
    expect(quietWindow(day, at("2026-12-22T14:00:00+01:00"))).toBeNull();
    expect(quietWindow(prefs({ quiet: noQuiet }), at("2026-12-23T03:00:00+01:00"))).toBeNull();
  });
});

describe("Chabbat", () => {
  const w = windowsFromItems([{ category: "havdalah", date: "2026-12-26T17:45:00+01:00" }, { category: "candles", date: "2026-12-25T16:39:00+01:00" }, { category: "parashat", date: "2026-12-26" }]);
  it("suspend de l'allumage à la sortie", () => {
    expect(w).toEqual([{ start: "2026-12-25T15:39:00.000Z", end: "2026-12-26T16:45:00.000Z" }]);
    expect(suppression(prefs(), w, at("2026-12-25T15:38:59Z"))).toBeNull();
    expect(suppression(prefs(), w, at("2026-12-25T15:39:00Z"))?.reason).toBe("chabbat");
    expect(suppression(prefs(), w, at("2026-12-26T16:45:00Z"))).toBeNull();
    expect(suppression(prefs({ shabbat: { enabled: false } }), w, at("2026-12-26T10:00:00Z"))).toBeNull();
  });
  it("réunit une fête accolée en une seule période", () => {
    expect(windowsFromItems([{ category: "candles", date: "2026-09-11T19:55:00+02:00" }, { category: "candles", date: "2026-09-12T20:58:00+02:00" }, { category: "havdalah", date: "2026-09-13T20:56:00+02:00" }])).toEqual([{ start: "2026-09-11T17:55:00.000Z", end: "2026-09-13T18:56:00.000Z" }]);
  });
  it("dit quand la suspension ne peut pas être garantie", () => {
    const now = at("2026-12-22T10:00:00Z");
    expect(shabbatCoverage(prefs(), w, now)).toBe("ok");
    expect(shabbatCoverage(prefs(), w, at("2026-12-26T10:00:00Z"))).toBe("ok");
    expect(shabbatCoverage(prefs(), [], now)).toBe("missing");
    expect(shabbatCoverage(prefs(), w, at("2026-12-28T10:00:00Z"))).toBe("missing");
    expect(shabbatCoverage(prefs({ shabbat: { enabled: false } }), [], now)).toBe("off");
  });
  it("borne la durée de vie d'un envoi avant l'allumage", () => {
    expect(nextSuppressionStart(prefs(), w, at("2026-12-25T15:00:00Z"))?.toISOString()).toBe("2026-12-25T15:39:00.000Z");
  });
});

describe("écran verrouillé et abonnements", () => {
  it("masque les catégories sensibles si c'est demandé", () => {
    const n = { category: "myges" as const, title: "Nouvelle note", body: "Matière fictive" };
    expect(JSON.stringify(lockScreenContent(n, prefs({ preview: "generic" })))).not.toContain("Matière");
    expect(lockScreenContent(n, prefs({ preview: "full" })).body).toBe("Matière fictive");
    expect(lockScreenContent({ category: "briefing", title: "DAILY", body: "x" }, prefs()).body).toBe("x");
  });
  it("n'accepte que les services push officiels", () => {
    expect(pushService("https://web.push.apple.com/abc")).toBe("Apple");
    expect(pushService("https://fcm.googleapis.com/fcm/send/x")).toBe("Google");
    for (const bad of ["http://web.push.apple.com/a", "https://push.apple.com.evil.test/a", "https://evilpush.apple.com.test", "https://127.0.0.1/a", "https://web.push.apple.com:8443/a", "https://u@web.push.apple.com/a", "x"]) expect(pushService(bad), bad).toBeNull();
    expect(parseSubscription({ endpoint: "https://web.push.apple.com/a", keys: { p256dh: "short", auth: "x" } })).toBeNull();
  });
  it("classe les réponses du service push", () => {
    expect(classify(201).outcome).toBe("sent");
    expect([404, 410].map((s) => classify(s).outcome)).toEqual(["gone", "gone"]);
    expect([429, 500, 503, undefined].map((s) => classify(s).outcome)).toEqual(["retry", "retry", "retry", "retry"]);
    expect([400, 403, 413].map((s) => classify(s).outcome)).toEqual(["failed", "failed", "failed"]);
    expect(classify(429, "120")).toMatchObject({ retryAfter: 120 });
  });
  it("refuse des réglages invalides", () => {
    expect(PrefsSchema.safeParse({ quiet: { start: "25:00" } }).success).toBe(false);
    expect(PrefsSchema.safeParse({ repos: ["https://github.com/a/b"] }).success).toBe(false);
  });
});

describe("rappels", () => {
  const from = at("2026-12-22T06:00:00Z");
  const to = at("2026-12-24T06:00:00Z");
  const due = "2026-12-22T17:00:00.000Z";
  it("suit l'heure réglée, la modification et la fin de la tâche", () => {
    const t = item({ dueAt: due, reminders: [{ minutesBefore: 60 }] });
    expect(planReminders([t], prefs(), from, to).map((r) => r.dueAt)).toEqual(["2026-12-22T16:00:00.000Z"]);
    expect(planReminders([{ ...t, dueAt: "2026-12-22T19:00:00.000Z" }], prefs(), from, to)[0].dueAt).toBe("2026-12-22T18:00:00.000Z");
    expect(planReminders([{ ...t, status: "done" }, { ...t, status: "cancelled" }] as PlannerItem[], prefs(), from, to)).toEqual([]);
    expect(planReminders([item({ dueAt: due })], prefs(), from, to)).toEqual([]);
  });
  it("utilise les délais par défaut des rendez-vous et devoirs", () => {
    const r = planReminders([item({ id: "a", kind: "appointment", startAt: due }), item({ id: "b", kind: "homework", dueAt: "2026-12-23T17:00:00.000Z" })], prefs(), from, to);
    expect(r.map((x) => [x.category, x.dueAt])).toEqual([["agenda", "2026-12-22T16:30:00.000Z"], ["devoirs", "2026-12-22T17:00:00.000Z"]]);
  });
  it("ignore un rappel antérieur à la modification", () => {
    expect(planReminders([item({ dueAt: due, reminders: [{ minutesBefore: 60 }], updatedAt: "2026-12-22T16:30:00.000Z" })], prefs(), from, to)).toEqual([]);
  });
  it("une série hebdomadaire de 9 h reste à 9 h après le changement d'heure", () => {
    const s = item({ kind: "event", startAt: "2026-03-23T08:00:00.000Z", recurrence: { freq: "weekly", interval: 1 } as PlannerItem["recurrence"] });
    expect(expandRecurrence(s, at("2026-03-22T00:00:00Z"), at("2026-04-01T00:00:00Z")).map((o) => o.start.toISOString())).toEqual(["2026-03-23T08:00:00.000Z", "2026-03-30T07:00:00.000Z"]);
  });
  it("ne rappelle que les rendez-vous confirmés du briefing", () => {
    const e = (id: string, status: string, category = "appointment") => ({ id, start: "15:00", title: "RDV fictif", category, status }) as never;
    expect(planBriefingReminders("2026-12-22", [e("a", "confirmed"), e("b", "assumed"), e("c", "confirmed", "work")], prefs(), from, to).map((r) => r.dueAt)).toEqual(["2026-12-22T13:30:00.000Z"]);
  });
});

describe("MyGES", () => {
  const now = at("2026-12-22T10:00:00Z");
  const c = (o: Partial<MygesCourse> = {}): MygesCourse => ({ id: "1", name: "Cours fictif", startAt: "2026-12-23T08:00:00.000Z", status: "planned", firstSeenAt: "2026-12-01T00:00:00.000Z", changes: [], ...o });
  const input = (o: Partial<MygesInput> = {}): MygesInput => ({ courses: [], grades: [{ course: "A", grades: [12], exam: null }], files: [{ id: "f1", name: "s.pdf", course: "A" }], ...o });
  const prev = mygesEvents(null, input(), at("2026-12-22T08:00:00Z")).state;
  const change = (field: string, to: string) => ({ field, from: "x", to, at: "2026-12-22T09:00:00.000Z" });

  it("première synchronisation : aucune avalanche", () => {
    expect(mygesEvents(null, input({ courses: Array.from({ length: 80 }, (_, i) => c({ id: String(i) })) }), now).drafts).toEqual([]);
  });
  it("annonce salle, horaire, annulation, note et support, une fois", () => {
    const run = (o: Partial<MygesInput>) => mygesEvents(prev, input(o), now);
    expect(run({ courses: [c({ changes: [change("salle", "B2")] })] }).drafts[0]).toMatchObject({ title: "Changement de salle", body: expect.stringContaining("B2") });
    expect(run({ courses: [c({ changes: [change("horaire", "10:00")] })] }).drafts[0].title).toBe("Horaire de cours modifié");
    expect(run({ courses: [c({ status: "cancelled", changes: [change("statut", "annulé")] })] }).drafts[0].title).toBe("Cours annulé");
    const g = run({ grades: [{ course: "A", grades: [12, 12], exam: 9 }] });
    expect(g.drafts.map((d) => d.title)).toEqual(["Nouvelle note", "Nouvelle note"]);
    expect(g.drafts.map((d) => d.body)).toEqual(["A : 12/20 (contrôle continu)", "A : 9/20 (examen)"]);
    expect(run({ files: [{ id: "f1", name: "s.pdf", course: "A" }, { id: "f2", name: "t.pdf", course: "A" }] }).drafts).toHaveLength(1);
    expect(mygesEvents(g.state, input({ grades: [{ course: "A", grades: [12, 12], exam: 9 }] }), now).drafts).toEqual([]);
  });
  it("ignore un cours passé et une partie absente ; regroupe au-delà de trois", () => {
    expect(mygesEvents(prev, input({ grades: null, files: null, courses: [c({ startAt: "2026-12-22T08:00:00.000Z", changes: [change("salle", "B")] })] }), now)).toMatchObject({ drafts: [], state: { grades: prev.grades, files: prev.files } });
    const many = Array.from({ length: 6 }, (_, i) => c({ id: `n${i}`, firstSeenAt: "2026-12-22T09:00:00.000Z" }));
    expect(mygesEvents(prev, input({ courses: many }), now).drafts.map((d) => d.title)).toEqual(["6 nouveaux cours"]);
  });
});

describe("PSG", () => {
  const kickoff = "2026-12-22T20:00:00Z";
  const m = (status: Match["status"], score?: [number, number], o: Partial<Match> = {}): Match => ({ id: "9", provider: "t", competition: { id: "1", name: "L1" }, kickoff, home: { id: "1", name: "PSG" }, away: { id: "2", name: "Adversaire" }, status, score: score ? { home: score[0], away: score[1] } : undefined, ...o }) as Match;
  const sport = DEFAULT_PREFS.sport;
  const play = (steps: Array<[string, Match, boolean?]>) => {
    let s: MatchState | null = null;
    const out: string[] = [];
    const keys: string[] = [];
    for (const [t, match, lineup] of steps) {
      const r = matchEvents(s, match, Boolean(lineup), sport, at(t));
      s = r.state;
      out.push(...r.drafts.map((d) => d.title));
      keys.push(...r.drafts.map((d) => d.dedupeKey));
    }
    expect(new Set(keys).size).toBe(keys.length);
    return out;
  };
  it("suit un match avec but annulé puis nouveau but", () => {
    expect(play([["2026-12-22T19:00:00Z", m("scheduled")], ["2026-12-22T19:15:00Z", m("scheduled"), true], ["2026-12-22T20:01:00Z", m("live", [0, 0]), true], ["2026-12-22T20:20:00Z", m("live", [1, 0])], ["2026-12-22T20:23:00Z", m("live", [0, 0])], ["2026-12-22T20:40:00Z", m("live", [1, 0])], ["2026-12-22T21:50:00Z", m("finished", [1, 0])], ["2026-12-22T21:53:00Z", m("finished", [1, 0])]])).toEqual(["Composition disponible", "Coup d'envoi", "But !", "But annulé, score corrigé", "But !", "Match terminé"]);
  });
  it("match reporté : une alerte, pas de coup d'envoi", () => {
    expect(play([["2026-12-22T18:00:00Z", m("scheduled")], ["2026-12-22T19:00:00Z", m("postponed")], ["2026-12-22T20:01:00Z", m("postponed")]])).toEqual(["Match reporté"]);
  });
  it("découvert en cours de match : pas de but inventé", () => {
    expect(play([["2026-12-22T21:00:00Z", m("live", [2, 1])], ["2026-12-22T21:05:00Z", m("live", [2, 1])]])).toEqual([]);
  });
});

describe("GitHub et rythme de lecture", () => {
  it("n'annonce que les évolutions importantes, jamais au premier passage", () => {
    const commits = [{ sha: "b", message: "feat: recherche", date: "2026-12-22T09:00:00Z" }, { sha: "c", message: "typo", date: "2026-12-22T09:30:00Z" }];
    expect(repoEvents("a/b", null, commits, []).drafts).toEqual([]);
    const r = repoEvents("a/b", "2026-12-22T08:00:00Z", commits, [{ tag: "v2", name: null, publishedAt: "2026-12-22T09:10:00Z" }]);
    expect(r.drafts.map((d) => d.title)).toEqual(["b : version v2", "b : nouveauté"]);
    expect(repoEvents("a/b", r.cursor, commits, []).drafts).toEqual([]);
  });
  it("cherche le briefing toutes les 5 min le matin, dort la nuit", () => {
    const minutes = (s: string, sig: string | null) => (nextBriefingPoll(sig, at(s)).getTime() - at(s).getTime()) / 60_000;
    expect(minutes("2026-12-22T08:00:00+01:00", null)).toBe(5);
    // Édition déjà commencée : ChatGPT ajoute encore ses rubriques.
    expect(minutes("2026-12-22T08:00:00+01:00", "x")).toBe(5);
    expect(minutes("2026-12-22T10:30:00+01:00", "x")).toBe(30);
    expect(minutes("2026-12-22T10:30:00+01:00", null)).toBe(5);
    expect(minutes("2026-12-22T23:00:00+01:00", "x")).toBe(480);
    expect(minutes("2026-12-22T06:50:00+01:00", null)).toBe(30);
  });
});
