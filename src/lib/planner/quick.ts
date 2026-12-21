/**
 * Saisie rapide en français (fonction pure, client et serveur) : « Rendre mon projet vendredi à 18h »
 * → titre « Rendre mon projet », date du prochain vendredi, 18:00, type devoir.
 * Le résultat est une PROPOSITION : l'interface la montre et l'utilisateur la valide ou la corrige.
 *
 * Jours relatifs : aujourd'hui, ce soir, demain, après-demain, lundi… dimanche (le prochain, jamais aujourd'hui),
 * « lundi prochain », « dans 3 jours », « dans 2 semaines » ; dates « 12/01 », « 12/01/2027 », « 12 janvier », « 1er mars 2027 » ;
 * heures « 18h », « 18h30 », « 18 h 30 », « 9:15 », « midi ». Une date passée sans année est placée l'année suivante.
 */
export type QuickKind = "homework" | "appointment" | "work-task" | "personal-project";

export type QuickTask = {
  title: string;
  /** AAAA-MM-JJ (Paris) ou null si aucune date reconnue. */
  date: string | null;
  /** HH:MM ou null si aucune heure reconnue. */
  time: string | null;
  kind: QuickKind;
  category: "school" | "appointment" | "work" | "personal";
  /** Morceaux du texte reconnus (pour expliquer la proposition). */
  recognized: string[];
};

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const NUMBERS: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15 };

/** Sans accents ni majuscules, MÊME LONGUEUR que l'original (les positions restent valables). */
function fold(s: string): string {
  return s
    .split("")
    .map((c) => (c.normalize("NFD")[0] ?? c).toLowerCase().replace("’", "'"))
    .join("");
}

const pad = (n: number) => String(n).padStart(2, "0");

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function validDate(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Date sans année : cette année, ou l'an prochain si elle est déjà passée. */
function upcoming(today: string, m: number, d: number, year?: number): string | null {
  if (year) return validDate(year < 100 ? 2000 + year : year, m, d);
  const y = Number(today.slice(0, 4));
  const thisYear = validDate(y, m, d);
  if (thisYear && thisYear >= today) return thisYear;
  return validDate(y + 1, m, d);
}

// Mots de liaison qui accompagnent une date ou une heure et disparaissent du titre.
const LEAD = String.raw`(?:(?:pour|avant|d'ici|d ici|des|jusqu'au|jusqu'a|au plus tard)\s+)?(?:(?:le|ce|cette)\s+)?`;

const KIND_RULES: Array<{ re: RegExp; kind: QuickKind; category: QuickTask["category"] }> = [
  { re: /\b(rdv|rendez[- ]vous|medecin|dentiste|docteur|kine|ophtalmo|dermato|coiffeur|banque)\b/, kind: "appointment", category: "appointment" },
  { re: /\b(devoirs?|rendre|rendu|exposes?|partiels?|examens?|exam|controles?|td|tp|qcm|reviser|revisions?|memoire|soutenance|exercices?|lecons?|dm)\b/, kind: "homework", category: "school" },
  { re: /\b(reunion|client|alternance|entreprise|boulot|sprint|ticket|deploiement|mise en prod)\b/, kind: "work-task", category: "work" },
];

export function parseQuickTask(input: string, today: string): QuickTask {
  const text = input.replace(/\s+/g, " ").trim();
  let f = fold(text);
  const keep = text.split("").map(() => true);
  const recognized: string[] = [];

  /** Cherche `re` dans le texte replié, retire la correspondance du titre et renvoie ses groupes. */
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(f);
    if (!m) return null;
    for (let i = m.index; i < m.index + m[0].length; i++) keep[i] = false;
    f = f.slice(0, m.index) + " ".repeat(m[0].length) + f.slice(m.index + m[0].length);
    recognized.push(text.slice(m.index, m.index + m[0].length).trim());
    return m;
  };

  let date: string | null = null;
  let m: RegExpExecArray | null;
  if ((m = take(new RegExp(String.raw`\b${LEAD}apres[- ]demain\b`)))) date = addDays(today, 2);
  else if ((m = take(new RegExp(String.raw`\b${LEAD}demain\b`)))) date = addDays(today, 1);
  else if ((m = take(new RegExp(String.raw`\b${LEAD}(?:aujourd'?\s?hui|ce soir|ce matin|cet apres-midi|cet apres midi)\b`)))) date = today;
  else if ((m = take(new RegExp(String.raw`\b${LEAD}dans\s+(\d{1,3}|${Object.keys(NUMBERS).join("|")})\s+(jours?|semaines?)\b`)))) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBERS[m[1]];
    date = addDays(today, m[2].startsWith("semaine") ? 7 * n : n);
  } else if ((m = take(new RegExp(String.raw`\b${LEAD}(?:le\s+)?(\d{1,2})/(\d{1,2})(?:/(\d{2}|\d{4}))?\b`)))) {
    date = upcoming(today, Number(m[2]), Number(m[1]), m[3] ? Number(m[3]) : undefined);
  } else if ((m = take(new RegExp(String.raw`\b${LEAD}(?:(?:${WEEKDAYS.join("|")})\s+)?(1er|\d{1,2})\s+(${MONTHS.join("|")})(?:\s+(\d{4}))?\b`)))) {
    date = upcoming(today, MONTHS.indexOf(m[2]) + 1, m[1] === "1er" ? 1 : Number(m[1]), m[3] ? Number(m[3]) : undefined);
  } else if ((m = take(new RegExp(String.raw`\b${LEAD}(${WEEKDAYS.join("|")})(\s+prochain)?\b`)))) {
    const target = WEEKDAYS.indexOf(m[1]);
    const current = new Date(`${today}T12:00:00Z`).getUTCDay();
    const delta = ((target - current + 7) % 7) || 7;
    date = addDays(today, delta);
  }

  let time: string | null = null;
  const H = String.raw`(?:\b(?:a|vers|avant|pour|des)\s+)?`;
  if ((m = take(new RegExp(String.raw`${H}\b([01]?\d|2[0-3])\s?h\s?([0-5]\d)?(?![\d])\b`)))) time = `${pad(Number(m[1]))}:${m[2] ?? "00"}`;
  else if ((m = take(new RegExp(String.raw`${H}\b([01]?\d|2[0-3]):([0-5]\d)\b`)))) time = `${pad(Number(m[1]))}:${m[2]}`;
  else if ((m = take(new RegExp(String.raw`${H}\bmidi\b`)))) time = "12:00";

  let title = text
    .split("")
    .filter((_, i) => keep[i])
    .join("")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim()
    .replace(/^[,;:\-–\s]+|[,;:\-–\s]+$/g, "")
    .replace(/\s+(?:pour|avant|le|la|a|à|de|d'ici)$/i, "")
    .trim();
  title = title ? title[0].toUpperCase() + title.slice(1) : text;

  const folded = fold(title);
  const rule = KIND_RULES.find((r) => r.re.test(folded));
  return { title, date, time, kind: rule?.kind ?? "personal-project", category: rule?.category ?? "personal", recognized };
}
