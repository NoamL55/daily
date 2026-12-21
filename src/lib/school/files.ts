/** Outils purs pour les fichiers d'école (noms, types MIME, liens de téléchargement). */

export const MAX_FILE_BYTES = 200 * 1024 * 1024;

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  zip: "application/zip",
  rar: "application/vnd.rar",
  "7z": "application/x-7z-compressed",
  gz: "application/gzip",
  tar: "application/x-tar",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  json: "application/json",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  mp3: "audio/mpeg",
  iso: "application/x-iso9660-image",
  ova: "application/x-virtualbox-ova",
};

export function extensionOf(name: string): string {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(name.trim());
  return m ? m[1].toLowerCase() : "";
}

/** Type MIME déduit de l'extension (MyGES renvoie parfois un Content-Type faux). */
export function mimeOf(name: string): string {
  return MIME[extensionOf(name)] ?? "application/octet-stream";
}

/** Nom de fichier sans séparateur de chemin ni caractère de contrôle. */
export function safeFileName(name: string, fallback = "fichier"): string {
  const cleaned = name.replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 180);
  return cleaned && cleaned !== "." && cleaned !== ".." ? cleaned : fallback;
}

/** En-tête Content-Disposition RFC 6266 : nom ASCII de repli et nom UTF-8 encodé. */
export function contentDisposition(name: string): string {
  const safe = safeFileName(name);
  const ascii = safe.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "_").replace(/["\\%]/g, "_");
  const encoded = encodeURIComponent(safe).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** Nom transmis par un en-tête Content-Disposition amont, s'il y en a un. */
export function nameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header);
  if (star) {
    try {
      return decodeURIComponent(star[1].trim());
    } catch {
      /* nom mal encodé : on tente le paramètre simple */
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/.exec(header);
  return plain ? plain[1].trim() : null;
}

export const FILE_KINDS = ["cours", "projet"] as const;
export type FileKind = (typeof FILE_KINDS)[number];
export const SAFE_ID = /^[A-Za-z0-9_-]{1,40}$/;

/** Lien de téléchargement interne (session du propriétaire). */
export function downloadHref(kind: FileKind, ids: string[]): string {
  return `/api/v1/school/files/${kind}/${ids.map(encodeURIComponent).join("/")}`;
}

export function formatBytes(bytes: number | undefined): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ko`;
  return `${(bytes / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}
