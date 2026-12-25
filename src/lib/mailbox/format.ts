import { parseLoose } from "../schema/salvage";
import { DATE_RE } from "../store/types";

/** Titre de la discussion privée où ChatGPT dépose ses rubriques. */
export const BOX_TITLE = "DAILY · boîte de dépôt";
/** En tête de tout ce que DAILY écrit lui-même : jamais relu comme un dépôt. */
export const OUTGOING = "<!-- daily:envoi -->";
const START = "DAILY-DEBUT";
const END = "DAILY-FIN";
/** GitHub refuse un commentaire de plus de 65 536 caractères. */
export const COMMENT_MAX = 60_000;

type Json = Record<string, unknown>;
export type Deposit =
  | { type: "essai" }
  | { type: "edition"; date: string | null; content: Json }
  | { type: "rubriques"; date: string | null; onlyEmpty: boolean; content: Json };
export type Parsed = { ok: true; deposit: Deposit } | { ok: false; error: string };

const isObject = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * Un mail abîme le JSON : retours à la ligne au milieu d'une phrase, adresses entre chevrons, espaces insécables,
 * barres obliques ajoutées devant « _ » ou « * ». Seule la mise en forme est réparée, jamais le sens.
 */
export function repairMail(text: string): string {
  const flat = text.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").replace(/[\u200b-\u200d\u2060\ufeff]/g, "").replace(/^\s*```[a-z]*\s*$/gim, "");
  let out = "";
  let inside = false;
  for (let i = 0; i < flat.length; i++) {
    const c = flat[i];
    if (inside && c === "\\") {
      const next = flat[i + 1] ?? "";
      if (/["\\/bfnrtu]/.test(next)) out += c + next;
      else out += next;
      i++;
    } else if (inside && (c === "\n" || c === "\t")) {
      while (/\s/.test(flat[i + 1] ?? "")) i++;
      if (!out.endsWith(" ")) out += " ";
    } else {
      if (c === '"') inside = !inside;
      out += c;
    }
  }
  return out
    .replace(/"<(https?:\/\/[^<>"\s]+)>"/g, '"$1"')
    .replace(/"\[(https?:\/\/[^\]"\s]+)\]\((https?:\/\/[^)"\s]+)\)"/g, '"$2"')
    .replace(/"(https?:\/\/[^"\s<]+) <(https?:\/\/[^"\s>]+)>"/g, '"$2"');
}

function depositOf(raw: string): Parsed | null {
  let parsed = parseLoose(repairMail(raw).trim());
  // Guillemets « intelligents » mis par un éditeur de mail : essayés seulement si le texte ne se lit pas autrement.
  if (!parsed.ok) parsed = parseLoose(repairMail(raw.replace(/[\u201c\u201d]/g, '"')).trim());
  if (!parsed.ok || !isObject(parsed.data)) return { ok: false, error: `JSON illisible${parsed.ok ? "" : ` : ${parsed.errors[0] ?? "format inconnu"}`}` };
  const d = parsed.data;
  if (d.type === "exemple") return null;
  if (d.type === "essai") return { ok: true, deposit: { type: "essai" } };
  if (d.type !== "edition" && d.type !== "rubriques") return { ok: false, error: "« type » doit valoir essai, edition ou rubriques." };
  if (!isObject(d.contenu)) return { ok: false, error: "« contenu » doit être un objet JSON." };
  if (d.date !== undefined && (typeof d.date !== "string" || !DATE_RE.test(d.date))) return { ok: false, error: "« date » attendue au format AAAA-MM-JJ." };
  const date = (d.date as string | undefined) ?? null;
  if (d.type === "edition") return { ok: true, deposit: { type: "edition", date, content: d.contenu } };
  // Un fichier d'actualisation entier est accepté : seule sa partie `patch` compte.
  return { ok: true, deposit: { type: "rubriques", date, onlyEmpty: d.seulement_si_vide === true, content: isObject(d.contenu.patch) ? d.contenu.patch : d.contenu } };
}

