/**
 * Diffuseurs officiels des compétitions suivies, par pays.
 *
 * Table statique MAINTENUE À LA MAIN : les droits TV changent selon les saisons et les pays.
 * Chaque ligne porte sa période de validité, sa source et sa date de vérification ; une ligne
 * expirée n'est plus proposée. Aucun lien ici ne mène à un flux : seulement aux offres officielles.
 */
import type { Match } from "@/lib/football/types";

export type CountryCode = "FR" | "GB" | "ES" | "US";
export const COUNTRIES: readonly CountryCode[] = ["FR", "GB", "ES", "US"];

export type CompetitionKey = "ligue1" | "ucl" | "cdf" | "tdc";

export type Broadcaster = {
  name: string;
  /** Page officielle du diffuseur ou de son offre. */
  url: string;
  subscription: boolean;
  /** Offre ou prix connu, tel qu'affiché par le diffuseur à la date de vérification. */
  offer?: string;
  /** Autres moyens officiels d'accès (distributeurs, plateformes partenaires). */
  alsoVia?: string[];
  /** Période de validité des droits, dates ISO incluses (to absent = jusqu'à nouvel ordre). */
  from: string;
  to?: string;
  source: string;
  verifiedOn: string;
};

type Table = Record<CompetitionKey, Partial<Record<CountryCode, Broadcaster[]>>>;

const VERIFIED = "2026-12-21";

const LIGUE1_PLUS: Omit<Broadcaster, "from" | "to"> = {
  name: "Ligue 1+",
  url: "https://plus.ligue1.com",
  subscription: true,
  offer: "Abonnement, dès 11,99 €/mois pour les moins de 26 ans",
  alsoVia: ["Orange", "Bouygues Telecom", "SFR", "Free", "Prime Video", "DAZN", "Molotov", "L'Équipe", "OneFootball", "Carrefour"],
  source: "https://plus.ligue1.com",
  verifiedOn: VERIFIED,
};

const BEIN_FR = { name: "beIN SPORTS", url: "https://www.beinsports.com/fr-fr", subscription: true, offer: "Abonnement", source: "https://www.beinsports.com/fr-fr", verifiedOn: VERIFIED };

export const BROADCASTERS: Table = {
  ligue1: {
    FR: [
      { ...LIGUE1_PLUS, from: "2025-08-01", to: "2027-07-31" },
      // Droits 2027-2032 attribués à beIN SPORTS : bascule automatique au 1er août 2027.
      { ...BEIN_FR, from: "2027-08-01", to: "2032-07-31" },
    ],
    GB: [{ name: "Ligue 1+", url: "https://plus.ligue1.com", subscription: true, offer: "Abonnement", from: "2025-08-01", to: "2027-07-31", source: "https://plus.ligue1.com", verifiedOn: VERIFIED }],
    ES: [{ name: "DAZN", url: "https://www.dazn.com", subscription: true, offer: "Abonnement", from: "2025-08-01", to: "2027-07-31", source: "https://www.dazn.com", verifiedOn: VERIFIED }],
    US: [{ name: "beIN SPORTS", url: "https://www.beinsports.com/us", subscription: true, offer: "Abonnement", from: "2025-08-01", to: "2027-07-31", source: "https://www.beinsports.com/us", verifiedOn: VERIFIED }],
  },
  tdc: {
    FR: [{ ...LIGUE1_PLUS, from: "2025-08-01", to: "2027-07-31" }],
  },
  ucl: {
    FR: [{ name: "Canal+", url: "https://www.canalplus.com", subscription: true, offer: "Abonnement", from: "2024-08-01", to: "2027-07-31", source: "https://www.canalplus.com", verifiedOn: VERIFIED }],
    GB: [
      { name: "TNT Sports", url: "https://www.tntsports.co.uk", subscription: true, offer: "Abonnement", from: "2024-08-01", to: "2027-07-31", source: "https://www.tntsports.co.uk", verifiedOn: VERIFIED },
      { name: "Amazon Prime Video", url: "https://www.primevideo.com", subscription: true, offer: "Abonnement (sélection de matchs)", from: "2024-08-01", to: "2027-07-31", source: "https://www.primevideo.com", verifiedOn: VERIFIED },
    ],
    ES: [{ name: "Movistar Plus+ (Telefónica)", url: "https://www.movistarplus.es", subscription: true, offer: "Abonnement", from: "2024-08-01", to: "2027-07-31", source: "https://www.movistarplus.es", verifiedOn: VERIFIED }],
    US: [
      { name: "Paramount+", url: "https://www.paramountplus.com", subscription: true, offer: "Abonnement", from: "2024-08-01", to: "2027-07-31", source: "https://www.paramountplus.com", verifiedOn: VERIFIED },
      { name: "TUDN", url: "https://www.tudn.com", subscription: true, offer: "Selon l'opérateur", from: "2024-08-01", to: "2027-07-31", source: "https://www.tudn.com", verifiedOn: VERIFIED },
      { name: "DAZN", url: "https://www.dazn.com", subscription: true, offer: "Abonnement", from: "2024-08-01", to: "2027-07-31", source: "https://www.dazn.com", verifiedOn: VERIFIED },
    ],
  },
  cdf: {
    // Diffuseur gratuit non confirmé à la date de vérification : seul beIN SPORTS est listé.
    FR: [{ ...BEIN_FR, from: "2026-08-01", to: "2027-07-31" }],
  },
};

const COMPETITION_LABEL: Record<CompetitionKey, string> = { ligue1: "Ligue 1", ucl: "Ligue des champions", cdf: "Coupe de France", tdc: "Trophée des champions" };

function fold(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Clé normalisée depuis `match.competition.name` (« French Ligue 1 », « UEFA Champions League »…). */
export function competitionKey(name: string): CompetitionKey | null {
  const n = fold(name);
  if (/champions league|ligue des champions/.test(n)) return "ucl";
  if (/troph\w* des champions|champions trophy|super ?cup|supercoupe/.test(n) && !/uefa/.test(n)) return "tdc";
  if (/coupe de france|french cup/.test(n)) return "cdf";
  if (/ligue 1/.test(n)) return "ligue1";
  return null;
}

export function competitionLabel(key: CompetitionKey): string {
  return COMPETITION_LABEL[key];
}

/** Pays par défaut : variable `DAILY_COUNTRY` (FR, GB, ES, US), sinon la France. */
export function defaultCountry(): CountryCode {
  const raw = (typeof process !== "undefined" ? process.env.DAILY_COUNTRY : undefined)?.trim().toUpperCase();
  return raw && (COUNTRIES as readonly string[]).includes(raw) ? (raw as CountryCode) : "FR";
}

function isoDay(d: Date | string): string {
  return (typeof d === "string" ? new Date(d) : d).toISOString().slice(0, 10);
}

/**
 * Diffuseurs officiels d'un match pour un pays, valables à la date donnée
 * (par défaut la date du coup d'envoi). Liste vide = aucun diffuseur connu : l'interface le dit.
 */
export function broadcastersFor(match: Pick<Match, "competition" | "kickoff">, country: CountryCode = defaultCountry(), date?: Date | string): Broadcaster[] {
  const key = competitionKey(match.competition.name);
  if (!key) return [];
  const ref = date ?? match.kickoff;
  const day = Number.isNaN(Date.parse(typeof ref === "string" ? ref : ref.toISOString())) ? isoDay(new Date()) : isoDay(ref);
  return (BROADCASTERS[key][country] ?? []).filter((b) => b.from <= day && (!b.to || day <= b.to));
}
