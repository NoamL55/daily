import { describe, expect, it } from "vitest";
import { parseProfile } from "@/lib/profile";
import { isTechnicalText } from "@/lib/quality";
import { parisInstant } from "@/lib/notifications/policy";
import type { AgendaEntry } from "@/lib/planner/agenda";
import type { DayType } from "@/lib/planner/daytype";
import { formatTime } from "@/lib/time";
import { eveningText, morningChange, planDay, planNow, routes, type Impact } from "@/lib/trips/plan";
import { DEFAULT_TRIP_SETTINGS, settingsFromEnv, toCommuteEnv, TripSettingsSchema, type TripSettings } from "@/lib/trips/settings";

// Trajet fictif : Commerce → Opéra, 7 inter-stations × 2 min.
const S: TripSettings = TripSettingsSchema.parse({ home: { station: "Commerce", walk: 6 }, work: { station: "Opéra", walk: 4 }, school: { total: 40 }, workStart: "10:00", workEnd: "18:00", minutesPerStop: 2, access: 1 });
const day = (kind: DayType["kind"], label = kind as string): DayType => ({ date: "", kind, label, reasons: [] });
const entry = (date: string, from: string, to: string, o: Partial<AgendaEntry> = {}): AgendaEntry => ({ key: from, source: "myges", id: from, title: "Cours fictif", category: "school", start: parisInstant(date, from).toISOString(), end: parisInstant(date, to).toISOString(), allDay: false, due: null, ...o });
const plan = (date: string, kind: DayType["kind"], entries: AgendaEntry[] = [], o: { settings?: TripSettings; impact?: Impact; rest?: Array<{ start: string; end: string }> } = {}) => planDay({ date, day: day(kind), entries, settings: o.settings ?? S, at: (t) => parisInstant(date, t), impact: o.impact, rest: o.rest });
const D = "2027-01-12";

describe("réveil et départ", () => {
  it("départ = début − porte à porte − marge ; réveil = départ − préparation ; coucher = réveil − sommeil", () => {
    // 6 + 1 + 14 + 4 = 25 min, marge 5 : départ 09:30, quai 09:37, réveil 09:05 (25 min), coucher 01:05.
    const p = plan(D, "work");
    expect(p).toMatchObject({ status: "ready", confirmed: false });
    expect([p.leaveAt, p.trainAt, p.wakeAt, p.bedAt, p.homeAt].map((t) => formatTime(t!))).toEqual(["09:30", "09:37", "09:05", "01:05", "18:25"]);
    expect(eveningText(p)).toContain("horaire habituel");
  });

  it("la durée de préparation suit le rythme choisi", () => {
    expect(formatTime(plan(D, "work", [], { settings: { ...S, prep: { ...S.prep, mode: "calm" } } }).wakeAt!)).toBe("09:00");
  });

  it("l'agenda du jour passe avant l'horaire habituel, et le premier cours fixe l'heure", () => {
    expect(formatTime(plan(D, "work", [entry(D, "08:00", "12:00", { category: "work", source: "manual" })]).leaveAt!)).toBe("07:30");
    const p = plan(D, "school", [entry(D, "14:00", "16:00"), entry(D, "09:00", "11:00")]);
    expect([formatTime(p.leaveAt!), formatTime(p.homeAt!), p.trainAt]).toEqual(["08:15", "16:40", null]);
  });

  it("un cours annulé ou à distance ne fait pas partir plus tôt", () => {
    expect(formatTime(plan(D, "school", [entry(D, "08:00", "09:00", { status: "cancelled" }), entry(D, "11:00", "12:00")]).start!)).toBe("11:00");
    const remote = plan(D, "school", [entry(D, "09:00", "12:00", { modality: "Distanciel" })]);
    expect(remote).toMatchObject({ destination: "remote", leaveAt: null, status: "ready" });
    expect(formatTime(remote.wakeAt!)).toBe("08:35");
  });

  it("congé, repos, férié, vacances : aucun réveil imposé", () => {
    for (const kind of ["leave", "rest", "holiday", "vacation"] as const) expect(plan(D, kind)).toMatchObject({ status: "free", wakeAt: null, message: "Pas de réveil imposé. Profite de ton repos." });
  });

  it("aucun réveil conseillé pendant Chabbat ou une fête", () => {
    expect(plan(D, "work", [], { rest: [{ start: parisInstant(D, "00:00").toISOString(), end: parisInstant(D, "20:00").toISOString() }] })).toMatchObject({ status: "free", wakeAt: null });
  });

  it("donnée manquante : nommée, jamais supposée", () => {
    expect(plan(D, "work", [], { settings: DEFAULT_TRIP_SETTINGS })).toMatchObject({ status: "unknown", wakeAt: null });
    expect(plan(D, "work", [], { settings: { ...S, home: { station: "Commerce", walk: null } } })).toMatchObject({ status: "incomplete", missing: ["marche jusqu'à la station de départ"], wakeAt: null });
    expect(plan(D, "school")).toMatchObject({ status: "unknown", wakeAt: null });
  });

  it("perturbation : temps ajouté ; trajet bloqué : aucune heure annoncée", () => {
    expect(formatTime(plan(D, "work", [], { impact: { kind: "partial", extra: 10, text: "Trafic ralenti" } }).leaveAt!)).toBe("09:20");
    expect(plan(D, "work", [], { impact: { kind: "blocking", extra: 0, text: "Ligne coupée" } })).toMatchObject({ status: "incomplete", leaveAt: null });
  });

  it("nuits de changement d'heure : l'heure affichée reste juste, le sommeil compte les heures réelles", () => {
    const spring = plan("2027-03-28", "work");
    expect([formatTime(spring.wakeAt!), formatTime(spring.bedAt!)]).toEqual(["09:05", "00:05"]);
    expect((Date.parse(spring.wakeAt!) - Date.parse(spring.bedAt!)) / 3600_000).toBe(8);
    expect(formatTime(plan("2027-10-31", "work").wakeAt!)).toBe("09:05");
  });

  it("le matin, seul un départ avancé d'au moins le seuil prévient", () => {
    const before = { leaveAt: parisInstant(D, "09:30").toISOString() };
    const at = (t: string) => ({ ...plan(D, "work"), leaveAt: parisInstant(D, t).toISOString() });
    expect(morningChange(before, at("09:20"), 5)).toBe(10);
    expect(morningChange(before, at("09:27"), 5)).toBeNull();
    expect(morningChange(before, at("09:45"), 5)).toBeNull();
    expect(morningChange(null, at("09:20"), 5)).toBeNull();
  });
});

