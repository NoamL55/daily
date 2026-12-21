/**
 * Décodage des entités HTML (&eacute;, &#039;, &#x27;, &amp;…) en texte brut.
 * Le résultat reste du texte : il est affiché par React (échappé), jamais injecté comme HTML.
 */

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0",
  eacute: "é", egrave: "è", ecirc: "ê", euml: "ë", Eacute: "É", Egrave: "È", Ecirc: "Ê", Euml: "Ë",
  aacute: "á", agrave: "à", acirc: "â", auml: "ä", atilde: "ã", aring: "å", Agrave: "À", Acirc: "Â", Auml: "Ä", Aacute: "Á",
  iacute: "í", igrave: "ì", icirc: "î", iuml: "ï", Icirc: "Î", Iuml: "Ï",
  oacute: "ó", ograve: "ò", ocirc: "ô", ouml: "ö", otilde: "õ", oslash: "ø", Ocirc: "Ô", Ouml: "Ö",
  uacute: "ú", ugrave: "ù", ucirc: "û", uuml: "ü", Ugrave: "Ù", Ucirc: "Û", Uuml: "Ü",
  ccedil: "ç", Ccedil: "Ç", ntilde: "ñ", Ntilde: "Ñ", yuml: "ÿ", yacute: "ý",
  oelig: "œ", OElig: "Œ", aelig: "æ", AElig: "Æ", szlig: "ß",
  laquo: "«", raquo: "»", lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„",
  ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·", deg: "°", euro: "€", pound: "£", cent: "¢", yen: "¥",
  copy: "©", reg: "®", trade: "™", sect: "§", para: "¶", times: "×", divide: "÷", plusmn: "±",
  frac12: "½", frac14: "¼", frac34: "¾", sup2: "²", sup3: "³", ordf: "ª", ordm: "º", iexcl: "¡", iquest: "¿",
  thinsp: "\u2009", ensp: "\u2002", emsp: "\u2003", zwnj: "\u200c", zwj: "\u200d", shy: "",
};

function fromCodePoint(n: number): string | null {
  if (!Number.isFinite(n) || n <= 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return null;
  return String.fromCodePoint(n);
}

/** Remplace les entités connues ; une entité inconnue est laissée telle quelle. Un seul passage (pas de double décodage). */
export function decodeEntities(input: string): string {
  if (!input || !input.includes("&")) return input;
  return input.replace(/&(#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/g, (whole, body: string) => {
    if (body[0] === "#") {
      const n = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return fromCodePoint(n) ?? whole;
    }
    return Object.prototype.hasOwnProperty.call(NAMED, body) ? NAMED[body] : whole;
  });
}

/** HTML → texte : sauts de ligne conservés, balises retirées, entités décodées, espaces insécables normalisés. */
export function htmlToText(html: unknown): string {
  if (typeof html !== "string") return "";
  const text = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  return decodeEntities(text)
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
