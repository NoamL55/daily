/**
 * Utilitaires purs partagés par le serveur et l'interface : clé d'identité d'une image,
 * vignettes Wikimedia dimensionnées et lien vers la licence.
 */

/** Largeurs de vignettes servies par Wikimedia (les largeurs non standard, ex. 640 px, renvoient une erreur 400). */
export const WIKIMEDIA_STEPS = [330, 500, 960, 1280, 1920] as const;

/** Nom de fichier Commons normalisé (espaces, première lettre en majuscule). */
export function normalizeFileName(name: string): string {
  const bare = name.replace(/^(?:File|Fichier|Image):/i, "").replace(/_/g, " ").trim();
  return bare.charAt(0).toUpperCase() + bare.slice(1);
}

const WIKIMEDIA_RE = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/(?:commons|[a-z-]+)\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/i;

/**
 * Identité d'une image, indépendante de sa taille : deux vignettes du même fichier Commons ont la même clé.
 * Sert à l'anti-répétition (pas deux fois la même image dans une édition).
 */
export function mediaKeyOf(url: string): string {
  const m = WIKIMEDIA_RE.exec(url);
  if (m) {
    let file = m[1];
    try {
      file = decodeURIComponent(file);
    } catch {
      // nom déjà décodé
    }
    return `commons:${normalizeFileName(file)}`;
  }
  try {
    const u = new URL(url);
    return `url:${u.host}${u.pathname}`;
  } catch {
    return `url:${url}`;
  }
}

const THUMB_RE = /^(https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/[a-z-]+\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+\/)(\d+)px-([^/?#]+)(?:\?.*)?$/i;

/**
 * Pour une vignette Wikimedia (…/thumb/…/1280px-Nom.jpg), renvoie un srcset aux largeurs standard
 * inférieures ou égales à celle fournie (jamais plus grand : l'original pourrait être plus petit).
 * Null pour toute autre URL.
 */
export function wikimediaSrcSet(url: string): { src: string; srcSet: string } | null {
  const m = THUMB_RE.exec(url);
  if (!m) return null;
  const [, prefix, widthText, file] = m;
  const width = Number(widthText);
  if (/\.svg$/i.test(file)) return null;
  const widths = [...new Set([...WIKIMEDIA_STEPS.filter((w) => w < width), width])].sort((a, b) => a - b);
  const at = (w: number) => `${prefix}${w}px-${file}`;
  return { src: at(width), srcSet: widths.map((w) => `${at(w)} ${w}w`).join(", ") };
}

/** Page officielle d'une licence courante (Creative Commons, domaine public). Null si inconnue. */
export function licenseUrl(license?: string | null): string | null {
  if (!license) return null;
  const l = license.trim();
  const cc = /^CC[ -]?(BY(?:-SA|-NC|-ND|-NC-SA|-NC-ND)?)[ -]?(\d\.\d)?/i.exec(l);
  if (cc) return `https://creativecommons.org/licenses/${cc[1].toLowerCase()}/${cc[2] ?? "4.0"}/deed.fr`;
  if (/^CC0|^CC[ -]?zero/i.test(l)) return "https://creativecommons.org/publicdomain/zero/1.0/deed.fr";
  if (/public domain|domaine public|^PD/i.test(l)) return "https://creativecommons.org/publicdomain/mark/1.0/deed.fr";
  if (/^GFDL/i.test(l)) return "https://www.gnu.org/licenses/fdl-1.3.html";
  if (/^Licence Pexels|^Pexels/i.test(l)) return "https://www.pexels.com/fr-fr/license/";
  if (/^Licence Unsplash|^Unsplash/i.test(l)) return "https://unsplash.com/fr/licence";
  return null;
}

/** Cadrage CSS (object-position) d'une image selon son point d'intérêt. */
export function focusPosition(focus?: string | null): string | undefined {
  if (focus === "face") return "50% 25%";
  if (focus === "top") return "50% 12%";
  if (focus === "bottom") return "50% 85%";
  return undefined;
}