/** Dépôts contenus dans un commentaire. Sans balise : simple message, ignoré. Le texte cité d'un mail n'est jamais lu. */
export function readDeposits(body: string): Parsed[] {
  if (body.trimStart().startsWith(OUTGOING)) return [];
  const own = body.split(/\r?\n/).filter((l) => !/^\s*>/.test(l)).join("\n");
  const found: Parsed[] = [];
  let at = own.indexOf(START);
  while (at !== -1) {
    const from = at + START.length;
    const end = own.indexOf(END, from);
    const next = own.indexOf(START, from);
    if (end === -1 || (next !== -1 && next < end)) found.push({ ok: false, error: `Message coupé : ${END} manque. Renvoie cette rubrique, en plus court.` });
    else {
      const one = depositOf(own.slice(from, end));
      if (one) found.push(one);
    }
    at = next;
  }
  return found;
}

const block = (o: Json) => `${START}\n${JSON.stringify(o)}\n${END}`;

export const HOW_TO = [
  "Réponds à ce message pour déposer du contenu dans DAILY : réponse au mail de GitHub, ou commentaire dans cette discussion. Texte brut, sans mise en forme.",
  `Une réponse contient un bloc JSON entre une ligne ${START} et une ligne ${END}. Une ou deux rubriques par réponse, 50 000 caractères au plus.`,
  "Commence par « edition » si aucune édition n'existe pour la date, puis envoie chaque rubrique avec « rubriques » dès qu'elle est prête.",
  "DAILY lit la boîte toutes les 5 minutes le matin et répond ici. Seul « Visible à l'écran : oui » prouve que c'est en ligne.",
  "Un même contenu envoyé deux fois ne crée pas de doublon. Une rubrique sans vraie nouveauté reste vide. N'invente rien.",
  "Aucun mot de passe, code, jeton ni lien de connexion.",
];

/** Message du matin : tout ce qu'il faut pour écrire, même si ChatGPT ne peut lire que ce mail. */
export function contextMessage(c: { day: string; state: unknown; profile: unknown; models: unknown; rules: readonly string[] }): string {
  const example = block({ type: "exemple", note: "remplace « exemple » par essai, edition ou rubriques", date: "AAAA-MM-JJ", seulement_si_vide: false, contenu: { "…": "au format des modèles ci-dessous" } });
  const part = (title: string, value: unknown) => `## ${title}\n\n\`\`\`json\n${JSON.stringify(value)}\n\`\`\``;
  const head = [OUTGOING, `# Contexte DAILY, ${c.day}`, HOW_TO.map((l) => `- ${l}`).join("\n"), example, "## Règles de contenu", [...c.rules, "Choisis les sujets d'après la mémoire ci-dessous et dis pourquoi ils concernent le propriétaire."].map((l) => `- ${l}`).join("\n")];
  const parts = [part("Déjà en ligne, et sujets à ne pas reprendre", c.state), part("Mémoire du propriétaire", c.profile), part("Modèles (fictifs, à ne pas publier)", c.models)];
  // Trop long : une partie entière saute, avec sa mention. Un JSON coupé au milieu serait pire.
  let text = head.join("\n\n");
  for (const p of parts) text += text.length + p.length + 200 < COMMENT_MAX ? `\n\n${p}` : `\n\n${p.split("\n")[0]}\n\nTrop long pour ce message : à lire dans le dépôt privé.`;
  return text;
}

export type Outcome = { label: string; ok: boolean; errors: string[]; note?: string };
export type Shown = { date: string; visible: boolean; reason: string | null; sections: unknown } | null;

/** Accusé de réception : ce qui a été accepté, refusé, et ce qui s'affiche réellement. */
export function receipt(outcomes: Outcome[], shown: Shown, at: string): string {
  const lines = outcomes.map((o) => `- ${o.label} : ${o.ok ? "accepté" : "REFUSÉ"}${o.note ? ` (${o.note})` : ""}${o.errors.length ? `\n${o.errors.slice(0, 8).map((e) => `  - ${e}`).join("\n")}` : ""}`);
  return [OUTGOING, `# Réponse de DAILY, ${at}`, lines.join("\n"), shown ? `Visible à l'écran : ${shown.visible ? "oui" : `non${shown.reason ? `, ${shown.reason}` : ""}`} (édition du ${shown.date})\n\nÉléments par rubrique : ${JSON.stringify(shown.sections)}` : "Aucun changement dans le journal."].join("\n\n").slice(0, COMMENT_MAX);
}
