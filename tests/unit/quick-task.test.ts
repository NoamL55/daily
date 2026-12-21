import { describe, expect, it } from "vitest";
import { parseQuickTask } from "@/lib/planner/quick";

// Référence fixe : lundi 21 décembre 2026.
const TODAY = "2026-12-21";
const p = (s: string) => parseQuickTask(s, TODAY);

describe("saisie rapide en français", () => {
  it("exemple de référence : jour de la semaine et heure", () => {
    expect(p("Rendre mon projet vendredi à 18h")).toMatchObject({ title: "Rendre mon projet", date: "2026-12-25", time: "18:00", kind: "homework", category: "school" });
  });
  it("demain, sans heure", () => {
    expect(p("Réviser demain")).toMatchObject({ title: "Réviser", date: "2026-12-22", time: null, kind: "homework" });
  });
  it("après-demain à 18h30", () => {
    expect(p("Appeler maman après-demain à 18h30")).toMatchObject({ title: "Appeler maman", date: "2026-12-23", time: "18:30", kind: "personal-project", category: "personal" });
  });
  it("aujourd'hui et heure au format 9:15 ; rendez-vous", () => {
    expect(p("RDV dentiste aujourd'hui 9:15")).toMatchObject({ title: "RDV dentiste", date: TODAY, time: "09:15", kind: "appointment", category: "appointment" });
  });
  it("dans 3 jours", () => {
    expect(p("Exposé dans 3 jours")).toMatchObject({ title: "Exposé", date: "2026-12-24", kind: "homework" });
  });
  it("date 12/01 déjà passée cette année → l'an prochain, heure 9h", () => {
    expect(p("Partiel le 12/01 à 9h")).toMatchObject({ title: "Partiel", date: "2027-01-12", time: "09:00", kind: "homework" });
  });
  it("12/01/2027 et 31/12/2026 explicites", () => {
    expect(p("QCM 31/12/2026").date).toBe("2026-12-31");
    expect(p("QCM 12/01/2027").date).toBe("2027-01-12");
  });
  it("« le 5 janvier » sans année", () => {
    expect(p("Payer le loyer le 5 janvier")).toMatchObject({ title: "Payer le loyer", date: "2027-01-05", time: null });
  });
  it("un lundi cité un lundi désigne la semaine suivante ; tâche d'alternance", () => {
    expect(p("Réunion client lundi à 14h")).toMatchObject({ title: "Réunion client", date: "2026-12-28", time: "14:00", kind: "work-task", category: "work" });
  });
  it("« pour mercredi » : la liaison disparaît du titre", () => {
    expect(p("TP réseau pour mercredi")).toMatchObject({ title: "TP réseau", date: "2026-12-23", kind: "homework" });
  });
  it("sans date ni heure : titre inchangé", () => {
    expect(p("Acheter du pain")).toMatchObject({ title: "Acheter du pain", date: null, time: null, kind: "personal-project" });
  });
  it("dans 2 semaines ; le chiffre du titre n'est pas pris pour une heure", () => {
    expect(p("Lire le chapitre 3 dans 2 semaines")).toMatchObject({ title: "Lire le chapitre 3", date: "2027-01-04", time: null });
  });
  it("1er mars 2027 à midi", () => {
    expect(p("Dossier 1er mars 2027 midi")).toMatchObject({ title: "Dossier", date: "2027-03-01", time: "12:00" });
  });
  it("ce soir et « 18 h 30 » espacé", () => {
    expect(p("Rendre le TP ce soir 18 h 30")).toMatchObject({ title: "Rendre le TP", date: TODAY, time: "18:30", kind: "homework" });
  });
  it("vendredi prochain = le prochain vendredi", () => {
    expect(p("Devoir de maths vendredi prochain").date).toBe("2026-12-25");
  });
  it("date impossible : aucune date proposée", () => {
    expect(p("Examen 30/02").date).toBeNull();
  });
  it("garde la trace de ce qui a été reconnu", () => {
    expect(p("Rendre mon projet vendredi à 18h").recognized).toEqual(["vendredi", "à 18h"]);
  });
});

import { homeworkDraft, quickToDraft } from "@/components/sections/tasks/prefill";
import { homeworkHref } from "@/components/sections/agenda/shared";
import type { AgendaEntry } from "@/lib/planner/agenda";

describe("champs proposés au formulaire", () => {
  it("devoir : échéance date + heure ; sans heure, 23:59 affiché et modifiable", () => {
    expect(quickToDraft(p("Rendre mon projet vendredi à 18h"))).toEqual({ title: "Rendre mon projet", kind: "homework", category: "school", due: "2026-12-25T18:00" });
    expect(quickToDraft(p("Réviser demain")).due).toBe("2026-12-22T23:59");
  });
  it("rendez-vous : début à l'heure dite, ou journée entière sans heure", () => {
    expect(quickToDraft(p("RDV dentiste aujourd'hui 9:15"))).toMatchObject({ kind: "appointment", allDay: false, start: "2026-12-21T09:15" });
    expect(quickToDraft(p("RDV banque demain"))).toMatchObject({ allDay: true, startDay: "2026-12-22" });
  });
});

describe("ajouter un devoir depuis un cours de l'agenda", () => {
  const course = (id: string, title: string, start: string, status?: string): AgendaEntry => ({ key: `myges:${id}`, source: "myges", id, title, subject: title, teacher: "M. Exemple", category: "school", start, end: start, allDay: false, due: null, status });
  const now = course("1", "Réseaux", "2027-01-14T08:00:00.000Z");
  it("préremplit matière, intervenant et échéance au prochain cours de la même matière", () => {
    const href = homeworkHref(now, [now, course("2", "Algorithmique", "2027-01-15T08:00:00.000Z"), course("3", "Réseaux", "2027-01-21T13:00:00.000Z", "cancelled"), course("4", "Réseaux", "2027-01-28T08:00:00.000Z")])!;
    const params = new URL(href, "https://x").searchParams;
    expect(params.get("matiere")).toBe("Réseaux");
    expect(params.get("echeance")).toBe("2027-01-28T09:00");
    expect(homeworkDraft(params)).toEqual({ kind: "homework", category: "school", title: "Devoir – Réseaux", subject: "Réseaux", description: "Intervenant : M. Exemple", due: "2027-01-28T09:00" });
  });
  it("sans prochain cours connu : pas d'échéance inventée ; rien pour une entrée non MyGES", () => {
    const params = new URL(homeworkHref(now, [now])!, "https://x").searchParams;
    expect(params.has("echeance")).toBe(false);
    expect(homeworkDraft(params)?.due).toBe("");
    expect(homeworkHref({ ...now, source: "manual" }, [])).toBeNull();
    expect(homeworkDraft(new URLSearchParams("matiere=x"))).toBeNull();
  });
});
