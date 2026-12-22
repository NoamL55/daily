import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db, setDatabase } from "@/lib/db/client";
import { completeLayout, HOME_IDS } from "@/lib/home-layout";
import { chartWeeks, documentsOf } from "@/lib/github-view";
import { courseHistory, historyOf } from "@/lib/myges/history";
import { applyAgenda } from "@/lib/myges/sync";
import { briefingText, courseEnds } from "@/lib/notifications/details";
import { matchEvents } from "@/lib/notifications/detect";
import { checkCourseEnds } from "@/lib/notifications/scheduler";
import { getPrefs, listNotifications, setState } from "@/lib/notifications/store";
import { DEFAULT_PREFS } from "@/lib/notifications/types";
import { BriefingSchema } from "@/lib/schema/briefing";
import { courseBlocks } from "@/lib/school/blocks";
import { deleteCourseNote, listCourseNotes, notesAsSummaries, recentBlocks, saveCourseNote } from "@/lib/school/notes";
import { minimalBriefing } from "./_helpers";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

const s = (id: string, name: string, from: string, to: string, status = "scheduled") => ({ reservationId: id, name, startAt: `2027-01-12T${from}:00.000Z`, endAt: `2027-01-12T${to}:00.000Z`, status });
const at = (t: string) => new Date(`2027-01-12T${t}:00.000Z`);
// 9 h 30 – 11 h puis 11 h 15 – 13 h, heure de Paris.
const morning = [s("1", "Réseaux fictifs", "08:30", "10:00"), s("2", "réseaux  fictifs", "10:15", "12:00")];

describe("séances d'un même cours", () => {
  it("se regroupent, sauf si une autre matière les sépare", () => {
    expect(courseBlocks(morning)).toMatchObject([{ id: "1", ids: ["1", "2"], startAt: "2027-01-12T08:30:00.000Z", endAt: "2027-01-12T12:00:00.000Z" }]);
    expect(courseBlocks([...morning, s("x", "Autre", "10:00", "10:15")]).map((b) => b.ids)).toEqual([["1"], ["x"], ["2"]]);
    expect(courseBlocks([morning[0], { ...morning[1], status: "cancelled" }])[0].endAt).toBe("2027-01-12T10:00:00.000Z");
  });
  it("une seule invitation, à la fin du dernier créneau", () => {
    const run = (t: string, noted: string[] = []) => courseEnds(morning, new Set(noted), "Alex", at(t));
    expect(run("10:05")).toMatchObject({ drafts: [], next: at("12:00") });
    expect(run("12:00").drafts).toMatchObject([{ title: "Petit résumé Alex ?", body: expect.stringContaining("09:30–13:00"), href: "/ecole?vue=resumes&cours=1" }]);
    expect(run("12:30", ["2"]).drafts).toEqual([]);
    expect(run("15:30").drafts).toEqual([]);
  });
});

describe("en base", () => {
  let pg: PGlite;
  beforeAll(async () => {
    pg = new PGlite();
    setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
    await db();
    await applyAgenda(morning.map((m) => ({ ...m, room: "A1" })) as never, at("00:00"), at("23:00"), at("06:00"));
  });
  afterAll(async () => {
    setDatabase(null);
    await pg.close();
  });

  it("notification, résumé, modification, puis plus d'invitation", async () => {
    expect((await checkCourseEnds(DEFAULT_PREFS, at("09:00")))?.toISOString()).toBe(at("12:00").toISOString());
    await checkCourseEnds(DEFAULT_PREFS, at("12:01"));
    await checkCourseEnds(DEFAULT_PREFS, at("12:20"));
    expect((await listNotifications()).filter((n) => n.category === "cours")).toHaveLength(1);
    expect((await saveCourseNote({ courseId: "2", title: "", text: "  " }, at("12:30"))).ok).toBe(false);
    expect(await saveCourseNote({ courseId: "inconnu", text: "x" }, at("12:30"))).toMatchObject({ ok: false, status: 404 });
    expect(await saveCourseNote({ courseId: "1", text: "x" }, at("07:00"))).toMatchObject({ ok: false, status: 422 });
    await saveCourseNote({ courseId: "2", title: "VLAN", text: "Vu les VLAN." }, at("12:30"));
    await saveCourseNote({ courseId: "1", title: "VLAN", text: "Vu les VLAN et le trunk." }, at("12:40"));
    const notes = await listCourseNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ courseIds: ["1", "2"], text: "Vu les VLAN et le trunk." });
    expect(notesAsSummaries(notes).map((x) => x.reservationId)).toEqual(["1", "2"]);
    expect((await recentBlocks(at("13:00")))[0].note?.title).toBe("VLAN");
    expect(await deleteCourseNote(notes[0].id)).toBe(true);
  });

  it("l'historique garde l'ancien et le nouveau lieu, puis l'annulation", async () => {
    await applyAgenda([{ ...morning[0], room: "B2" }, { ...morning[1], room: "A1" }] as never, at("00:00"), at("23:00"), at("06:10"));
    await applyAgenda([{ ...morning[0], room: "B2" }] as never, at("00:00"), at("23:00"), at("06:20"));
    const h = await courseHistory();
    expect(h.map((e) => e.kind)).toEqual(["annulé", "salle"]);
    expect(h[1].changes).toEqual([{ field: "salle", from: "A1", to: "B2" }]);
    expect(historyOf([])).toEqual([]);
  });

  it("alertes détaillées : passage unique, le choix fait ensuite est gardé", async () => {
    await setState("prefs", { enabled: true, preview: "generic" });
    expect((await getPrefs()).preview).toBe("full");
    await setState("prefs", { enabled: true, preview: "generic", version: 2 });
    expect((await getPrefs()).preview).toBe("generic");
  });
});

