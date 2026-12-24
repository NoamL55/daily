import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Secret partagé avec le webhook du dépôt privé. Absent : aucun signal n'est accepté, la lecture régulière continue seule. */
export function signalSecret(): string | null {
  const secret = process.env.DAILY_GITHUB_SIGNAL_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

export function signatureValid(body: string, header: string | null): boolean {
  const secret = signalSecret();
  if (!secret || !header || !/^sha256=[0-9a-f]{64}$/.test(header)) return false;
  return timingSafeEqual(createHmac("sha256", secret).update(body, "utf8").digest(), Buffer.from(header.slice(7), "hex"));
}
