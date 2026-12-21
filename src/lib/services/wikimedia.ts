import "server-only";
import { recordRun } from "@/lib/service-runs";
import type { ImageRef } from "../schema/briefing";

/**
 * Illustrations autorisées depuis Wikipédia / Wikimedia Commons.
 * - On ne garde que les fichiers dont Commons publie une licence libre (ou le domaine public).
 * - L'auteur, la licence et la page d'origine sont toujours repris.
 * - Le résultat est marqué « illustration » : il montre le sujet, jamais l'événement.
 */

const UA = "daily-app/1.0 (personal private dashboard)";
const TTL = 24 * 3600_000;
const cache = new Map<string, { at: number; value: ImageRef | null }>();
const inflight = new Map<string, Promise<ImageRef | null>>();

const FREE_LICENSE = /^(cc[ -]?(by|by-sa|0|zero)|public domain|pd|domaine public|gfdl|attribution|no restrictions)/i;

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
}

async function getJson(url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(6000), next: { revalidate: 86400 } });
  } catch (error) {
    void recordRun("wikimedia", false, { error });
    throw error;
  }
  if (!res.ok) {
    void recordRun("wikimedia", false, { error: `Wikimedia a répondu ${res.status}` });
    throw new Error(`HTTP ${res.status}`);
  }
  void recordRun("wikimedia", true);
  return res.json();
}