describe("je pars maintenant", () => {
  const now = parisInstant(D, "18:00");
  const dep = (t: string, destinationIndex = 0) => ({ at: parisInstant(D, t).toISOString(), destinationIndex, realtime: true });
  const home = routes(S).find((r) => r.id === "travail-domicile")!;

  it("écarte le métro qui part avant l'arrivée au quai et ceux de l'autre sens", () => {
    // Quai à 18:05 (4 + 1). Le retour va vers Balard (index 0).
    const p = planNow(home, S, now, [dep("18:03"), dep("18:06", 37), dep("18:07"), dep("18:10"), dep("18:14"), dep("18:18")]);
    if (!p.ok) throw new Error("trajet incomplet");
    expect(p.options.map((o) => [formatTime(o.trainAt!), formatTime(o.arriveAt), o.slack])).toEqual([["18:07", "18:27", 2], ["18:10", "18:30", 5], ["18:14", "18:34", 9]]);
    expect(p.estimate).toBe(false);
  });

  it("sans horaires réels : estimation annoncée comme telle", () => {
    const p = planNow(home, S, now, null);
    expect(p).toMatchObject({ ok: true, estimate: true, options: [{ trainAt: null, realtime: false }] });
    if (p.ok) expect(formatTime(p.options[0].arriveAt)).toBe("18:25");
  });

  it("trajet incomplet : liste de ce qui manque", () => {
    expect(planNow(routes(DEFAULT_TRIP_SETTINGS)[0], DEFAULT_TRIP_SETTINGS, now, null)).toMatchObject({ ok: false });
  });
});

describe("réglages", () => {
  it("les variables du serveur servent de départ, sans rien inventer", () => {
    const s = settingsFromEnv({ DAILY_TRIP_FROM: "Commerce", DAILY_TRIP_TO: "Opera", DAILY_HOME_WALK_MINUTES: "6" }, { start: "09:00", end: "17:00" });
    expect(s).toMatchObject({ home: { station: "Commerce", walk: 6 }, work: { station: "Opéra", walk: null }, workStart: "09:00", workEnd: "17:00" });
    expect(settingsFromEnv({}).home).toEqual({ station: null, walk: null });
  });
  it("un ancien identifiant d'arrêt ne suit pas un changement de station", () => {
    const env = { DAILY_TRIP_FROM: "Bastille", DAILY_TRIP_FROM_REF: "STIF:StopArea:SP:1:" };
    expect(toCommuteEnv(S, env).DAILY_TRIP_FROM_REF).toBeUndefined();
    expect(toCommuteEnv(S, { ...env, DAILY_TRIP_FROM: "Commerce" }).DAILY_TRIP_FROM_REF).toBe("STIF:StopArea:SP:1:");
  });
  it("refuse une station inconnue ou une heure impossible", () => {
    expect(TripSettingsSchema.safeParse({ home: { station: "Nulle part" } }).success).toBe(false);
    expect(TripSettingsSchema.safeParse({ evening: { time: "09:00" } }).success).toBe(false);
  });
});

describe("ton et profil", () => {
  it("repère une salutation qui parle du site", () => {
    for (const t of ["Édition du matin prête", "Le briefing est publié", "DAILY est à jour", "Synchronisée à 8 h"]) expect(isTechnicalText(t), t).toBe(true);
    for (const t of ["Bonjour, belle journée", "Shabbat shalom", "Debout maître, grosse journée", "Prends ton dépôt-vente au sérieux".replace("dépôt-vente", "temps")]) expect(isTechnicalText(t), t).toBe(false);
  });
  it("un profil n'est valide qu'avec la date du propriétaire", () => {
    expect(parseProfile(null).status).toBe("absent");
    expect(parseProfile("# Profil\nTon : direct").status).toBe("a-valider");
    expect(parseProfile("# Profil\n**Validé le 2027-01-02**\nTon : direct")).toMatchObject({ status: "valide", validatedOn: "2027-01-02" });
  });
});
