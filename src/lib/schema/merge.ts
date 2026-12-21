type Json = unknown;

function isObject(v: Json): v is Record<string, Json> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function hasIds(arr: Json[]): arr is Array<Record<string, Json> & { id: string }> {
  return arr.length > 0 && arr.every((x) => isObject(x) && typeof x.id === "string");
}

/**
 * Fusion d'une actualisation partielle dans un briefing.
 * - objet  : fusion clé par clé (les rubriques absentes du patch ne bougent pas) ;
 * - tableau d'éléments avec `id` : mise à jour par identifiant (pas de doublon),
 *   ajout des nouveaux, suppression avec `{ "id": "...", "_delete": true }` ;
 * - autre  : remplacement.
 */
export function mergePatch(base: Json, patch: Json): Json {
  if (Array.isArray(patch)) {
    if (Array.isArray(base) && hasIds(patch) && (base.length === 0 || hasIds(base))) {
      const result = [...(base as Array<Record<string, Json> & { id: string }>)];
      for (const item of patch) {
        const index = result.findIndex((x) => x.id === item.id);
        if (item._delete === true) {
          if (index >= 0) result.splice(index, 1);
        } else if (index >= 0) {
          result[index] = mergePatch(result[index], item) as (typeof result)[number];
        } else {
          result.push(item);
        }
      }
      return result;
    }
    return patch;
  }
  if (isObject(patch)) {
    const out: Record<string, Json> = isObject(base) ? { ...base } : {};
    for (const [key, value] of Object.entries(patch)) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
      out[key] = mergePatch(out[key], value);
    }
    return out;
  }
  return patch;
}

/** Clés que l'on n'autorise jamais à modifier par une actualisation partielle. */
export const PROTECTED_KEYS = ["schemaVersion", "date", "timezone", "generatedAt"] as const;

export function sanitizePatch(patch: Record<string, Json>): Record<string, Json> {
  const clean = { ...patch };
  for (const key of PROTECTED_KEYS) delete clean[key];
  return clean;
}
