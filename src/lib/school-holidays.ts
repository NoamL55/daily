/**
 * Vacances scolaires officielles, premier et dernier jour inclus (la veille de la reprise).
 * Source : data.education.gouv.fr, jeu « fr-en-calendrier-scolaire », relevé le 2026-12-23.
 * Couvre jusqu'au printemps 2028. Au-delà, aucune date n'est supposée.
 */
export const SCHOOL_HOLIDAYS = {
  A: [
    ["2026-07-04", "2026-08-31", "Vacances d'Été"],
    ["2026-10-17", "2026-11-01", "Vacances de la Toussaint"],
    ["2026-12-19", "2027-01-03", "Vacances de Noël"],
    ["2027-02-13", "2027-02-28", "Vacances d'Hiver"],
    ["2027-04-10", "2027-04-25", "Vacances de Printemps"],
    ["2027-05-07", "2027-05-07", "Pont de l'Ascension"],
    ["2027-07-03", "2027-09-01", "Vacances d'Été"],
    ["2027-10-23", "2027-11-07", "Vacances de la Toussaint"],
    ["2027-12-18", "2028-01-02", "Vacances de Noël"],
    ["2028-02-19", "2028-03-05", "Vacances d'Hiver"],
    ["2028-04-22", "2028-05-08", "Vacances de Printemps"],
    ["2028-05-25", "2028-05-28", "Pont de l'Ascension"],
  ],
  B: [
    ["2026-07-04", "2026-08-31", "Vacances d'Été"],
    ["2026-10-17", "2026-11-01", "Vacances de la Toussaint"],
    ["2026-12-19", "2027-01-03", "Vacances de Noël"],
    ["2027-02-20", "2027-03-07", "Vacances d'Hiver"],
    ["2027-04-17", "2027-05-02", "Vacances de Printemps"],
    ["2027-05-07", "2027-05-07", "Pont de l'Ascension"],
    ["2027-07-03", "2027-09-01", "Vacances d'Été"],
    ["2027-10-23", "2027-11-07", "Vacances de la Toussaint"],
    ["2027-12-18", "2028-01-02", "Vacances de Noël"],
    ["2028-02-05", "2028-02-20", "Vacances d'Hiver"],
    ["2028-04-08", "2028-04-23", "Vacances de Printemps"],
    ["2028-05-25", "2028-05-28", "Pont de l'Ascension"],
  ],
  C: [
    ["2026-07-04", "2026-08-31", "Vacances d'Été"],
    ["2026-10-17", "2026-11-01", "Vacances de la Toussaint"],
    ["2026-12-19", "2027-01-03", "Vacances de Noël"],
    ["2027-02-06", "2027-02-21", "Vacances d'Hiver"],
    ["2027-04-03", "2027-04-18", "Vacances de Printemps"],
    ["2027-05-07", "2027-05-07", "Pont de l'Ascension"],
    ["2027-07-03", "2027-09-01", "Vacances d'Été"],
    ["2027-10-23", "2027-11-07", "Vacances de la Toussaint"],
    ["2027-12-18", "2028-01-02", "Vacances de Noël"],
    ["2028-02-12", "2028-02-27", "Vacances d'Hiver"],
    ["2028-04-15", "2028-05-01", "Vacances de Printemps"],
    ["2028-05-25", "2028-05-28", "Pont de l'Ascension"],
  ],
} as const;
export type SchoolZone = keyof typeof SCHOOL_HOLIDAYS;

/** Zone lue dans DAILY_SCHOOL_ZONE (A, B, C ou « aucune ») ; C par défaut. */
export function schoolZone(value = process.env.DAILY_SCHOOL_ZONE): SchoolZone | null {
  const v = (value ?? "").trim().toUpperCase();
  if (!v) return "C";
  return v === "A" || v === "B" || v === "C" ? v : null;
}

export type OfficialVacation = { from: string; to: string; label: string; official: true };
export function officialVacations(from: string, to: string, zone = schoolZone()): OfficialVacation[] {
  if (!zone) return [];
  return SCHOOL_HOLIDAYS[zone].filter(([a, b]) => a <= to && b >= from).map(([a, b, label]) => ({ from: a, to: b, label, official: true }));
}
