import { holidayOn } from "../holidays";

/**
 * Type d'une journée, par ordre de priorité :
 * 1. jour férié ; 2. congé posé (prioritaire sur tout, mais signalé s'il tombe un jour d'école) ;
 * 3. école (cours MyGES ce jour-là ou période d'école du calendrier d'alternance) ;
 * 4. travail (lundi au vendredi par défaut) ; 5. repos (week-end).
 */
export type DayKind = "holiday" | "leave" | "school" | "work" | "rest";

export type DayType = {
  date: string;
  kind: DayKind;
  label: string;
  /** Raisons qui expliquent le choix (affichées à l'utilisateur). */
  reasons: string[];
  /** Congé posé un jour d'école : autorisé mais à signaler. */
  conflict?: string;
};

export type DayInputs = {
  /** Jours (AAAA-MM-JJ) où MyGES a au moins un cours non annulé. */
  schoolCourseDays: Set<string>;
  /** Périodes d'école du calendrier d'alternance (inclusives). */
  schoolPeriods: Array<{ from: string; to: string; label?: string }>;
  /** Congés posés (inclusifs). */
  leaves: Array<{ from: string; to: string; label?: string }>;
  /** Jours travaillés par défaut (0 = dimanche). */
  workDays?: number[];
};

const within = (d: string, r: { from: string; to: string }) => d >= r.from && d <= r.to;
const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

export function dayType(date: string, inputs: DayInputs): DayType {
  const holiday = holidayOn(date);
  if (holiday) return { date, kind: "holiday", label: `Férié : ${holiday}`, reasons: ["Jour férié"] };

  const period = inputs.schoolPeriods.find((p) => within(date, p));
  const hasCourses = inputs.schoolCourseDays.has(date);
  const school = hasCourses || Boolean(period);
  const schoolReasons = [hasCourses ? "Cours MyGES ce jour" : null, period ? `Calendrier d'alternance${period.label ? ` (${period.label})` : ""}` : null].filter((x): x is string => Boolean(x));

  const leave = inputs.leaves.find((l) => within(date, l));
  if (leave) {
    return {
      date,
      kind: "leave",
      label: leave.label || "Congé",
      reasons: ["Congé posé"],
      conflict: school ? `Tu as école ce jour-là (${schoolReasons.join(", ")}) : un congé ne s'applique normalement pas aux jours d'école.` : undefined,
    };
  }
  if (school) return { date, kind: "school", label: "École", reasons: schoolReasons };
  const workDays = inputs.workDays ?? [1, 2, 3, 4, 5];
  if (workDays.includes(weekday(date))) return { date, kind: "work", label: "Travail", reasons: ["Jour travaillé par défaut"] };
  return { date, kind: "rest", label: "Repos", reasons: ["Week-end"] };
}