/** Métadonnées Commons d'un fichier : vignette 1600 px, auteur, licence, page. Null si la licence n'est pas libre. */
export async function commonsFile(fileName: string, alt: string): Promise<ImageRef | null> {
  const title = fileName.startsWith("File:") ? fileName : `File:${fileName}`;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=1600&titles=${encodeURIComponent(title)}`;
  const data = (await getJson(url)) as { query?: { pages?: Record<string, { title?: string; imageinfo?: Array<{ thumburl?: string; url?: string; descriptionurl?: string; mime?: string; extmetadata?: Record<string, { value?: string }> }> }> } };
  const page = Object.values(data.query?.pages ?? {})[0];
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  if (info.mime && !/^image\/(jpeg|png|webp|gif|svg\+xml)$/.test(info.mime)) return null;
  const meta = info.extmetadata ?? {};
  const license = stripHtml(meta.LicenseShortName?.value ?? "");
  if (!license || !FREE_LICENSE.test(license)) return null;
  const src = info.thumburl ?? info.url;
  if (!src || !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(src)) return null;
  const credit = stripHtml(meta.Artist?.value ?? meta.Credit?.value ?? "").slice(0, 200) || "Wikimedia Commons";
  return {
    url: src,
    alt,
    credit,
    license,
    source: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
    kind: "illustration",
  };
}

/**
 * Image principale d'un article Wikipédia (« fr:Eurostar », « en:Paris Saint-Germain F.C. », ou « Eurostar » = fr).
 * Utile pour illustrer le sujet d'une actualité quand aucune photo de l'événement n'est fournie.
 */
export async function wikipediaIllustration(reference: string, alt: string): Promise<ImageRef | null> {
  const key = `wp:${reference}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const running = inflight.get(key);
  if (running) return running;
  const task = (async () => {
    try {
      const m = /^([a-z]{2,3}):(.+)$/.exec(reference.trim());
      const lang = m ? m[1] : "fr";
      const title = (m ? m[2] : reference).trim().replace(/ /g, "_");
      if (!title || title.length > 200) return null;
      const summary = (await getJson(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`)) as { originalimage?: { source?: string }; thumbnail?: { source?: string }; type?: string };
      if (summary.type === "disambiguation") return null;
      const source = summary.originalimage?.source ?? summary.thumbnail?.source;
      const file = source ? decodeURIComponent(new URL(source).pathname.split("/").filter((p) => p.includes(".")).pop() ?? "").replace(/^\d+px-/, "") : "";
      if (!file) return null;
      return await commonsFile(file, alt);
    } catch {
      return null;
    }
  })();
  inflight.set(key, task);
  const value = await task.finally(() => inflight.delete(key));
  cache.set(key, { at: Date.now(), value });
  return value;
}

export async function resolveIllustration(spec: { wikipedia?: string; commons?: string } | undefined, alt: string): Promise<ImageRef | null> {
  if (!spec || process.env.DAILY_DISABLE_LIVE === "1") return null;
  if (spec.commons) {
    const key = `c:${spec.commons}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL) return hit.value;
    const value = await commonsFile(spec.commons, alt).catch(() => null);
    cache.set(key, { at: Date.now(), value });
    if (value) return value;
  }
  return spec.wikipedia ? wikipediaIllustration(spec.wikipedia, alt) : null;
}

const STOP = new Set(["Une", "Un", "Le", "La", "Les", "Des", "Du", "De", "Au", "Aux", "Et", "Ou", "En", "Pour", "Par", "Sur", "Avec", "Dans", "Selon", "Après", "Avant", "Face", "Comment", "Pourquoi", "Quand", "Nouvelle", "Nouveau", "Nouveaux", "Nouvelles", "Ce", "Cette", "Ces", "Son", "Sa", "Ses", "Il", "Elle", "Ils", "Elles", "On", "Mais", "Encore", "Déjà", "Rien", "Tout", "Tous", "Toute", "Toutes", "Plus", "Moins", "Trop", "Très", "Pas", "Aucun", "Aucune", "Chaque", "Certains", "Plusieurs", "Quel", "Quelle", "Quels", "Quelles", "Voici", "Voilà", "Enfin", "Ainsi", "Alors", "Hier", "Aujourd", "Demain", "Ici", "Là", "Si", "Ne", "Faut", "Peut", "Fin", "Début", "Retour", "Hausse", "Baisse", "Record", "Incident", "Alerte", "Mise", "Point", "Bilan", "Guide", "Test", "Essai", "Analyse", "Enquête", "Officiel", "Officielle", "Grand", "Grande", "Petit", "Petite"]);

/**
 * Sujets candidats tirés du titre : groupes de mots à majuscule (noms propres, marques,
 * lieux) et sigles, avec un nombre éventuel (« GTA 6 »). Les mots courants en tête de phrase sont ignorés.
 */
export function subjectCandidates(title: string, extra: string[] = []): string[] {
  const words = title.replace(/[«»"“”:;,!?()\[\]]/g, " ").split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let current: string[] = [];
  const flush = () => {
    if (current.length) out.push(current.join(" "));
    current = [];
  };
  words.forEach((w, i) => {
    const clean = w.replace(/^[ld]['’]/i, "").replace(/['’]s$/, "");
    const isAcronym = /^[A-Z0-9][A-Z0-9&.-]{1,}$/.test(clean) && /[A-Z]/.test(clean);
    const isProper = /^[A-ZÀ-Ý][a-zà-ÿ]/.test(clean) && !(i === 0 && STOP.has(clean)) && !STOP.has(clean);
    const isNumberAfter = /^\d{1,4}$/.test(clean) && current.length > 0;
    if (isAcronym || isProper || isNumberAfter) current.push(clean);
    else flush();
  });
  flush();
  const all = [...extra, ...out].map((c) => c.trim()).filter((c) => c.length >= 2 && c.length <= 80);
  return [...new Set(all)].slice(0, 6);
}

/**
 * Illustration trouvée automatiquement : la page Wikipédia dont le titre correspond EXACTEMENT
 * à un sujet du titre (redirections suivies), seulement si son image est sous licence libre.
 * Jamais de recherche floue : pas d'image plutôt qu'une image sans rapport.
 */
export async function autoIllustration(title: string, alt: string, extra: string[] = [], lang = "fr"): Promise<ImageRef | null> {
  if (process.env.DAILY_DISABLE_LIVE === "1") return null;
  const candidates = subjectCandidates(title, extra);
  if (!candidates.length) return null;
  const key = `auto:${lang}:${candidates.join("|")}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const running = inflight.get(key);
  if (running) return running;
  const task = (async () => {
    try {
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=name&pilicense=free&titles=${encodeURIComponent(candidates.join("|"))}`;
      const data = (await getJson(url)) as { query?: { pages?: Record<string, { title: string; pageimage?: string; missing?: string }>; redirects?: Array<{ from: string; to: string }>; normalized?: Array<{ from: string; to: string }> } };
      const pages = Object.values(data.query?.pages ?? {}).filter((p) => p.pageimage && p.missing === undefined);
      // Ordre de préférence : celui des candidats (les plus spécifiques en premier).
      const resolve = (c: string) => {
        let t = c;
        for (const n of data.query?.normalized ?? []) if (n.from === t) t = n.to;
        for (const r of data.query?.redirects ?? []) if (r.from === t) t = r.to;
        return t;
      };
      for (const c of candidates) {
        const page = pages.find((p) => p.title === resolve(c));
        if (!page?.pageimage) continue;
        const image = await commonsFile(page.pageimage, alt).catch(() => null);
        if (image) return { ...image, caption: `Illustration : ${page.title} (choisie automatiquement), pas une photographie de l'événement.` };
      }
      return null;
    } catch {
      return null;
    }
  })();
  inflight.set(key, task);
  const value = await task.finally(() => inflight.delete(key));
  cache.set(key, { at: Date.now(), value });
  return value;
}
