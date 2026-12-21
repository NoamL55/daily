import { z } from "zod";
import { BriefingSchema, BriefingUpdateSchema, type Briefing, type BriefingUpdate } from "./briefing";
import { migrate } from "./migrate";

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; errors: string[] };

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/, "jeton GitHub"],
  [/\bsk-[A-Za-z0-9_-]{20,}\b/, "clé d'API"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/, "jeton JWT"],
  [/\b\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{4}\b|(?<!\d)\d{16}(?!\d)/, "numéro de carte bancaire"],
  [/\bFR\d{2}(?: ?\d{4}){5} ?\d{3}\b/, "IBAN complet"],
  // Un code est un nombre de 5 à 8 chiffres placé juste après la mention (une année à 4 chiffres n'en est pas un).
  [/(?:code de (?:v[ée]rification|s[ée]curit[ée]|confirmation|validation)|verification code|one[- ]time (?:code|password)|\bOTP\b)\s*(?:est|is|:|=)?\s*\d{5,8}\b/i, "code de vérification"],
  // Une valeur donnée explicitement après « : » ou « = », pas la simple mention d'un mot de passe.
  [/(?:mot de passe|password|passwd|pwd)\s*[:=]\s*\S{6,}/i, "mot de passe"],
];

/** Refuse un contenu qui embarque visiblement un secret (règle de sécurité du projet). */
export function findSecrets(json: string): string[] {
  return SECRET_PATTERNS.filter(([re]) => re.test(json)).map(([, label]) => label);
}

function formatErrors(error: z.ZodError): string[] {
  return error.issues.slice(0, 40).map((issue) => `${issue.path.join(".") || "(racine)"} : ${issue.message}`);
}

function duplicateIds(briefing: Briefing): string[] {
  const lists: Array<[string, Array<{ id: string }>]> = [
    ["schedule", briefing.schedule],
    ["importantEmails", briefing.importantEmails],
    ["articles", [...briefing.news.world, ...briefing.news.france, ...briefing.news.paris, ...briefing.technology.articles, ...briefing.psg.news, ...briefing.gaming.articles, ...briefing.gameDevelopment.articles]],
    ["psg.matches", briefing.psg.matches],
    ["psg.injuries", briefing.psg.injuries],
    ["psg.players", briefing.psg.players],
  ];
  const errors: string[] = [];
  for (const [name, list] of lists) {
    const seen = new Set<string>();
    for (const item of list) {
      if (seen.has(item.id)) errors.push(`${name} : identifiant en double « ${item.id} »`);
      seen.add(item.id);
    }
  }
  return errors;
}

export function validateBriefing(input: unknown): ValidationResult<Briefing> {
  const parsed = BriefingSchema.safeParse(migrate(input));
  if (!parsed.success) return { ok: false, errors: formatErrors(parsed.error) };
  const errors = duplicateIds(parsed.data);
  const secrets = findSecrets(JSON.stringify(parsed.data));
  for (const s of secrets) errors.push(`Contenu refusé : semble contenir un secret (${s})`);
  if (errors.length) return { ok: false, errors };
  return { ok: true, data: parsed.data };
}

export function validateUpdate(input: unknown): ValidationResult<BriefingUpdate> {
  const parsed = BriefingUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: formatErrors(parsed.error) };
  const secrets = findSecrets(JSON.stringify(parsed.data));
  if (secrets.length) return { ok: false, errors: secrets.map((s) => `Contenu refusé : semble contenir un secret (${s})`) };
  return { ok: true, data: parsed.data };
}

export function parseJson(text: string): ValidationResult<unknown> {
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch (e) {
    return { ok: false, errors: [`JSON invalide : ${(e as Error).message}`] };
  }
}
