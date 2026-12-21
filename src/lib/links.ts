/**
 * Adresses partagées entre les pages et le résumé du briefing. Fonctions pures, sans dépendance serveur.
 */

/** Page de lecture complète d'un article d'une édition. */
export function articleHref(date: string, id: string): string {
  return `/article/${date}/${encodeURIComponent(id)}`;
}

/**
 * Construit une adresse interne avec paramètres, édition archivée (?d=) et ancre, dans le bon ordre :
 * le paramètre d'édition doit précéder l'ancre, sinon il serait ignoré.
 */
export function deepLink(path: string, options: { params?: Record<string, string | undefined>; edition?: string | null; hash?: string } = {}): string {
  const [base, existing = ""] = path.split("?");
  const query = new URLSearchParams(existing);
  for (const [key, value] of Object.entries(options.params ?? {})) if (value) query.set(key, value);
  if (options.edition) query.set("d", options.edition);
  const search = query.toString();
  return `${base}${search ? `?${search}` : ""}${options.hash ? `#${encodeURIComponent(options.hash)}` : ""}`;
}

/** Identifiants d'ancre des éléments ciblés par les liens profonds. */
export const anchorId = {
  mail: (id: string) => `mail-${id}`,
  transfer: (id: string) => `transfert-${id}`,
  injury: (id: string) => `blessure-${id}`,
  alert: (id: string) => `alerte-${id}`,
  repo: (id: string) => `depot-${id}`,
};
