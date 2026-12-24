import "server-only";
import { publicationState } from "./publication";
import { logPublication, type Channel } from "./publication-log";
import type { PublishResult } from "./publish";
import { checkVisible } from "./visibility";

/** Retour d'une publication : trois constats séparés, jamais déduits l'un de l'autre. */
export async function confirmPublication(result: PublishResult, options: { date: string; channel: Channel; action: string; origin: string; startedAt: number }) {
  const { date, channel, action, origin, startedAt } = options;
  const log = (visible: boolean | null, errors: string[]) => logPublication({ channel, action, edition: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null, ok: result.ok, visible, ms: Date.now() - startedAt, errors });
  if (!result.ok) {
    await log(null, result.errors);
    return { enregistree: false, valide: false, visible: false, date, erreurs: result.errors, suite: "Rien n'a été enregistré. Corrige les erreurs listées, puis renvoie." };
  }
  const { edition } = await publicationState(date);
  const seen = await checkVisible(date, origin);
  await log(seen.visible, [...edition.erreurs, ...(seen.reason ? [seen.reason] : [])]);
  return {
    enregistree: edition.enregistree,
    valide: edition.valide,
    visible: seen.visible,
    date,
    operation: { created: "créée", updated: "mise à jour", unchanged: "déjà identique, rien à changer" }[result.status],
    controle: { fait: seen.checkedAt, page: seen.page, methode: "ouverture réelle de la page et comparaison de l'empreinte affichée", essais: seen.attempts, raison: seen.reason },
    rubriques: edition.rubriques,
    erreurs: edition.erreurs,
    elementsEcartes: edition.elementsEcartes,
    actualisationsRefusees: edition.actualisations.refusees,
    sujetsDejaPresentes: edition.sujetsDejaPresentes,
    aAmeliorer: edition.aAmeliorer,
    suite: seen.visible ? "Publication confirmée : tu peux dire que l'édition est en ligne." : "Enregistrée, mais pas confirmée à l'écran. Rappelle verifier_visibilite dans une minute et ne dis pas « publiée » avant.",
  };
}