describe("détail des alertes", () => {
  it("le briefing annonce la une et les mails à traiter", () => {
    const mail = (id: string, state: string) => ({ id, from: "Exemple", subject: `Objet ${id}`, date: "2027-01-12T07:00:00+01:00", summary: "x", state });
    const b = BriefingSchema.parse(JSON.parse(JSON.stringify(minimalBriefing("2027-01-12", { importantEmails: [mail("a", "urgent"), mail("b", "action"), mail("c", "info")] }))));
    expect(briefingText(b).body).toContain("2 mails à traiter, urgent : Objet a");
  });
  it("un but cite le buteur seulement si le fournisseur est à jour", () => {
    const m = (score: [number, number], events: unknown[]) => ({ id: "9", provider: "t", competition: { id: "1", name: "Ligue 1" }, kickoff: "2027-01-12T20:00:00Z", home: { id: "1", name: "PSG" }, away: { id: "2", name: "Adversaire" }, status: "live", score: { home: score[0], away: score[1] }, events }) as never;
    const goal = { id: "e", kind: "goal", side: "home", player: "Joueur Fictif", minute: 12 };
    const now = new Date("2027-01-12T20:30:00Z");
    const first = matchEvents(null, m([0, 0], []), false, DEFAULT_PREFS.sport, now).state;
    expect(matchEvents(first, m([1, 0], [goal]), false, DEFAULT_PREFS.sport, now).drafts[0].body).toBe("PSG 1 – 0 Adversaire · Joueur Fictif (12')");
    expect(matchEvents(first, m([2, 0], [goal]), false, DEFAULT_PREFS.sport, now).drafts[0].body).toBe("PSG 2 – 0 Adversaire");
  });
});

describe("accueil et dépôts", () => {
  it("complète un accueil ancien et retire les doublons", () => {
    const l = completeLayout({ blocks: [{ id: "psg", size: "L", hidden: false }, { id: "psg", size: "S", hidden: true }] });
    expect(l.blocks[0]).toEqual({ id: "psg", size: "L", hidden: false });
    expect(l.blocks.map((b) => b.id).sort()).toEqual([...HOME_IDS].sort());
  });
  it("compte les commits par semaine de Paris, semaines vides comprises", () => {
    // Dimanche 23 h 30 UTC = lundi à Paris.
    expect(chartWeeks(["2027-01-10T23:30:00Z", "2027-01-10T10:00:00Z", "2020-01-01T00:00:00Z"], 3, at("12:00")).map((w) => w.commits)).toEqual([0, 1, 1]);
  });
  it("classe les documents", () => {
    expect(documentsOf(["src/a.ts", "docs/audits/x.md", "docs/plan-A.md"], "https://github.com/a/b", "main").map((d) => [d.group, d.url])).toEqual([["Audits", "https://github.com/a/b/blob/main/docs/audits/x.md"], ["Plans et feuilles de route", "https://github.com/a/b/blob/main/docs/plan-A.md"]]);
  });
});
