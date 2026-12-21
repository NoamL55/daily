import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Chiffrement des secrets stockés en base (jeton MyGES…) : AES-256-GCM, IV aléatoire par valeur.
 * Clé : 32 octets en base64 dans DAILY_ENCRYPTION_KEY (variable d'environnement serveur uniquement).
 * Format : v1.<iv>.<tag>.<chiffré> (base64url).
 */
function key(): Buffer {
  const raw = process.env.DAILY_ENCRYPTION_KEY;
  if (!raw) throw new Error("DAILY_ENCRYPTION_KEY manquant : générer une clé avec npm run secrets:new");
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) throw new Error("DAILY_ENCRYPTION_KEY doit faire 32 octets encodés en base64");
  return buf;
}

export function encryptionConfigured(): boolean {
  try {
    key();
    return true;
  } catch {
    return false;
  }
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decrypt(value: string): string {
  const [version, iv, tag, data] = value.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Valeur chiffrée illisible");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
