import "server-only";
import { cache } from "react";
import { getEdition, type Edition } from "./briefings";
import { enrichBriefing } from "./enrich";
import { DATE_RE } from "./store";

export const loadEdition = cache((date: string | null): Promise<Edition> => getEdition(date));

/** Édition affichée enrichie (illustrations), calculée une fois par requête. */
const enrichedEdition = cache(async (date: string | null): Promise<Edition> => {
  const edition = await loadEdition(date);
  if (!edition.loaded) return edition;
  return { ...edition, loaded: { ...edition.loaded, briefing: await enrichBriefing(edition.loaded.briefing) } };
});

export type PageSearch = Promise<Record<string, string | string[] | undefined>>;

/** Édition à afficher pour une page : celle du jour, ou l'archive demandée par ?d=AAAA-MM-JJ. */
export async function pageEdition(searchParams: PageSearch) {
  const params = await searchParams;
  const raw = typeof params.d === "string" ? params.d : null;
  const requested = raw && DATE_RE.test(raw) ? raw : null;
  const edition = await enrichedEdition(requested);
  return { edition, briefing: edition.loaded?.briefing ?? null, archiveDate: edition.isArchive ? requested : null, params };
}
