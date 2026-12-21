import "server-only";
import { batchResolve, cachedResolve, fetchJson, type Outcome } from "../cache";
import { normalizeFileName } from "../keys";
import { normalize } from "../subjects";

/**
 * Source Wikipédia / Wikimedia Commons (gratuite, sans clé).
 * - une page Wikipédia dont le titre correspond EXACTEMENT au sujet (redirections suivies, pages
 *   d'homonymie refusées) ; jamais de recherche floue, sauf le cas encadré d'un nom de famille seul
 *   dans une rubrique sportive (voir searchFootballer) ;
 * - son image principale (pilicense=free) ; d'autres images de la page dont le nom de fichier cite le
 *   sujet servent de candidates de pertinence équivalente, pour éviter les répétitions ;
 * - chaque fichier est vérifié sur Commons : licence libre ou domaine public, auteur et page d'origine repris.
 * Les appels sont groupés (jusqu'à 50 sujets ou 40 fichiers par requête) : Wikimedia renvoie HTTP 429
 * au-delà d'une dizaine de requêtes rapprochées.
 */

export type MediaFile = {
  key: string;
  url: string;
  width: number;
  height: number;
  credit: string;
  license: string;
  source: string;
  /** Adresse à prévenir quand l'image est retenue (exigence d'Unsplash), sinon absent. */
  track?: string;
};

/** Page Wikipédia trouvée (données brutes, mises en cache). */
export type PageHit = { title: string; lang: string; description: string; pageimage: string | null };

const FREE_LICENSE = /^(cc[ -]?(by|by-sa|0|zero)|public domain|pd|domaine public|gfdl|attribution|no restrictions)/i;
const PERSON_DESC = /\b(footballeur|footballeuse|joueur|joueuse|athlète|acteur|actrice|chanteur|chanteuse|musicien|musicienne|homme politique|femme politique|personnalité politique|président|présidente|ministre|entrepreneur|entrepreneuse|homme d'affaires|femme d'affaires|journaliste|écrivain|écrivaine|réalisateur|réalisatrice|entraîneur|entraîneuse|rappeur|rappeuse|pilote|informaticien|informaticienne|ingénieur|ingénieure|footballer|actor|actress|singer|politician|businessman|businesswoman)\b/i;
const JUNK_FILE = /(?:^|[\s_.,()-])(?:logos?|icons?|icône|flags?|drapeaux?|drapeau|blason|coat[\s_]of[\s_]arms|armoiries|maps?|cartes?|locator|location|localisation|signatures?|symbols?|pictograms?|commons-logo|wikipedia-logo|diagrams?|diagramme|graphs?|charts?|graphique|seals?|sceau|emblems?|emblème|kits?|maillots?|stub|disambig|portal|portail|banners?|bannière|buttons?|bouton)(?=$|[\s_.,()-])/i;
const RASTER = /\.(jpe?g|png|webp)$/i;
const TOKEN_STOP = new Set(["les", "des", "the", "and", "von", "van", "del", "della", "der", "jpg", "jpeg", "png", "webp", "file", "fichier", "cropped", "crop", "img", "dsc", "photo", "club", "football"]);

export function isPersonDescription(description: string): boolean {
  return PERSON_DESC.test(description);
}

