import { NextResponse } from "next/server";
import { authorizeApi, readJsonBody } from "@/lib/auth/guard";
import { checkBriefing, formatIssue, pastEditionOf, type PastEdition } from "@/lib/quality";
import { parseJson, validateBriefing } from "@/lib/schema/validate";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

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

/**
 * Valide un briefing sans le publier (prévisualisation de l'administration, contrôle par ChatGPT).
 * Réponse : { valid, errors[], warnings[], infos[], issues[], briefing? }.
 * - schéma non respecté : { valid: false, errors } (format inchangé) ;
 * - schéma respecté : contrôles éditoriaux (cohérence, images, sources, doublons, anecdote et blague déjà
 *   publiées dans les éditions précédentes) ; valid = aucune erreur.
 */
export async function POST(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const headers = { "Cache-Control": "private, no-store" };
  const schema = validateBriefing(body.data);
  if (!schema.ok) return NextResponse.json({ valid: false, errors: schema.errors }, { headers });
  const report = checkBriefing(body.data, { history: await previousEditions(schema.data.date) });
  return NextResponse.json(
    {
      valid: report.ok,
      briefing: schema.data,
      errors: report.errors.map(formatIssue),
      warnings: report.warnings.map(formatIssue),
      infos: report.infos.map(formatIssue),
      issues: [...report.errors, ...report.warnings, ...report.infos],
    },
    { headers },
  );
}
