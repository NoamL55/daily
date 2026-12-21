import type { QuickTask } from "@/lib/planner/quick";
import type { TaskDraft } from "./TaskSheet";

/** Valeurs préremplies du formulaire (fonctions pures : saisie rapide et devoir depuis un cours de l'agenda). */

const LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Heure par défaut d'une échéance quand la saisie rapide ne donne qu'une date (affichée, modifiable). */
export const DEFAULT_DUE_TIME = "23:59";

export function quickToDraft(q: QuickTask): Partial<TaskDraft> {
  const base: Partial<TaskDraft> = { title: q.title, kind: q.kind, category: q.category };
  if (!q.date) return base;
  if (q.kind === "appointment") {
    return q.time ? { ...base, allDay: false, start: `${q.date}T${q.time}` } : { ...base, allDay: true, startDay: q.date, endDay: q.date };
  }
  return { ...base, due: `${q.date}T${q.time ?? DEFAULT_DUE_TIME}` };
}

/** `?devoir=1&matiere=…&prof=…&echeance=AAAA-MM-JJTHH:MM` (lien « Ajouter un devoir » d'un cours MyGES). */
export function homeworkDraft(params: { get(name: string): string | null }): Partial<TaskDraft> | null {
  if (params.get("devoir") !== "1") return null;
  const subject = (params.get("matiere") ?? "").trim().slice(0, 120);
  const teacher = (params.get("prof") ?? "").trim().slice(0, 120);
  const due = params.get("echeance") ?? "";
  return {
    kind: "homework",
    category: "school",
    title: subject ? `Devoir – ${subject}` : "Devoir",
    subject,
    description: teacher ? `Intervenant : ${teacher}` : "",
    due: LOCAL_RE.test(due) ? due : "",
  };
}

export const HOMEWORK_PARAMS = ["devoir", "matiere", "prof", "echeance"] as const;
