import { PGlite } from "@electric-sql/pglite";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setDatabase } from "@/lib/db/client";
import { createItem, deleteItem, getItem, listItems, restoreItem, updateItem } from "@/lib/planner/repo";
import { applyAgenda, accountStatus, connect, disconnect, storedCourses, storedData, syncMyges } from "@/lib/myges/sync";
import { decrypt, encrypt } from "@/lib/crypto";
import { normalizeAgenda, normalizeGrades, parseCoef } from "@/lib/myges/client";

let pg: PGlite;
beforeAll(async () => {
  process.env.DAILY_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  pg = new PGlite();
  setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
});
afterAll(async () => {
  setDatabase(null);
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("DROP TABLE IF EXISTS schema_versions, planner_items, myges_account, myges_events, myges_data, myges_runs, user_places, grade_entries, grade_subjects, grade_blocks, grade_settings CASCADE");
  setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
});

const now = new Date("2026-12-21T08:00:00Z");
const day = (d: number, h: number) => Date.parse(`2026-12-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}:00:00Z`);
const course = (id: number, d: number, h: number, room = "A101", campus = "NATION1") => ({ reservation_id: id, name: "Algorithmique", type: "Cours", modality: "Présentiel", start_date: day(d, h), end_date: day(d, h + 2), teacher: "M. Exemple", discipline: { name: "Algorithmique" }, rooms: [{ name: room, campus, color: "#123456" }] });

describe("tâches et événements manuels (persistance)", () => {
  it("crée, lit, modifie, supprime puis restaure", async () => {
    const c = await createItem({ kind: "homework", title: "Rendu TP", category: "school", dueAt: "2026-12-23T22:00:00Z", priority: "high", subtasks: [{ id: "a", title: "Partie 1", done: false }] });
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect((await getItem(c.item.id))?.title).toBe("Rendu TP");
    const u = await updateItem(c.item.id, { status: "done", subtasks: [{ id: "a", title: "Partie 1", done: true }] });
    expect(u && u.ok && u.item.status).toBe("done");
    expect(await deleteItem(c.item.id)).toBe(true);
    expect(await getItem(c.item.id)).toBeNull();
    expect(await restoreItem(c.item.id)).toBe(true);
    expect((await getItem(c.item.id))?.status).toBe("done");
  });

  it("refuse une saisie invalide (titre vide, fin avant début, lien non https)", async () => {
    expect((await createItem({ kind: "event", title: " " })).ok).toBe(false);
    expect((await createItem({ kind: "event", title: "x", startAt: "2026-12-22T10:00:00Z", endAt: "2026-12-22T09:00:00Z" })).ok).toBe(false);
    expect((await createItem({ kind: "event", title: "x", links: [{ label: "l", url: "http://exemple.fr" }] })).ok).toBe(false);
  });

  it("liste par période : événements datés, échéances, récurrents et tâches sans date", async () => {
    await createItem({ kind: "appointment", title: "Dentiste", startAt: "2026-12-22T09:00:00Z", endAt: "2026-12-22T10:00:00Z" });
    await createItem({ kind: "homework", title: "Devoir", dueAt: "2026-12-24T10:00:00Z" });
    await createItem({ kind: "study-session", title: "Révisions", startAt: "2026-12-01T18:00:00Z", recurrence: { freq: "weekly", interval: 1 } });
    await createItem({ kind: "personal-project", title: "Sans date" });
    await createItem({ kind: "event", title: "Hors période", startAt: "2027-02-01T09:00:00Z" });
    const items = await listItems(new Date("2026-12-21T00:00:00Z"), new Date("2026-12-28T00:00:00Z"));
    expect(items.map((i) => i.title).sort()).toEqual(["Dentiste", "Devoir", "Révisions", "Sans date"]);
  });
});

