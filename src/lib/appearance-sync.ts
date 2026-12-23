import { DEFAULT_APPEARANCE, normalizeAppearance, type Appearance } from "./appearance";

/**
 * Règles de synchronisation de l'apparence, sans navigateur ni serveur.
 * Chaque appareil retient la dernière apparence partagée qu'il a vue (`base`) et les réglages modifiés ici, pas encore envoyés (`pending`).
 * Seul ce qui a changé ailleurs est repris : deux réglages différents modifiés sur deux appareils sont tous deux gardés.
 */
export type Key = keyof Appearance;
export type SharedAppearance = { available: boolean; appearance: Appearance | null; photo: string | null };
export const KEYS = Object.keys(DEFAULT_APPEARANCE) as Key[];
/** Réglages de confort visuel : un appareil qui réduit la transparence garde les siens, sans les imposer aux autres. */
const COMFORT: Key[] = ["transparency", "blur", "dim"];

type Options = { comfort: boolean; photoReady: boolean };

export function mergeShared(local: Appearance, base: Partial<Appearance> | null, shared: Appearance, pending: readonly Key[], { comfort, photoReady }: Options): { next: Appearance; base: Partial<Appearance> } {
  const next: Record<string, unknown> = { ...local };
  const seen: Record<string, unknown> = { ...shared };
  for (const key of KEYS) {
    if (pending.includes(key) || shared[key] === base?.[key] || (comfort && COMFORT.includes(key))) continue;
    // La photo partagée n'est pas encore là : le fond actuel reste, et sera revu à la prochaine synchronisation.
    if (key === "wall" && shared.wall === "custom" && !photoReady) {
      seen.wall = base?.wall;
      continue;
    }
    next[key] = shared[key];
  }
  return { next: normalizeAppearance(next), base: seen as Partial<Appearance> };
}

/** Ce qui part vers le serveur. Une photo non partagée n'est jamais annoncée aux autres appareils. */
export function outgoing(local: Appearance, pending: readonly Key[], { comfort, photoReady }: Options): Partial<Appearance> {
  const privatePhoto = local.wall === "custom" && !photoReady;
  const keys = KEYS.filter((k) => pending.includes(k) && !(comfort && COMFORT.includes(k)) && !(privatePhoto && (k === "wall" || k === "theme")));
  return Object.fromEntries(keys.map((k) => [k, local[k]]));
}

export const sameAppearance = (a: Appearance, b: Appearance) => KEYS.every((k) => a[k] === b[k]);

/** Garde les seuls réglages connus et valides d'un envoi partiel ; null si rien n'est exploitable. */
export function cleanPatch(input: unknown): Partial<Appearance> | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const clean = normalizeAppearance(input);
  const given = input as Record<string, unknown>;
  const keys = KEYS.filter((k) => Object.hasOwn(given, k) && given[k] === clean[k]);
  return keys.length ? Object.fromEntries(keys.map((k) => [k, clean[k]])) : null;
}
