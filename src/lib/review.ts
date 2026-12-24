import "server-only";
import { checkBriefing, formatIssue, pastEditionOf, type PastEdition } from "@/lib/quality";
import { parseJson, validateBriefing } from "@/lib/schema/validate";
import { getStore } from "@/lib/store";

/** Nombre d'éditions antérieures relues pour l'anti-répétition des anecdotes et blagues. */
const HISTORY_EDITIONS = 60;

/** Éditions publiées avant `date` (lecture brute : une édition invalide compte quand même). Jamais bloquant. */
async function previousEditions(date: string): Promise<PastEdition[]> {
  try {
    const store = getStore();
    const dates = (await store.index()).briefings.filter((d) => d < date).slice(0, HISTORY_EDITIONS);
    const texts = await Promise.all(dates.map((d) => store.readBriefing(d).catch(() => null)));
    return texts.flatMap((t, i) => {
      if (!t) return [];
      const json = parseJson(t);
      const past = json.ok ? pastEditionOf(json.data, dates[i]) : null;
      return past ? [past] : [];
    });
  } catch {
    return [];
  }
}

/** Relecture d'une édition sans la publier : schéma, puis contrôles éditoriaux (sources, images, doublons, répétitions). */
export async function reviewEdition(data: unknown) {
  const schema = validateBriefing(data);
  if (!schema.ok) return { valid: false as const, errors: schema.errors };
  const report = checkBriefing(data, { history: await previousEditions(schema.data.date) });
  return {
    valid: report.ok,
    briefing: schema.data,
    errors: report.errors.map(formatIssue),
    warnings: report.warnings.map(formatIssue),
    infos: report.infos.map(formatIssue),
    issues: [...report.errors, ...report.warnings, ...report.infos],
  };
}
