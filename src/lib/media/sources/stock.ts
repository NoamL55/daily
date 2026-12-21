import "server-only";
import { cachedResolve, fetchJson, type Outcome } from "../cache";
import type { MediaFile } from "./wikimedia";

/**
 * Banques d'images OPTIONNELLES, utilisées seulement pour les THÈMES (jamais pour une personne ni un
 * événement) et seulement si la clé correspondante existe dans l'environnement :
 * - DAILY_PEXELS_KEY   → Pexels (licence Pexels : usage gratuit, crédit recommandé, liens directs autorisés)
 * - DAILY_UNSPLASH_KEY → Unsplash (licence Unsplash : liens directs obligatoires, crédit avec liens exigé)
 * Sans clé, ces adaptateurs sont désactivés et ne font aucun appel. Seul un mot-clé de thème public
 * (ex. « cyber security ») est envoyé, jamais le titre ni le résumé de l'article.
 * Pixabay (liens directs interdits : il faudrait recopier les fichiers), RAWG et IGDB (visuels sous droits
 * des éditeurs) ne sont pas branchés : voir docs/DAILY-IMAGE-ENGINE.md.
 */

export function stockProviders(): Array<"pexels" | "unsplash"> {
  const list: Array<"pexels" | "unsplash"> = [];
  if (process.env.DAILY_PEXELS_KEY) list.push("pexels");
  if (process.env.DAILY_UNSPLASH_KEY) list.push("unsplash");
  return list;
}

type PexelsPhoto = { id: number; width: number; height: number; url: string; photographer: string; src: { large2x?: string; large?: string; landscape?: string } };

export async function pexelsSearch(query: string): Promise<Outcome<MediaFile[]>> {
  const key = process.env.DAILY_PEXELS_KEY;
  if (!key || !query.trim()) return { value: null, temporaryFailure: false };
  return cachedResolve(`pexels:${query}`, async () => {
    const data = (await fetchJson(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=6&orientation=landscape`, { Authorization: key })) as { photos?: PexelsPhoto[] } | null;
    const out: MediaFile[] = [];
    for (const p of data?.photos ?? []) {
      const src = p.src.large2x ?? p.src.large ?? p.src.landscape;
      if (!src || !/^https:\/\/images\.pexels\.com\//.test(src)) continue;
      out.push({ key: `pexels:${p.id}`, url: src, width: p.width, height: p.height, credit: `${p.photographer} (Pexels)`.slice(0, 200), license: "Licence Pexels", source: p.url });
    }
    return out.length ? out : null;
  });
}

type UnsplashPhoto = { id: number | string; width: number; height: number; urls: { regular?: string }; links: { html: string; download_location?: string }; user: { name: string; links: { html: string } } };

export async function unsplashSearch(query: string): Promise<Outcome<MediaFile[]>> {
  const key = process.env.DAILY_UNSPLASH_KEY;
  if (!key || !query.trim()) return { value: null, temporaryFailure: false };
  return cachedResolve(`unsplash:${query}`, async () => {
    const data = (await fetchJson(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=6&orientation=landscape&content_filter=high`, { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" })) as { results?: UnsplashPhoto[] } | null;
    const out: MediaFile[] = [];
    for (const p of data?.results ?? []) {
      const src = p.urls.regular;
      if (!src || !/^https:\/\/images\.unsplash\.com\//.test(src)) continue;
      // Les conditions d'Unsplash imposent un lien vers la photo et l'auteur avec utm_source.
      const source = `${p.links.html}?utm_source=daily&utm_medium=referral`;
      const track = p.links.download_location && /^https:\/\/api\.unsplash\.com\//.test(p.links.download_location) ? p.links.download_location : undefined;
      out.push({ key: `unsplash:${p.id}`, url: src, width: p.width, height: p.height, credit: `${p.user.name} (Unsplash)`.slice(0, 200), license: "Licence Unsplash", source, track });
    }
    return out.length ? out : null;
  });
}

/** Signale à Unsplash qu'une photo a été retenue (exigé par ses conditions d'API) ; sans effet ailleurs. */
export function trackStockUse(file: MediaFile): void {
  const key = process.env.DAILY_UNSPLASH_KEY;
  if (!file.track || !key || !file.key.startsWith("unsplash:")) return;
  void fetchJson(file.track, { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" }).catch(() => {});
}

/** Résultats de toutes les banques actives pour un mot-clé de thème, dans l'ordre Pexels puis Unsplash. */
export async function stockSearch(query: string): Promise<Outcome<MediaFile[]>> {
  const providers = stockProviders();
  if (!providers.length) return { value: null, temporaryFailure: false };
  const results = await Promise.all(providers.map((p) => (p === "pexels" ? pexelsSearch(query) : unsplashSearch(query))));
  const value = results.flatMap((r) => r.value ?? []);
  return { value: value.length ? value : null, temporaryFailure: results.some((r) => r.temporaryFailure) };
}
