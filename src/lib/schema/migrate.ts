import { SCHEMA_VERSION } from "./briefing";

type Raw = Record<string, unknown>;

/**
 * Stratégie de migration : chaque ancienne version déclare une fonction qui la fait
 * passer à la suivante. Les fichiers déjà publiés ne sont jamais réécrits : la
 * migration est appliquée à la lecture.
 */
const MIGRATIONS: Record<string, (raw: Raw) => Raw> = {
  // "0.9" (structure indicative d'origine) -> "1.0"
  "0.9": (raw) => {
    const next: Raw = { ...raw, schemaVersion: "1.0" };
    if (Array.isArray(raw.technology)) next.technology = { articles: raw.technology };
    return next;
  },
  "1": (raw) => ({ ...raw, schemaVersion: "1.0" }),
};

export function migrate(input: unknown): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input)) return input;
  let raw = input as Raw;
  for (let i = 0; i < 10; i++) {
    const version = String(raw.schemaVersion ?? "");
    if (version === SCHEMA_VERSION) return raw;
    const step = MIGRATIONS[version];
    if (!step) return raw; // version inconnue : la validation la refusera avec un message clair
    raw = step(raw);
  }
  return raw;
}
