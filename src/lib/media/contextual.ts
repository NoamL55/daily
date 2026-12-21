import type { WeatherCondition } from "../services/weather";

/**
 * Illustrations contextuelles des cartes (fonctions pures, sans réseau) : choix d'une ambiance météo
 * selon les conditions et l'heure (aube, jour, crépuscule, nuit), à partir des données Open-Meteo déjà
 * récupérées par src/lib/services/weather.ts.
 *
 * Chaque ambiance fournit :
 * - un dégradé CSS (toujours disponible, aucun téléchargement) ;
 * - un sujet Wikipédia thématique facultatif (`illustration`), à résoudre côté serveur par le moteur
 *   d'images si l'on veut une photo ; l'image est alors une illustration d'ambiance, jamais « la météo du jour ».
 */

export type DayPhase = "dawn" | "day" | "dusk" | "night";

export type WeatherScene = {
  key: `${WeatherCondition}-${DayPhase}`;
  phase: DayPhase;
  condition: WeatherCondition;
  /** Libellé court pour l'accessibilité (« Nuit dégagée », « Pluie au crépuscule »…). */
  label: string;
  /** Fond CSS prêt à l'emploi (background). */
  gradient: string;
  /** Couleur du texte lisible sur ce fond. */
  ink: "light" | "dark";
  /** Sujet d'illustration facultatif (page Wikipédia en français). */
  illustration: { wikipedia: string };
};

/** Données minimales nécessaires (compatibles avec le type Weather). */
export type SceneInput = {
  current: { condition: WeatherCondition; isDay: boolean };
  today?: { sunrise: string; sunset: string };
};

/** « AAAA-MM-JJTHH:MM » à l'heure de Paris, comparable aux heures locales renvoyées par Open-Meteo. */
export function parisLocalStamp(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function minutesOf(stamp: string): number | null {
  const m = /T(\d{2}):(\d{2})/.exec(stamp);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Phase de la journée : aube = 30 min avant → 45 min après le lever ; crépuscule = 45 min avant → 30 min après le coucher. */
export function dayPhase(input: SceneInput, now: Date = new Date()): DayPhase {
  const local = minutesOf(parisLocalStamp(now));
  const rise = input.today ? minutesOf(input.today.sunrise) : null;
  const set = input.today ? minutesOf(input.today.sunset) : null;
  if (local === null || rise === null || set === null) return input.current.isDay ? "day" : "night";
  if (local >= rise - 30 && local <= rise + 45) return "dawn";
  if (local >= set - 45 && local <= set + 30) return "dusk";
  if (local > rise + 45 && local < set - 45) return "day";
  return "night";
}

const LABEL: Record<WeatherCondition, string> = {
  clear: "Ciel dégagé",
  partly: "Éclaircies",
  cloudy: "Ciel couvert",
  fog: "Brouillard",
  rain: "Pluie",
  snow: "Neige",
  storm: "Orage",
};

const PHASE_LABEL: Record<DayPhase, string> = { dawn: "à l'aube", day: "en journée", dusk: "au crépuscule", night: "la nuit" };

/** Ciel de base par phase (haut → bas). */
const SKY: Record<DayPhase, [string, string]> = {
  dawn: ["#f6b38e", "#8fa9d6"],
  day: ["#5aa6ec", "#bfe1ff"],
  dusk: ["#3d3a78", "#f08a5d"],
  night: ["#0b1430", "#24345e"],
};

/** Voile apporté par la condition météo. */
const VEIL: Record<WeatherCondition, string | null> = {
  clear: null,
  partly: "rgba(255,255,255,0.18)",
  cloudy: "rgba(120,130,145,0.55)",
  fog: "rgba(200,205,210,0.6)",
  rain: "rgba(60,75,95,0.55)",
  snow: "rgba(235,240,248,0.55)",
  storm: "rgba(25,25,40,0.7)",
};

const SUBJECT: Record<WeatherCondition, Partial<Record<DayPhase, string>> & { default: string }> = {
  clear: { default: "Ciel", dawn: "Aube", dusk: "Coucher de soleil", night: "Ciel nocturne" },
  partly: { default: "Cumulus", dusk: "Coucher de soleil", night: "Ciel nocturne" },
  cloudy: { default: "Stratus (nuage)" },
  fog: { default: "Brouillard" },
  rain: { default: "Pluie" },
  snow: { default: "Neige" },
  storm: { default: "Orage" },
};

/** Ambiance visuelle à afficher sur la carte météo. */
export function weatherScene(input: SceneInput, now: Date = new Date()): WeatherScene {
  const phase = dayPhase(input, now);
  const condition = input.current.condition;
  const [top, bottom] = SKY[phase];
  const veil = VEIL[condition];
  const gradient = veil ? `linear-gradient(180deg, ${veil}, ${veil}), linear-gradient(180deg, ${top} 0%, ${bottom} 100%)` : `linear-gradient(180deg, ${top} 0%, ${bottom} 100%)`;
  const darkBackground = phase === "night" || phase === "dusk" || condition === "storm" || condition === "rain";
  const subject = SUBJECT[condition][phase] ?? SUBJECT[condition].default;
  return {
    key: `${condition}-${phase}`,
    phase,
    condition,
    label: `${LABEL[condition]} ${PHASE_LABEL[phase]}`,
    gradient,
    ink: darkBackground ? "light" : "dark",
    illustration: { wikipedia: `fr:${subject}` },
  };
}
