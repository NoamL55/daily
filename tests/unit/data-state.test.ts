import { describe, expect, it } from "vitest";
import { DATA_STATE, briefingSectionState, emailsCheck, sectionState, serviceState } from "@/lib/data-state";
import { BriefingSchema } from "@/lib/schema/briefing";
import { NOW, minimalBriefing } from "./_helpers";

const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();

describe("état des données : rubriques", () => {
  it("absence d'information sans vérification datée = Non vérifié (jamais « rien à signaler »)", () => {
    expect(sectionState({ present: false, now: NOW })).toBe("unverified");
    expect(sectionState({ present: false, checkedAt: null, now: NOW })).toBe("unverified");
    expect(sectionState({ present: false, checkedAt: "pas une date", now: NOW })).toBe("unverified");
    expect(DATA_STATE.unverified.label).toBe("Non vérifié");
  });
  it("contenu présent mais non daté = Non vérifié", () => {
    expect(sectionState({ present: true, now: NOW })).toBe("unverified");
  });
  it("rubrique vide vérifiée récemment = Vérifié", () => {
    expect(sectionState({ present: false, checkedAt: ago(30), now: NOW })).toBe("verified");
  });
  it("vérification trop ancienne = Données anciennes", () => {
    expect(sectionState({ present: true, checkedAt: ago(25 * 60), now: NOW })).toBe("stale");
    expect(sectionState({ present: true, checkedAt: ago(90), maxAgeMinutes: 60, now: NOW })).toBe("stale");
    expect(DATA_STATE.stale.label).toBe("Données anciennes");
  });
  it("contenu sans source = Partiellement disponible", () => {
    expect(sectionState({ present: true, checkedAt: ago(10), sources: [], now: NOW })).toBe("partial");
    expect(sectionState({ present: true, checkedAt: ago(10), sources: [{ name: "x" }], now: NOW })).toBe("verified");
  });
  it("la date de publication du briefing ne vaut pas vérification d'une rubrique", () => {
    const b = BriefingSchema.parse(minimalBriefing());
    expect(briefingSectionState(b, "news", { present: false, now: NOW }).state).toBe("unverified");
    const checked = BriefingSchema.parse(minimalBriefing(undefined, { freshness: { news: ago(60) } }));
    expect(briefingSectionState(checked, "news", { present: true, now: NOW })).toEqual({ state: "verified", checkedAt: ago(60) });
    expect(briefingSectionState(null, "news", { present: false, now: NOW }).state).toBe("unavailable");
  });
  it("la plus récente des dates de vérification est retenue", () => {
    const b = BriefingSchema.parse(minimalBriefing(undefined, { freshness: { weather: ago(30 * 60) } }));
    expect(briefingSectionState(b, "weather", { present: true, checkedAt: ago(20), now: NOW })).toEqual({ state: "verified", checkedAt: ago(20) });
  });
});

describe("état des données : services", () => {
  it("jamais appelé = Non vérifié ; non configuré = Indisponible", () => {
    expect(serviceState({ now: NOW })).toBe("unverified");
    expect(serviceState({ configured: false, lastSuccessAt: ago(1), now: NOW })).toBe("unavailable");
  });
  it("erreur plus récente que la réussite = En erreur", () => {
    expect(serviceState({ lastSuccessAt: ago(60), lastErrorAt: ago(5), now: NOW })).toBe("error");
    expect(serviceState({ lastErrorAt: ago(5), now: NOW })).toBe("error");
  });
  it("réussite récente = Synchronisé, ancienne = Données anciennes", () => {
    expect(serviceState({ lastSuccessAt: ago(5), lastErrorAt: ago(60), now: NOW })).toBe("synced");
    expect(serviceState({ lastSuccessAt: ago(3 * 24 * 60), now: NOW })).toBe("stale");
    expect(serviceState({ lastSuccessAt: ago(5), partial: true, now: NOW })).toBe("partial");
  });
});

describe("mails : « aucun mail » seulement après une vraie vérification", () => {
  it("liste vide sans vérification datée = Non vérifié", () => {
    const b = BriefingSchema.parse(minimalBriefing());
    expect(b.importantEmails).toEqual([]);
    expect(emailsCheck(b, NOW)).toEqual({ state: "unverified", checkedAt: null, verified: false });
  });
  it("liste vide avec freshness.importantEmails = Vérifié, aucun mail", () => {
    const b = BriefingSchema.parse(minimalBriefing(undefined, { freshness: { importantEmails: ago(45) } }));
    expect(emailsCheck(b, NOW)).toEqual({ state: "verified", checkedAt: ago(45), verified: true });
  });
  it("vérification de la veille = Données anciennes, mais vérifiée", () => {
    const b = BriefingSchema.parse(minimalBriefing(undefined, { freshness: { importantEmails: ago(30 * 60) } }));
    expect(emailsCheck(b, NOW)).toMatchObject({ state: "stale", verified: true });
  });
  it("sans briefing = Indisponible", () => {
    expect(emailsCheck(null, NOW).state).toBe("unavailable");
  });
});