describe("synchronisation MyGES", () => {
  const from = new Date("2026-12-14T00:00:00Z");
  const to = new Date("2027-02-19T00:00:00Z");

  it("ajoute sans doublon, puis détecte un changement de salle et de campus", async () => {
    const first = await applyAgenda(normalizeAgenda([course(1, 22, 9), course(2, 23, 9)]), from, to, now);
    expect(first.added).toBe(2);
    const again = await applyAgenda(normalizeAgenda([course(1, 22, 9), course(2, 23, 9)]), from, to, now);
    expect(again).toMatchObject({ added: 0, unchanged: 2, changed: 0 });
    const moved = await applyAgenda(normalizeAgenda([course(1, 22, 9, "B204", "VOLTAIRE"), course(2, 23, 9)]), from, to, now);
    expect(moved.changed).toBe(1);
    const c1 = (await storedCourses(from, to)).find((c) => c.reservationId === "1")!;
    expect(c1.status).toBe("changed");
    expect(c1.room).toBe("B204");
    expect(c1.changes.map((x) => x.field)).toEqual(expect.arrayContaining(["salle", "campus"]));
    expect((await storedCourses(from, to)).length).toBe(2);
  });

  it("détecte un changement d'horaire", async () => {
    await applyAgenda(normalizeAgenda([course(1, 22, 9)]), from, to, now);
    await applyAgenda(normalizeAgenda([course(1, 22, 13)]), from, to, now);
    const c = (await storedCourses(from, to))[0];
    expect(c.changes.some((x) => x.field === "horaire")).toBe(true);
    expect(c.startAt).toBe(new Date(day(22, 13)).toISOString());
  });

  it("un cours futur qui disparaît est marqué annulé ; un cours passé non", async () => {
    await applyAgenda(normalizeAgenda([course(1, 18, 9), course(2, 23, 9)]), from, to, now);
    const r = await applyAgenda(normalizeAgenda([]), from, to, now);
    expect(r.cancelled).toBe(1);
    const all = await storedCourses(from, to);
    expect(all.find((c) => c.reservationId === "2")!.status).toBe("cancelled");
    expect(all.find((c) => c.reservationId === "1")!.status).not.toBe("cancelled");
  });

  it("les notes manuelles sur un cours ne sont jamais écrasées par la synchro", async () => {
    await applyAgenda(normalizeAgenda([course(1, 22, 9)]), from, to, now);
    const note = await createItem({ kind: "course-note", title: "Apporter l'ordinateur", externalId: "1", category: "school" });
    await applyAgenda(normalizeAgenda([course(1, 22, 13, "C1")]), from, to, now);
    expect(note.ok && (await getItem(note.item.id))?.title).toBe("Apporter l'ordinateur");
  });

  it("connexion : seul le jeton est stocké, chiffré ; le mot de passe n'apparaît nulle part en base", async () => {
    const fakeFetch = (async () => new Response(null, { status: 302, headers: { location: "comreseaugesskolae:/oauth2redirect#access_token=JETON-TEST&token_type=bearer&expires_in=560000" } })) as unknown as typeof fetch;
    const s = await connect("prenom.nom", "MotDePasseSecret!", fakeFetch);
    expect(s.status).toBe("connected");
    expect(s.username).toBe("prenom.nom");
    const dump = JSON.stringify((await pg.query("SELECT * FROM myges_account")).rows);
    expect(dump).not.toContain("MotDePasseSecret");
    expect(dump).not.toContain("JETON-TEST");
    expect(dump).not.toContain("prenom.nom");
  });

  it("identifiants refusés : erreur claire, rien n'est enregistré", async () => {
    const refuse = (async () => new Response(null, { status: 401 })) as unknown as typeof fetch;
    await expect(connect("x", "y", refuse)).rejects.toThrow(/refusés/);
    expect((await accountStatus()).status).toBe("disconnected");
  });

  it("session expirée : statut « expired », données précédentes conservées", async () => {
    const ok = (async () => new Response(null, { status: 302, headers: { location: "x:/y#access_token=T&token_type=bearer&expires_in=560000" } })) as unknown as typeof fetch;
    await connect("u", "p", ok);
    await applyAgenda(normalizeAgenda([course(1, 22, 9)]), from, to, now);
    const expired = (async () => new Response("<error/>", { status: 401 })) as unknown as typeof fetch;
    const r = await syncMyges(expired, now);
    expect(r.ok).toBe(false);
    expect((await accountStatus()).status).toBe("expired");
    expect((await storedCourses(from, to)).length).toBe(1);
  });

  it("MyGES indisponible : erreur, dernières données valides conservées", async () => {
    const ok = (async () => new Response(null, { status: 302, headers: { location: "x:/y#access_token=T&token_type=bearer&expires_in=560000" } })) as unknown as typeof fetch;
    await connect("u", "p", ok);
    await applyAgenda(normalizeAgenda([course(1, 22, 9)]), from, to, now);
    const down = (async () => { throw new Error("réseau"); }) as unknown as typeof fetch;
    const r = await syncMyges(down, now);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/ne répond pas/);
    expect((await storedCourses(from, to)).length).toBe(1);
    expect((await accountStatus()).status).toBe("error");
  });

  it("synchro complète : agenda, 204 = liste vide, notes avec coefficient « N.C. » non inventé", async () => {
    const ok = (async () => new Response(null, { status: 302, headers: { location: "x:/y#access_token=T&token_type=bearer&expires_in=560000" } })) as unknown as typeof fetch;
    await connect("u", "p", ok);
    const api = (async (url: string) => {
      const json = (result: unknown) => new Response(JSON.stringify({ response_code: 200, result }), { status: 200 });
      if (url.includes("/me/agenda")) return json([course(10, 22, 9)]);
      if (url.includes("/me/years")) return json([2025, 2026]);
      if (url.includes("/grades")) return json([{ course: "Maths", coef: "N.C.", grades: [14, "12,5"], exam: null, average: null }]);
      if (url.includes("/absences")) return new Response(null, { status: 204 });
      if (url.includes("nextProjectSteps")) return json([{ pro_name: "Projet annuel", psp_limit_date: day(30, 23), psp_desc: "<p>Livrable <b>final</b></p>" }]);
      if (url.includes("/me/news")) return json({ content: [{ ne_id: 5, title: "Info", date: day(20, 10), html: "<p>Bonjour</p>" }] });
      if (url.includes("/courses") || url.includes("/projects")) return new Response(null, { status: 204 });
      return new Response(null, { status: 404 });
    }) as unknown as typeof fetch;
    const r = await syncMyges(api, now);
    expect(r).toMatchObject({ ok: true, added: 1, partial: [] });
    const grades = await storedData<ReturnType<typeof normalizeGrades>>("grades");
    expect(grades?.data[0]).toMatchObject({ course: "Maths", coef: null, grades: [14, 12.5] });
    expect((await storedData<unknown[]>("absences"))?.data).toEqual([]);
    const projects = await storedData<Array<{ description: string }>>("projects");
    expect(projects?.data[0].description).toBe("Livrable final");
    expect((await accountStatus()).lastSyncAt).toBe(now.toISOString());
  });

  it("déconnexion : jeton effacé, purge optionnelle des données", async () => {
    const ok = (async () => new Response(null, { status: 302, headers: { location: "x:/y#access_token=T&token_type=bearer&expires_in=560000" } })) as unknown as typeof fetch;
    await connect("u", "p", ok);
    await applyAgenda(normalizeAgenda([course(1, 22, 9)]), from, to, now);
    await disconnect({ purge: true });
    expect((await accountStatus()).status).toBe("disconnected");
    expect((await storedCourses(from, to)).length).toBe(0);
  });
});

