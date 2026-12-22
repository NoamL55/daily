import type { Match, MatchEvent, MatchEventKind, MatchStatus, ProviderId } from "@/lib/football/types";

/* Utilitaires d'affichage du modèle football, utilisables côté serveur comme côté client. */

export const TZ = "Europe/Paris";

export type PsgResult = "W" | "D" | "L";

export const MATCH_STATUS: Record<MatchStatus, { label: string; color: string }> = {
  scheduled: { label: "À venir", color: "var(--info)" },
  live: { label: "En cours", color: "var(--bad)" },
  halftime: { label: "Mi-temps", color: "var(--warn)" },
  finished: { label: "Terminé", color: "var(--fg-3)" },
  postponed: { label: "Reporté", color: "var(--warn)" },
  cancelled: { label: "Annulé", color: "var(--bad)" },
  unknown: { label: "Statut non communiqué", color: "var(--fg-3)" },
};

export const RESULT_META: Record<PsgResult, { label: string; short: string; color: string }> = {
  W: { label: "Victoire", short: "V", color: "var(--ok)" },
  D: { label: "Nul", short: "N", color: "var(--warn)" },
  L: { label: "Défaite", short: "D", color: "var(--bad)" },
};

export function isLive(m: Pick<Match, "status">): boolean {
  return m.status === "live" || m.status === "halftime";
}

function valid(iso: string): Date | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

const fmtLong = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fmtShort = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
const fmtDate = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
const fmtTime = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const fmtMonth = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, month: "long", year: "numeric" });

export function parisLongDay(iso: string): string {
  const d = valid(iso);
  return d ? fmtLong.format(d) : "Date non communiquée";
}
export function parisShortDay(iso: string): string {
  const d = valid(iso);
  return d ? fmtShort.format(d) : "Date inconnue";
}
export function parisDate(iso: string): string {
  const d = valid(iso);
  return d ? fmtDate.format(d) : "Date inconnue";
}
export function parisTime(iso: string): string {
  const d = valid(iso);
  return d ? fmtTime.format(d) : "--:--";
}
export function parisMonth(iso: string): string {
  const d = valid(iso);
  if (!d) return "Date inconnue";
  const t = fmtMonth.format(d);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Libellé de la journée ou du tour, tel que fourni. */
export function roundLabel(round?: string): string | null {
  if (!round) return null;
  return /^\d+$/.test(round) ? `Journée ${round}` : round;
}

export function initials(name: string, short?: string): string {
  if (short?.trim()) return short.trim().slice(0, 4).toUpperCase();
  const words = name.replace(/[^\p{L}\s]/gu, " ").split(/\s+/).filter(Boolean);
  if (words.length >= 2) return words.slice(0, 3).map((w) => w[0]).join("").toUpperCase();
  return name.replace(/[^\p{L}]/gu, "").slice(0, 3).toUpperCase();
}

/** Résultat du point de vue d'un camp, seulement pour un match terminé dont le score est fourni. */
export function resultFor(m: Match, side: "home" | "away" | null): PsgResult | null {
  if (!side || m.status !== "finished" || !m.score) return null;
  const mine = m.score[side];
  const theirs = m.score[side === "home" ? "away" : "home"];
  return mine > theirs ? "W" : mine < theirs ? "L" : "D";
}

export function minuteLabel(e: Pick<MatchEvent, "minute" | "extraMinute">): string {
  if (e.minute === undefined) return "–";
  return e.extraMinute ? `${e.minute}+${e.extraMinute}′` : `${e.minute}′`;
}

export const EVENT_LABEL: Record<MatchEventKind, string> = {
  goal: "But",
  "own-goal": "But contre son camp",
  "penalty-goal": "But sur penalty",
  "penalty-missed": "Penalty manqué",
  yellow: "Carton jaune",
  "second-yellow": "Second carton jaune",
  red: "Carton rouge",
  substitution: "Remplacement",
  var: "Arbitrage vidéo",
  kickoff: "Coup d'envoi",
  halftime: "Mi-temps",
  fulltime: "Fin du match",
  other: "Événement",
};

/**
 * Joueurs entrant et sortant d'un remplacement. Le modèle commun place le sortant dans `related`,
 * mais TheSportsDB y met l'entrant : on respecte la convention de chaque fournisseur.
 */
/**
 * Sens d'un remplacement. TheSportsDB ne documente pas lequel des deux joueurs entre :
 * on affiche alors les deux noms sans flèche plutôt que de risquer d'inverser.
 */
export function substitution(e: MatchEvent, provider: ProviderId): { in?: string; out?: string; players?: string[] } {
  if (provider === "thesportsdb") return { players: [e.player, e.related].filter((x): x is string => Boolean(x)) };
  return { in: e.player, out: e.related };
}

export function isGoal(kind: MatchEventKind): boolean {
  return kind === "goal" || kind === "penalty-goal" || kind === "own-goal";
}

const STAT_LABELS: Array<[RegExp, string, string?]> = [
  [/possession/i, "Possession", "%"],
  [/^(total[ _]?)?shots$|total shots|shots total/i, "Tirs"],
  [/shots on (goal|target)/i, "Tirs cadrés"],
  [/shots off (goal|target)/i, "Tirs non cadrés"],
  [/blocked shots/i, "Tirs contrés"],
  [/shots inside ?box/i, "Tirs dans la surface"],
  [/shots outside ?box/i, "Tirs hors de la surface"],
  [/corner/i, "Corners"],
  [/fouls/i, "Fautes"],
  [/offsides?/i, "Hors-jeu"],
  [/yellow/i, "Cartons jaunes"],
  [/red/i, "Cartons rouges"],
  [/goalkeeper saves|saves/i, "Arrêts"],
  [/passes %|pass(es)? accuracy|passes accurate %/i, "Précision des passes", "%"],
  [/passes accurate|accurate passes/i, "Passes réussies"],
  [/total passes|^passes$/i, "Passes"],
  [/expected[ _]goals|^xg$/i, "Buts attendus (xG)"],
  [/goals prevented/i, "Buts évités"],
];

/** Traduit les libellés de statistiques connus ; laisse les autres tels que fournis. */
export function statLabel(key: string, label: string): { label: string; unit?: string } {
  const source = label || key;
  for (const [re, fr, unit] of STAT_LABELS) if (re.test(source)) return { label: fr, unit };
  return { label: source };
}

/** Traduit les mentions de qualification les plus courantes d'un classement. */
export function qualificationLabel(description: string): string {
  const d = description.toLowerCase();
  if (/relegation/.test(d) && /play/.test(d)) return "Barrage de relégation";
  if (/relegat/.test(d)) return "Relégation";
  if (/eliminated/.test(d)) return "Éliminé";
  if (/champions league/.test(d) && /qualif/.test(d)) return "Qualifications de la Ligue des champions";
  if (/champions league/.test(d)) return "Ligue des champions";
  if (/conference league/.test(d)) return "Ligue Conférence";
  if (/europa league/.test(d)) return "Ligue Europa";
  if (/round of 16|1\/8/.test(d)) return "Huitièmes de finale";
  if (/knockout|play-?off/.test(d)) return "Barrages";
  if (/promotion/.test(d)) return "Promotion";
  return description;
}

export function qualificationColor(description: string): string {
  const d = description.toLowerCase();
  if (/relegat|eliminated/.test(d)) return "var(--bad)";
  if (/champions league|round of 16/.test(d)) return "var(--info)";
  if (/conference/.test(d)) return "var(--ok)";
  if (/europa/.test(d)) return "var(--warn)";
  return "var(--fg-3)";
}
