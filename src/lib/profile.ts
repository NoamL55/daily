import "server-only";
import { getStore } from "./store";

/**
 * PROFIL.md, à la racine du dépôt privé : rédigé par ChatGPT d'après les réponses du propriétaire.
 * DAILY le lit, ne le crée pas et ne le modifie jamais. Il compte comme validé quand il contient la ligne
 * « Validé le AAAA-MM-JJ ».
 */
export type Profile = { status: "absent" | "a-valider" | "valide" | "error"; validatedOn?: string; content: string | null };

export function parseProfile(raw: string | null): Profile {
  const content = raw?.trim();
  if (!content) return { status: "absent", content: null };
  const date = /^\W*Valid[ée] le\s*:?\s*(\d{4}-\d{2}-\d{2})\W*$/im.exec(content)?.[1];
  return date ? { status: "valide", validatedOn: date, content: content.slice(0, 20_000) } : { status: "a-valider", content: content.slice(0, 20_000) };
}

export const readProfile = async (): Promise<Profile> => parseProfile(await getStore().readProfile());