/** Fichier utilisable comme photo (format raster, pas un logo, une carte, un drapeau…). */
export function isPhotoFile(name: string): boolean {
  return RASTER.test(name) && !JUNK_FILE.test(name);
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokens(text: string): string[] {
  return normalize(text)
    .replace(/\(.*?\)/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((t) => (t.length >= 3 || /^(?:\d+|[ivx]{2,4})$/.test(t)) && !TOKEN_STOP.has(t));
}

type ApiPage = { title: string; missing?: boolean; invalid?: boolean; description?: string; pageimage?: string; pageprops?: { disambiguation?: string }; images?: Array<{ title: string }> };
type ApiQuery = { query?: { pages?: ApiPage[]; normalized?: Array<{ from: string; to: string }>; redirects?: Array<{ from: string; to: string }> } };

function splitRef(reference: string): { lang: string; title: string } {
  const m = /^([a-z]{2,3}):(.+)$/.exec(reference.trim());
  return { lang: m ? m[1] : "fr", title: (m ? m[2] : reference).trim() };
}

/**
 * Pages Wikipédia exactes de plusieurs sujets, en une requête par lot de 50.
 * Les références peuvent porter une langue : « en:Parc des Princes » (défaut : fr).
 */
export async function lookupPages(references: string[]): Promise<Map<string, Outcome<PageHit>>> {
  const valid = [...new Set(references.map((r) => r.trim()).filter((r) => r && r.length <= 200))];
  const keyOf = (ref: string) => {
    const { lang, title } = splitRef(ref);
    return `wp:${lang}:${title}`;
  };
  const byKey = await batchResolve<PageHit>(valid.map(keyOf), async (missing) => {
    const out = new Map<string, PageHit | null>();
    const byLang = new Map<string, string[]>();
    for (const key of missing) {
      const [, lang, ...rest] = key.split(":");
      if (!/^[a-z]{2,3}$/.test(lang)) {
        out.set(key, null);
        continue;
      }
      byLang.set(lang, [...(byLang.get(lang) ?? []), rest.join(":")]);
    }
    for (const [lang, titles] of byLang) {
      for (let i = 0; i < titles.length; i += 50) {
        const chunk = titles.slice(i, i + 50);
        const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=pageimages|description|pageprops&piprop=name&pilicense=free&ppprop=disambiguation&titles=${encodeURIComponent(chunk.join("|"))}`;
        const data = (await fetchJson(url)) as ApiQuery | null;
        if (!data) continue; // 4xx : laissé en échec temporaire court
        const resolve = (t: string) => {
          let x = t;
          for (const n of data.query?.normalized ?? []) if (n.from === x) x = n.to;
          for (const r of data.query?.redirects ?? []) if (r.from === x) x = r.to;
          return x;
        };
        for (const t of chunk) {
          const page = data.query?.pages?.find((p) => p.title === resolve(t));
          const key = `wp:${lang}:${t}`;
          if (!page || page.missing || page.invalid || page.pageprops?.disambiguation !== undefined) {
            out.set(key, null);
            continue;
          }
          const pageimage = page.pageimage && isPhotoFile(page.pageimage) ? normalizeFileName(page.pageimage) : null;
          out.set(key, { title: page.title, lang, description: page.description ?? "", pageimage });
        }
      }
    }
    return out;
  });
  const result = new Map<string, Outcome<PageHit>>();
  for (const ref of valid) result.set(ref, byKey.get(keyOf(ref)) ?? { value: null, temporaryFailure: true });
  return result;
}

export async function lookupPage(reference: string): Promise<Outcome<PageHit>> {
  return (await lookupPages([reference])).get(reference.trim()) ?? { value: null, temporaryFailure: false };
}

/**
 * Autres images d'une page (une requête, appelée seulement quand l'image principale a déjà servi).
 * Ne garde que les photos dont le nom de fichier cite le sujet (nom de famille pour une personne).
 */
export async function pageAlternates(hit: PageHit, person: boolean): Promise<Outcome<string[]>> {
  const raw = await cachedResolve<string[]>(`wpimg:${hit.lang}:${hit.title}`, async () => {
    const url = `https://${hit.lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=images&imlimit=max&titles=${encodeURIComponent(hit.title)}`;
    const data = (await fetchJson(url)) as ApiQuery | null;
    const page = data?.query?.pages?.[0];
    if (!page) return null;
    const names = (page.images ?? []).map((i) => normalizeFileName(i.title)).filter(isPhotoFile);
    return names.length ? names : null;
  });
  if (!raw.value) return raw;
  // Tous les mots distinctifs du sujet, chiffres et numéros romains compris (« Grand Theft Auto VI » ≠ « … Vice City »).
  const subject = tokens(hit.title);
  const surname = normalize(hit.title.replace(/\s*\(.*\)$/, "")).split(/\s+/).pop() ?? "";
  const relevant = raw.value.filter((name) => {
    if (name === hit.pageimage) return false;
    const fileTokens = new Set(tokens(name));
    return person ? fileTokens.has(surname) : subject.length > 0 && subject.every((t) => fileTokens.has(t));
  });
  return { value: relevant.slice(0, 4), temporaryFailure: false };
}

/**
 * Nom de famille seul dans une rubrique sportive (« Dembélé blessé ») : recherche encadrée d'un
 * footballeur dont le titre se termine par ce nom. Acceptée UNIQUEMENT si un seul résultat correspond ;
 * en cas d'ambiguïté (plusieurs joueurs du même nom), aucune image de personne n'est choisie.
 */
export async function searchFootballer(surname: string, context?: string): Promise<Outcome<string>> {
  const s = surname.trim();
  if (!/^[\p{L}' -]{2,40}$/u.test(s)) return { value: null, temporaryFailure: false };
  return cachedResolve(`wps:fr:${s}:${context ?? ""}`, async () => {
    const search = `intitle:"${s}" footballeur${context ? ` "${context}"` : ""}`;
    const url = `https://fr.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=search&gsrnamespace=0&gsrlimit=6&gsrsearch=${encodeURIComponent(search)}&prop=description|pageprops&ppprop=disambiguation`;
    const data = (await fetchJson(url)) as ApiQuery | null;
    const target = normalize(s);
    const matches = (data?.query?.pages ?? []).filter((p) => {
      if (p.pageprops?.disambiguation !== undefined) return false;
      const last = normalize(p.title.replace(/\s*\(.*\)$/, "")).split(/\s+/).pop();
      return last === target && /football/i.test(p.description ?? "");
    });
    return matches.length === 1 ? matches[0].title : null;
  });
}

type CommonsPage = {
  title: string;
  missing?: boolean;
  imageinfo?: Array<{ thumburl?: string; url?: string; thumbwidth?: number; thumbheight?: number; width?: number; height?: number; descriptionurl?: string; mime?: string; extmetadata?: Record<string, { value?: string }> }>;
};

/** Résultat mis en cache pour un fichier : l'image vérifiée, ou un refus motivé (licence, format, taille). */
type FileVerdict = MediaFile | { rejected: string };

function verdict(name: string, page: CommonsPage | undefined): FileVerdict {
  const info = page?.imageinfo?.[0];
  if (!page || page.missing || !info) return { rejected: "absent de Commons" };
  if (!info.mime || !/^image\/(jpeg|png|webp)$/.test(info.mime)) return { rejected: "format" };
  const meta = info.extmetadata ?? {};
  if (/true/i.test(meta.NonFree?.value ?? "")) return { rejected: "licence non libre" };
  const license = stripHtml(meta.LicenseShortName?.value ?? "");
  if (!license || !FREE_LICENSE.test(license)) return { rejected: "licence non libre" };
  const src = info.thumburl ?? info.url;
  if (!src || !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(src)) return { rejected: "hôte" };
  const width = info.thumbwidth ?? info.width ?? 0;
  const height = info.thumbheight ?? info.height ?? 0;
  if (width < 400 || height < 250) return { rejected: "trop petite" };
  const ratio = width / height;
  if (ratio > 3 || ratio < 0.4) return { rejected: "cadrage" };
  const credit = stripHtml(meta.Artist?.value ?? meta.Credit?.value ?? "").slice(0, 200) || "Wikimedia Commons";
  return {
    key: `commons:${name}`,
    url: src.replace(/\?utm_[^#]*$/, ""),
    width,
    height,
    credit,
    license,
    source: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(`File:${name}`)}`,
  };
}

/**
 * Vérifie des fichiers sur Commons (une requête par lot de 40) et ne garde que ceux sous licence libre,
 * au format photo, assez grands et au cadrage exploitable. L'ordre fourni est conservé.
 */
export async function verifyFiles(files: string[]): Promise<Outcome<MediaFile[]>> {
  const names = [...new Set(files.map(normalizeFileName))];
  if (!names.length) return { value: null, temporaryFailure: false };
  const results = await batchResolve<FileVerdict>(
    names.map((n) => `cf:${n}`),
    async (missing) => {
      const out = new Map<string, FileVerdict | null>();
      const list = missing.map((k) => k.slice(3));
      for (let i = 0; i < list.length; i += 40) {
        const chunk = list.slice(i, i + 40);
        const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=imageinfo&iiprop=url|extmetadata|mime|size&iiurlwidth=1280&iiextmetadatalanguage=fr&iiextmetadatafilter=LicenseShortName|Artist|Credit|NonFree&titles=${encodeURIComponent(chunk.map((n) => `File:${n}`).join("|"))}`;
        const data = (await fetchJson(url)) as { query?: { pages?: CommonsPage[] } } | null;
        if (!data) continue;
        for (const name of chunk) out.set(`cf:${name}`, verdict(name, data.query?.pages?.find((p) => normalizeFileName(p.title) === name)));
      }
      return out;
    },
  );
  let temporaryFailure = false;
  const value: MediaFile[] = [];
  for (const n of names) {
    const r = results.get(`cf:${n}`);
    if (!r) continue;
    temporaryFailure ||= r.temporaryFailure;
    if (r.value && !("rejected" in r.value)) value.push(r.value);
  }
  return { value: value.length ? value : null, temporaryFailure };
}
