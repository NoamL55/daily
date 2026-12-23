import "server-only";
import { randomUUID } from "node:crypto";
import { normalizeAppearance, type Appearance } from "./appearance";
import type { SharedAppearance } from "./appearance-sync";
import { decrypt, encrypt } from "./crypto";
import { databaseConfigured, db } from "./db/client";
import { getState, setState } from "./notifications/store";

/** Apparence commune à tous les appareils. La photo, envoyée seulement sur demande, est chiffrée. */
const LOOK = "appearance";
const PHOTO = "appearance-photo";
export const MAX_PHOTO = 2_000_000;

export async function loadShared(): Promise<SharedAppearance> {
  if (!databaseConfigured()) return { available: false, appearance: null, photo: null };
  // L'identifiant seul : la photo n'est lue que si l'appareil ne l'a pas déjà.
  const [look, photo] = await Promise.all([getState(LOOK), (await db()).query(`SELECT value->>'id' AS id FROM notif_state WHERE key=$1`, [PHOTO])]);
  return { available: true, appearance: look ? normalizeAppearance(look) : null, photo: photo[0] ? String(photo[0].id) : null };
}

/** Fusion faite par la base : deux appareils qui enregistrent en même temps ne s'effacent pas. */
export async function saveShared(patch: Partial<Appearance>): Promise<void> {
  await (await db()).query(
    `INSERT INTO notif_state (key, value, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (key) DO UPDATE SET value = notif_state.value || EXCLUDED.value, updated_at=now()`,
    [LOOK, JSON.stringify(patch)],
  );
}

export const isJpeg = (b: Buffer) => b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

export async function savePhoto(jpeg: Buffer): Promise<string> {
  const id = randomUUID();
  await setState(PHOTO, { id, data: encrypt(jpeg.toString("base64")) });
  return id;
}

export async function loadPhoto(): Promise<Buffer | null> {
  const stored = await getState<{ data: string }>(PHOTO);
  return stored ? Buffer.from(decrypt(stored.data), "base64") : null;
}

export async function deletePhoto(): Promise<void> {
  await (await db()).query(`DELETE FROM notif_state WHERE key=$1`, [PHOTO]);
}
