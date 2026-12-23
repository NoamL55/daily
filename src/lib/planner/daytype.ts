import { holidayOn } from "../holidays";
import { DEFAULT_RHYTHM, rhythmOn, type RhythmDay, type WeekRhythm } from "./rhythm";

/**
 * Type d'une journée. Ordre de priorité (le premier qui s'applique l'emporte) :
 *   1. jour férié ;
 *   2. congé posé (appliqué même un jour d'école, mais signalé) ;
 *   3. cours MyGES réels ce jour-là (école confirmée ; une période de travail ou des vacances posées
 *      sur ce jour sont signalées, jamais appliquées contre MyGES) ;
 *   4. période d'école ou période de travail posée (semaine complète d'école ou d'entreprise),
 *      sur les jours ouvrés du rythme seulement ;
 *   5. vacances scolaires posées, puis celles du calendrier officiel (à confirmer) : pas d'école présumée (un jour « école » du rythme devient « vacances ») ;
 *   6. rythme de la semaine (DAILY_WEEK_RHYTHM ; défaut lundi–vendredi travail) ;
 *   7. repos.
 * Un jour « école » qui ne vient que du rythme ou d'une période est présumé : ses horaires ne sont pas publiés par MyGES.
 */
export type DayKind = "holiday" | "leave" | "school" | "work" | "vacation" | "rest";

/** D'où vient la décision (pour l'affichage et pour savoir si c'est confirmé). */
export type DayBasis = "holiday" | "leave" | "myges" | "school-period" | "work-period" | "vacation" | "rhythm";

export type DayType = {
  date: string;
  kind: DayKind;
  label: string;
  /** Raisons qui expliquent le choix (affichées à l'utilisateur). */
  reasons: string[];
  /** Situation à signaler (congé un jour d'école, période de travail contredite par MyGES…). */
  conflict?: string;
  basis?: DayBasis;
  /** Vrai si le type est déduit (rythme, période, vacances) et non confirmé par une source (férié, congé, MyGES). */
  presumed?: boolean;
};

/** `official` : calendrier national, que l'école du propriétaire ne suit pas forcément. */
type Range = { from: string; to: string; label?: string; official?: boolean };

export type DayInputs = {
  /** Jours (AAAA-MM-JJ) où MyGES a au moins un cours non annulé. */
  schoolCourseDays: Set<string>;
  /** Périodes d'école du calendrier d'alternance (inclusives). */
  schoolPeriods: Range[];
  /** Congés posés (inclusifs). */
  leaves: Range[];
  /** Semaines (ou périodes) complètes en entreprise (inclusives). */
  workPeriods?: Range[];
  /** Vacances scolaires (inclusives) : pas d'école présumée. */
  vacations?: Range[];
  /** Rythme de la semaine ; à défaut `workDays`, sinon lundi–vendredi travail. */
  rhythm?: WeekRhythm;
  /** Ancien réglage : jours travaillés (0 = dimanche). Ignoré si `rhythm` est fourni. */
  workDays?: number[];
};

const within = (d: string, r: Range) => d >= r.from && d <= r.to;
const named = (r: Range | undefined, fallback: string) => (r?.label ? `${fallback} (${r.label})` : fallback);

function rhythmOf(inputs: DayInputs): WeekRhythm {
  if (inputs.rhythm) return inputs.rhythm;
  if (inputs.workDays) return Array.from({ length: 7 }, (_, i) => (inputs.workDays!.includes(i) ? "work" : "rest")) as RhythmDay[];
  return DEFAULT_RHYTHM;
}

export function dayType(date: string, inputs: DayInputs): DayType {
  const holiday = holidayOn(date);
  if (holiday) return { date, kind: "holiday", label: `Férié : ${holiday}`, reasons: ["Jour férié"], basis: "holiday", presumed: false };

  const rhythmDay = rhythmOn(rhythmOf(inputs), date);
  const hasCourses = inputs.schoolCourseDays.has(date);
  const schoolPeriod = inputs.schoolPeriods.find((p) => within(date, p));
  const workPeriod = (inputs.workPeriods ?? []).find((p) => within(date, p));
  const vacation = (inputs.vacations ?? []).find((p) => within(date, p));
  // Une période posée ne couvre que les jours ouvrés du rythme (pas le week-end de repos).
  const workingDay = rhythmDay !== "rest";

  const leave = inputs.leaves.find((l) => within(date, l));
  if (leave) {
    const schoolReasons = [hasCourses ? "cours MyGES ce jour" : null, schoolPeriod && workingDay ? named(schoolPeriod, "période d'école") : null].filter(Boolean);
    return {
      date,
      kind: "leave",
      label: leave.label || "Congé",
      reasons: ["Congé posé"],
      conflict: schoolReasons.length ? `Tu as école ce jour-là (${schoolReasons.join(", ")}) : un congé ne s'applique normalement pas aux jours d'école.` : undefined,
      basis: "leave",
      presumed: false,
    };
  }

  if (hasCourses) {
    const conflict = workPeriod
      ? `${named(workPeriod, "Période de travail posée")}, mais MyGES publie des cours ce jour : les cours sont affichés.`
      : vacation && !vacation.official
        ? `${named(vacation, "Vacances scolaires posées")}, mais MyGES publie des cours ce jour : les cours sont affichés.`
        : undefined;
    return { date, kind: "school", label: "École", reasons: ["Cours MyGES ce jour"], conflict, basis: "myges", presumed: false };
  }

  if (workingDay && schoolPeriod) {
    return {
      date,
      kind: "school",
      label: "École",
      reasons: [named(schoolPeriod, "Période d'école posée"), "horaires non publiés par MyGES"],
      conflict: workPeriod ? `Une période de travail est aussi posée ce jour (${workPeriod.label ?? "sans titre"}) : la période d'école l'emporte.` : undefined,
      basis: "school-period",
      presumed: true,
    };
  }
  if (workingDay && workPeriod) {
    return { date, kind: "work", label: "Travail", reasons: [named(workPeriod, "Période de travail posée")], basis: "work-period", presumed: true };
  }

  if (vacation && rhythmDay === "school") {
    return { date, kind: "vacation", label: vacation.label || "Vacances scolaires", reasons: vacation.official ? ["Calendrier scolaire officiel", "aucun cours publié par MyGES ce jour", "à confirmer avec ton école"] : [named(vacation, "Vacances scolaires"), "pas d'école"], basis: "vacation", presumed: true };
  }

  if (rhythmDay === "school") {
    return { date, kind: "school", label: "École", reasons: ["Rythme de la semaine : école", "horaires non publiés par MyGES"], basis: "rhythm", presumed: true };
  }
  if (rhythmDay === "work") {
    return { date, kind: "work", label: "Travail", reasons: [vacation ? "Rythme de la semaine : travail (vacances scolaires)" : "Rythme de la semaine : travail"], basis: "rhythm", presumed: true };
  }
  return { date, kind: "rest", label: "Repos", reasons: [vacation ? "Repos (vacances scolaires)" : "Jour de repos du rythme"], basis: "rhythm", presumed: true };
}
