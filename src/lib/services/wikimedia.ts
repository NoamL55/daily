import "server-only";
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
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(6000), next: { revalidate: 86400 } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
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
