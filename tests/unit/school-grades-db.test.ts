import { PGlite } from "@electric-sql/pglite";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setDatabase } from "@/lib/db/client";
import { createBlock, createEntry, createSubject, deleteBlock, deleteEntry, deleteSubject, importMygesGrades, loadGradeState, setGlobalWeighting, updateEntry, updateSubject } from "@/lib/grades/repo";
import { buildGradeBook } from "@/lib/grades/compute";
import { normalizeCourseFiles, normalizeCourses, normalizeProjects, type MygesGrade } from "@/lib/myges/client";
import { MAX_COURSES_PER_SYNC, connect, storedData, syncMyges, syncSchoolDocs, type CourseFilesPayload } from "@/lib/myges/sync";
import { relayMygesFile } from "@/lib/school/download";
import { contentDisposition, mimeOf, nameFromDisposition, safeFileName } from "@/lib/school/files";

let pg: PGlite;
const use = () => setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
beforeAll(async () => {
  process.env.DAILY_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  pg = new PGlite();
  use();
});
afterAll(async () => {
  setDatabase(null);
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("DROP TABLE IF EXISTS planner_items, myges_account, myges_events, myges_data, myges_runs, user_places, grade_entries, grade_subjects, grade_blocks, grade_settings CASCADE");
  use();
});

const now = new Date("2026-12-21T08:00:00Z");
const g = (course: string, grades: number[], exam: number | null = null, over: Partial<MygesGrade> = {}): MygesGrade => ({ course, coef: null, ects: null, grades, exam, average: null, ...over });
const okLogin = (async () => new Response(null, { status: 302, headers: { location: "x:/y#access_token=T&token_type=bearer&expires_in=560000" } })) as unknown as typeof fetch;
const json = (result: unknown) => new Response(JSON.stringify({ response_code: 200, result }), { status: 200 });

