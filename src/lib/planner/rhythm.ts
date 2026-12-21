/**
 * Rythme de la semaine : ce qu'est chaque jour quand rien d'autre n'est connu (ni cours MyGES, ni période posée).
 * Configuré côté serveur dans DAILY_WEEK_RHYTHM, par exemple :
 *   mon:work,tue:work,wed:work,thu:school,fri:school
 * Jours acceptés : mon…sun ou lun…dim ; valeurs : work/travail, school/ecole/école, rest/repos.
 * Un jour absent de la liste garde sa valeur par défaut (lundi à vendredi travail, week-end repos).
 * Fonction pure : la lecture de la variable se fait côté serveur (days.ts / day.ts).
 */
export type RhythmDay = "work" | "school" | "rest";
/** Index 0 = dimanche … 6 = samedi. */
export type WeekRhythm = readonly RhythmDay[];

export const DEFAULT_RHYTHM: WeekRhythm = ["rest", "work", "work", "work", "work", "work", "rest"];

const DAY_NAMES: Record<string, number> = {
  sun: 0, sunday: 0, dim: 0, dimanche: 0,
  mon: 1, monday: 1, lun: 1, lundi: 1,
  tue: 2, tuesday: 2, mar: 2, mardi: 2,
  wed: 3, wednesday: 3, mer: 3, mercredi: 3,
  thu: 4, thursday: 4, jeu: 4, jeudi: 4,
  fri: 5, friday: 5, ven: 5, vendredi: 5,
  sat: 6, saturday: 6, sam: 6, samedi: 6,
};

const VALUES: Record<string, RhythmDay> = { work: "work", travail: "work", school: "school", ecole: "school", rest: "rest", repos: "rest", off: "rest" };

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function parseWeekRhythm(raw: string | undefined | null): { rhythm: WeekRhythm; errors: string[]; configured: boolean } {
  const rhythm = [...DEFAULT_RHYTHM] as RhythmDay[];
  const errors: string[] = [];
  if (!raw || !raw.trim()) return { rhythm, errors, configured: false };
  for (const part of raw.split(/[,;]/)) {
    if (!part.trim()) continue;
    const [k, v] = part.split(/[:=]/).map((x) => fold(x ?? ""));
    const day = DAY_NAMES[k];
    const value = VALUES[v ?? ""];
    if (day === undefined || !value) {
      errors.push(`Entrée ignorée : « ${part.trim()} »`);
      continue;
    }
    rhythm[day] = value;
  }
  return { rhythm, errors, configured: true };
}

/** Jour du rythme pour une date AAAA-MM-JJ. */
export function rhythmOn(rhythm: WeekRhythm, date: string): RhythmDay {
  return rhythm[new Date(`${date}T12:00:00Z`).getUTCDay()] ?? "rest";
}
