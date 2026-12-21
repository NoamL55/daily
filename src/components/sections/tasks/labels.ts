import type { PlannerItem } from "@/lib/planner/schema";

export type EditableKind = Exclude<PlannerItem["kind"], "course-note">;

export const KIND_LABEL: Record<EditableKind, string> = {
  homework: "Devoir",
  appointment: "Rendez-vous",
  "work-task": "Tâche professionnelle",
  "personal-project": "Projet personnel",
  "study-session": "Session de travail",
  event: "Événement",
  holiday: "Vacances personnelles",
  leave: "Congé",
  "school-period": "Période d'école (alternance)",
  "work-period": "Période en entreprise (alternance)",
  vacation: "Vacances scolaires",
};

/** Types qui décrivent une journée entière ou une période (posés « journée entière » par défaut). */
export const PERIOD_KINDS: ReadonlyArray<EditableKind> = ["holiday", "leave", "school-period", "work-period", "vacation"];

/** Catégorie proposée quand on choisit un type (modifiable ensuite). */
export const KIND_DEFAULT_CATEGORY: Record<EditableKind, PlannerItem["category"]> = {
  homework: "school",
  appointment: "appointment",
  "work-task": "work",
  "personal-project": "personal",
  "study-session": "school",
  event: "leisure",
  holiday: "holiday",
  leave: "holiday",
  "school-period": "school",
  "work-period": "work",
  vacation: "holiday",
};

export const CATEGORY_LABEL: Record<PlannerItem["category"], string> = {
  school: "École",
  work: "Alternance",
  appointment: "Rendez-vous",
  task: "Tâche",
  leisure: "Loisir",
  holiday: "Vacances, congés",
  personal: "Personnel",
};

export const CATEGORY_COLOR: Record<PlannerItem["category"], string> = {
  school: "#a56bff",
  work: "#4c8dff",
  appointment: "#ff9d3d",
  task: "#2fd08f",
  leisure: "#ff5c9a",
  holiday: "#e8b84a",
  personal: "#94a3b8",
};

export const PRIORITY_LABEL: Record<PlannerItem["priority"], string> = { low: "Basse", normal: "Normale", high: "Haute", urgent: "Urgente" };
export const PRIORITY_COLOR: Record<PlannerItem["priority"], string> = { low: "var(--fg-3)", normal: "var(--info)", high: "var(--warn)", urgent: "var(--bad)" };
export const STATUS_LABEL: Record<PlannerItem["status"], string> = { todo: "À faire", doing: "En cours", done: "Terminé", cancelled: "Annulé" };
export const KANBAN_COLUMNS: Array<PlannerItem["status"]> = ["todo", "doing", "done"];

export const WEEKDAY_OPTIONS = [
  { value: 1, label: "Lun" },
  { value: 2, label: "Mar" },
  { value: 3, label: "Mer" },
  { value: 4, label: "Jeu" },
  { value: 5, label: "Ven" },
  { value: 6, label: "Sam" },
  { value: 0, label: "Dim" },
];

/** Échéance utilisée pour le tri : échéance, sinon début. */
export const sortKey = (i: PlannerItem) => Date.parse(i.dueAt ?? i.startAt ?? "9999-12-31T00:00:00Z");