describe("import des notes MyGES dans le carnet", () => {
  it("crée les matières (trimestre déduit, coef « N.C. » laissé vide) et les notes avec clé stable", async () => {
    const s = await importMygesGrades([g("T1 - architecture et programmation assembleur", [12, 14], 9, { coef: 3, ects: 4 }), g("E2 - sécurité wifi", []), g("T2 - linux administration", [], null, { coef: null })]);
    expect(s).toMatchObject({ createdSubjects: 3, added: 3 });
    const st = await loadGradeState();
    const asm = st.subjects.find((x) => x.name.startsWith("T1"))!;
    expect(asm).toMatchObject({ trimester: 1, mygesCoef: 3, mygesEcts: 4, coef: null });
    expect(st.subjects.find((x) => x.name.startsWith("E2"))!.trimester).toBeNull();
    expect(st.subjects.find((x) => x.name.startsWith("T2"))!.mygesCoef).toBeNull();
    expect(st.entries.filter((e) => e.subjectId === asm.id).map((e) => [e.kind, e.value, e.source])).toEqual([["cc", 12, "myges"], ["cc", 14, "myges"], ["partiel", 9, "myges"]]);
  });

  it("réimport : aucun doublon, valeur mise à jour, note disparue retirée", async () => {
    await importMygesGrades([g("Algo", [10, 11], 12)]);
    const again = await importMygesGrades([g("Algo", [10, 11], 12)]);
    expect(again).toMatchObject({ added: 0, updated: 0, unchanged: 3, createdSubjects: 0 });
    const changed = await importMygesGrades([g("Algo", [10], 15)]);
    expect(changed).toMatchObject({ updated: 1, removed: 1, unchanged: 1 });
    expect((await loadGradeState()).entries.map((e) => e.value).sort()).toEqual([10, 15]);
  });

  it("ne touche jamais aux notes manuelles ni aux réglages de l'utilisateur", async () => {
    await importMygesGrades([g("T1 - réseaux", [8], null, { coef: 2 })]);
    const subj = (await loadGradeState()).subjects[0];
    const block = await createBlock({ name: "Bloc réseaux", trimester: 1 });
    expect(block.ok).toBe(true);
    if (!block.ok) return;
    await updateSubject(subj.id, { name: "Réseaux (renommée)", blockId: block.value.id, coef: 5, trimester: 2, weighting: { mode: "cc-exam", ccPercent: 30 }, hidden: false });
    const manual = await createEntry({ subjectId: subj.id, label: "Oral perso", kind: "oral", value: 17, date: "2026-12-01" });
    expect(manual.ok).toBe(true);
    const myges = (await loadGradeState()).entries.find((e) => e.source === "myges")!;
    await updateEntry(myges.id, { kind: "projet", label: "Projet réseau" });

    await importMygesGrades([g("T1 - réseaux", [9], 11, { coef: 4, teacher: "M. Exemple" })]);
    const st = await loadGradeState();
    const s = st.subjects[0];
    expect(s).toMatchObject({ name: "Réseaux (renommée)", blockId: block.value.id, coef: 5, mygesCoef: 4, trimester: 2, weighting: { mode: "cc-exam", ccPercent: 30 }, teacher: "M. Exemple" });
    expect(st.entries.find((e) => e.label === "Oral perso")).toMatchObject({ value: 17, source: "manual", date: "2026-12-01" });
    expect(st.entries.find((e) => e.id === myges.id)).toMatchObject({ value: 9, kind: "projet", label: "Projet réseau" });
  });

  it("une note MyGES ne se modifie (valeur) ni ne se supprime ; une note manuelle oui", async () => {
    await importMygesGrades([g("Algo", [10])]);
    const st = await loadGradeState();
    const myges = st.entries[0];
    expect(await updateEntry(myges.id, { value: 20 })).toMatchObject({ ok: false, status: 409 });
    expect(await deleteEntry(myges.id)).toMatchObject({ ok: false, status: 409 });
    const m = await createEntry({ subjectId: st.subjects[0].id, label: "TP", kind: "tp", value: 15 });
    if (!m.ok) throw new Error("création refusée");
    expect(await updateEntry(m.value.id, { value: 16 })).toMatchObject({ ok: true, value: { value: 16 } });
    expect(await updateEntry(m.value.id, { value: 25 })).toMatchObject({ ok: false, status: 422 });
    expect(await deleteEntry(m.value.id)).toMatchObject({ ok: true });
  });

  it("matières : suppression refusée si MyGES, permise si manuelle ; bloc supprimé = matières sans bloc", async () => {
    await importMygesGrades([g("Algo", [])]);
    const subj = (await loadGradeState()).subjects[0];
    expect(await deleteSubject(subj.id)).toMatchObject({ ok: false, status: 409 });
    const manual = await createSubject({ name: "Atelier perso", trimester: 3, coef: 1 });
    if (!manual.ok) throw new Error("création refusée");
    const b = await createBlock({ name: "Bloc", ectsTarget: 12 });
    if (!b.ok) throw new Error("bloc refusé");
    await updateSubject(manual.value.id, { blockId: b.value.id });
    expect(await deleteBlock(b.value.id)).toMatchObject({ ok: true });
    expect((await loadGradeState()).subjects.find((s) => s.id === manual.value.id)?.blockId).toBeNull();
    expect(await deleteSubject(manual.value.id)).toMatchObject({ ok: true });
  });

  it("validation : 422 détaillé (bloc inexistant, matière inexistante, pondération invalide)", async () => {
    const r = await createSubject({ name: "X", blockId: "inconnu" });
    expect(r).toMatchObject({ ok: false, status: 422 });
    expect(await createEntry({ subjectId: "inconnu", label: "x", kind: "cc", value: 1 })).toMatchObject({ ok: false, status: 422 });
    const w = await setGlobalWeighting({ weighting: { mode: "custom", percents: { cc: 10 } } });
    expect(w.ok).toBe(false);
    if (!w.ok) expect(w.details?.[0]).toMatch(/100 %/);
  });

  it("réglage global persistant et appliqué aux calculs", async () => {
    await importMygesGrades([g("Algo", [16], 8, { coef: 1 })]);
    expect((await loadGradeState()).weighting).toEqual({ mode: "cc-exam", ccPercent: 50 });
    await setGlobalWeighting({ weighting: { mode: "cc-exam", ccPercent: 40 } });
    const st = await loadGradeState();
    expect(buildGradeBook(st.blocks, st.subjects, st.entries, st.weighting).general.average).toBe(11.2);
  });

  it("la synchro complète importe les notes dans le carnet", async () => {
    await connect("u", "p", okLogin);
    const api = (async (url: string) => {
      if (url.includes("/me/agenda")) return json([]);
      if (url.includes("/me/years")) return json([2026]);
      if (url.includes("/grades")) return json([{ course: "T1 - algo", coef: "2", grades: [13], exam: null, average: null }]);
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;
    const r = await syncMyges(api, now);
    expect(r).toMatchObject({ ok: true, partial: [] });
    expect((await loadGradeState()).entries.map((e) => e.value)).toEqual([13]);
  });
});

describe("cours de l'année, supports et projets", () => {
  it("normalisation défensive : identifiants sûrs, champs inconnus gardés à part", () => {
    const c = normalizeCourses([{ rc_id: 123, name: "T1 - linux", teacher: "Mme X", coef: "N.C.", ects: "3", trimester: "Trimestre 1", has_documents: true }, { name: "sans id" }, { rc_id: "../x" }]);
    expect(c).toEqual([{ rcId: "123", name: "T1 - linux", teacher: "Mme X", coef: null, ects: 3, trimester: "Trimestre 1", hasDocuments: true, syllabusId: undefined }]);
    const f = normalizeCourseFiles({ content: [{ oc_id: 7, title: "Cours 1.pdf", date: 1766300000000, size: 2048, author: "X" }] });
    expect(f[0]).toMatchObject({ id: "7", name: "Cours 1.pdf", size: 2048, extra: { author: "X" } });
    expect(f[0].date).toMatch(/^20/);
    const p = normalizeProjects([{ pro_id: 9, name: "Projet annuel", course_name: "T2 - projet annuel", groups: [{ group_name: "Groupe 4" }], steps: [{ psp_id: 2, psp_number: 2, psp_limit_date: 1767000000000, psp_desc: "<p>Rendu</p>" }, { psp_id: 1, psp_number: 1, psp_limit_date: 1766000000000 }], project_files: [{ pf_id: 55, pf_title: "Sujet.pdf" }] }]);
    expect(p[0]).toMatchObject({ id: "9", name: "Projet annuel", group: "Groupe 4", files: [{ id: "55", name: "Sujet.pdf" }] });
    expect(p[0].steps.map((s) => s.title)).toEqual(["Étape 1", "Étape 2"]);
    expect(p[0].steps[1].description).toBe("Rendu");
  });

  it("au plus 40 cours par synchro, supports non rappelés avant 24 h", async () => {
    const calls: string[] = [];
    const courses = Array.from({ length: 45 }, (_, i) => ({ rc_id: i + 1, name: `Cours ${i + 1}`, has_documents: true }));
    const api = (async (url: string) => {
      calls.push(url);
      if (url.endsWith("/courses")) return json(courses);
      if (url.endsWith("/files")) return json([{ oc_id: 1, name: "a.pdf" }]);
      if (url.endsWith("/projects")) return json([]);
      return new Response(null, { status: 404 });
    }) as unknown as typeof fetch;
    const token = { accessToken: "T", tokenType: "bearer", expiresAt: "2027-01-01T00:00:00Z" };
    expect(await syncSchoolDocs(token, 2026, api, now)).toEqual([]);
    expect(calls.filter((u) => u.endsWith("/files")).length).toBe(MAX_COURSES_PER_SYNC);
    calls.length = 0;
    await syncSchoolDocs(token, 2026, api, new Date(now.getTime() + 3600_000));
    expect(calls.filter((u) => u.endsWith("/files")).length).toBe(5); // les 5 restants seulement
    calls.length = 0;
    await syncSchoolDocs(token, 2026, api, new Date(now.getTime() + 25 * 3600_000));
    expect(calls.filter((u) => u.endsWith("/files")).length).toBe(40);
    const stored = await storedData<CourseFilesPayload>("course-files");
    expect(Object.keys(stored!.data.byCourse).length).toBe(45);
  });

  it("échec d'une liste de supports : synchro partielle, anciens supports gardés", async () => {
    const token = { accessToken: "T", tokenType: "bearer", expiresAt: "2027-01-01T00:00:00Z" };
    const ok = (async (url: string) => (url.endsWith("/courses") ? json([{ rc_id: 1, name: "A", has_documents: true }]) : url.endsWith("/files") ? json([{ oc_id: 3, name: "x.pdf" }]) : json([]))) as unknown as typeof fetch;
    await syncSchoolDocs(token, 2026, ok, now);
    const bad = (async (url: string) => (url.endsWith("/courses") ? json([{ rc_id: 1, name: "A", has_documents: true }]) : url.endsWith("/files") ? new Response("x", { status: 500 }) : json([]))) as unknown as typeof fetch;
    const failed = await syncSchoolDocs(token, 2026, bad, new Date(now.getTime() + 25 * 3600_000));
    expect(failed).toEqual(["supports (1 cours)"]);
    const stored = await storedData<CourseFilesPayload>("course-files");
    expect(stored!.data.byCourse["1"].files[0].name).toBe("x.pdf");
  });
});

describe("téléchargement relayé", () => {
  it("nom, type MIME déduit de l'extension, en-têtes privés, aucun stockage", async () => {
    await connect("u", "p", okLogin);
    const token = { accessToken: "T", tokenType: "bearer", expiresAt: "2027-01-01T00:00:00Z" };
    await syncSchoolDocs(token, 2026, (async (url: string) => (url.endsWith("/courses") ? json([{ rc_id: 12, name: "A", has_documents: true }]) : url.endsWith("/files") ? json([{ oc_id: 34, name: "Chapitre 1 été.pdf" }]) : json([]))) as unknown as typeof fetch, now);
    const before = (await pg.query("SELECT count(*)::int AS n FROM myges_data")).rows;
    const upstream = (async (url: string) => {
      expect(url).toBe("https://api.kordis.fr/me/12/files/34");
      return new Response("%PDF-1.4 contenu", { status: 200, headers: { "content-type": "text/html", "content-length": "16" } });
    }) as unknown as typeof fetch;
    const r = await relayMygesFile("cours", ["12", "34"], upstream);
    if (!(r instanceof Response)) throw new Error(r.error);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("content-disposition")).toContain("filename*=UTF-8''Chapitre%201%20%C3%A9t%C3%A9.pdf");
    expect(await r.text()).toBe("%PDF-1.4 contenu");
    expect((await pg.query("SELECT count(*)::int AS n FROM myges_data")).rows).toEqual(before);
  });

  it("jeton expiré : 401 avec message de reconnexion ; trop gros : 413 ; identifiant invalide : 400", async () => {
    await connect("u", "p", okLogin);
    const expired = (async () => new Response("", { status: 401 })) as unknown as typeof fetch;
    expect(await relayMygesFile("projet", ["5"], expired)).toMatchObject({ ok: false, status: 401, error: expect.stringMatching(/reconnecte/) });
    const huge = (async () => new Response("x", { status: 200, headers: { "content-length": String(300 * 1024 * 1024) } })) as unknown as typeof fetch;
    expect(await relayMygesFile("projet", ["5"], huge)).toMatchObject({ ok: false, status: 413 });
    expect(await relayMygesFile("cours", ["../etc", "1"])).toMatchObject({ ok: false, status: 400 });
    expect(await relayMygesFile("autre", ["1"])).toMatchObject({ ok: false, status: 404 });
  });

  it("outils de nom de fichier", () => {
    expect(mimeOf("TP.DOCX")).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    expect(mimeOf("page.html")).toBe("application/octet-stream");
    expect(safeFileName("../../a/b:c.pdf")).toBe(".. .. a b c.pdf");
    expect(contentDisposition('é"x.pdf')).toMatch(/^attachment; filename="e x\.pdf"|^attachment; filename="e_x\.pdf"/);
    expect(nameFromDisposition("attachment; filename*=UTF-8''r%C3%A9seau.pdf")).toBe("réseau.pdf");
    expect(nameFromDisposition('attachment; filename="a.zip"')).toBe("a.zip");
  });
});