describe("chiffrement et normalisation", () => {
  it("chiffrement réversible, IV différent à chaque fois, altération détectée", () => {
    const a = encrypt("secret");
    expect(a).not.toBe(encrypt("secret"));
    expect(decrypt(a)).toBe("secret");
    const parts = a.split(".");
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("A") ? "BB" : "AA");
    expect(() => decrypt(parts.join("."))).toThrow();
  });
  it("coefficients", () => {
    expect(parseCoef("3.0")).toBe(3);
    expect(parseCoef("N.C.")).toBeNull();
    expect(parseCoef(2)).toBe(2);
  });
  it("cours à distance : pas de salle inventée", () => {
    const [e] = normalizeAgenda([{ ...course(1, 22, 9), rooms: null }]);
    expect(e.room).toBeUndefined();
    expect(e.campus).toBeUndefined();
  });
});

import { buildAgenda, expandRecurrence, workload } from "@/lib/planner/agenda";
describe("agenda unifié", () => {
  const base = { kind: "study-session" as const, title: "Révisions", category: "personal" as const, allDay: false, priority: "normal" as const, status: "todo" as const, subtasks: [], links: [], reminders: [], position: 0, id: "x", source: "manual" as const, createdAt: "", updatedAt: "" };
  it("récurrence hebdomadaire bornée à la période", () => {
    const occ = expandRecurrence({ ...base, startAt: "2026-12-01T18:00:00Z", endAt: "2026-12-01T19:00:00Z", recurrence: { freq: "weekly", interval: 1 } }, new Date("2026-12-14T00:00:00Z"), new Date("2026-12-29T00:00:00Z"));
    expect(occ.map((o) => o.start.toISOString().slice(0, 10))).toEqual(["2026-12-15", "2026-12-22"]);
  });
  it("récurrence quotidienne avec date de fin", () => {
    const occ = expandRecurrence({ ...base, startAt: "2026-12-20T07:00:00Z", recurrence: { freq: "daily", interval: 1, until: "2026-12-23T23:00:00Z" } }, new Date("2026-12-01T00:00:00Z"), new Date("2027-01-31T00:00:00Z"));
    expect(occ.length).toBe(4);
  });
  it("fusionne cours MyGES (avec notes manuelles) et éléments manuels, triés", () => {
    const entries = buildAgenda(
      [{ reservationId: "1", name: "Algo", startAt: "2026-12-22T09:00:00Z", endAt: "2026-12-22T11:00:00Z", room: "A1", status: "scheduled", changes: [] }],
      [{ ...base, kind: "course-note", title: "Apporter le PC", externalId: "1" }, { ...base, kind: "appointment", title: "Médecin", startAt: "2026-12-22T07:00:00Z" }, { ...base, kind: "homework", title: "TP", dueAt: "2026-12-23T22:00:00Z", estimateMinutes: 120 }],
      new Date("2026-12-21T00:00:00Z"),
      new Date("2026-12-28T00:00:00Z"),
    );
    expect(entries.map((e) => e.title)).toEqual(["Médecin", "Algo", "TP"]);
    expect(entries[1].notes).toEqual(["Apporter le PC"]);
    expect(entries[0].category).toBe("appointment");
  });
  it("charge de travail sur 7 jours", () => {
    const w = workload([{ ...base, kind: "homework", dueAt: "2026-12-23T22:00:00Z", estimateMinutes: 90 }, { ...base, kind: "homework", dueAt: "2026-12-23T10:00:00Z", estimateMinutes: 30, status: "done" }], new Date("2026-12-21T00:00:00Z"));
    expect(w.length).toBe(7);
    expect(w[2]).toEqual({ date: "2026-12-23", minutes: 90, count: 1 });
  });
  it("charge : une échéance à 23 h 30 à Paris compte pour ce jour, pas le lendemain", () => {
    const w = workload([{ ...base, kind: "homework", dueAt: "2026-12-23T22:30:00Z", estimateMinutes: 60 }], new Date("2026-12-21T12:00:00Z"));
    expect(w.find((x) => x.date === "2026-12-23")?.minutes).toBe(60);
    expect(w.find((x) => x.date === "2026-12-24")?.minutes).toBe(0);
  });
});

import { displayFile, fileName, normalizeCourseFiles } from "@/lib/myges/client";
describe("supports MyGES (forme réelle)", () => {
  it("nom = intitulé + extension, date de mise à jour", () => {
    const [f] = normalizeCourseFiles([{ id: "1001", type: "cours", label: "support exemple", category: "", extension: ".pdf", update_date: 1791390967711 }]);
    expect(f.name).toBe("support exemple.pdf");
    expect(f.date).toBe(new Date(1791390967711).toISOString());
  });
  it("extension non doublée, absence d'intitulé gérée", () => {
    expect(fileName("cours.pdf", ".pdf")).toBe("cours.pdf");
    expect(fileName("TP 1", "docx")).toBe("TP 1.docx");
    expect(fileName(undefined, ".pdf")).toBeUndefined();
  });
  it("réparation d'un support enregistré avec un nom générique", () => {
    const fixed = displayFile({ id: "1", name: "support-1", extra: { label: "Cours réseau", extension: ".pptx", update_date: 1791390967711 } });
    expect(fixed.name).toBe("Cours réseau.pptx");
  });
});
