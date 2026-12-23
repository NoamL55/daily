import "server-only";
import { databaseConfigured } from "./db/client";
import { MachineSchema, type Machine } from "./records";
import { readRecords } from "./records-store";
import { getStore } from "./store";

/** Appareils déclarés : ceux enregistrés dans DAILY, sinon le fichier privé de départ. Jamais écrits dans le code public. */
export async function loadMachines(): Promise<Record<string, Machine>> {
  const start: Record<string, Machine> = {};
  try {
    const raw = JSON.parse((await getStore().readHardware()) ?? "{}") as { appareils?: Record<string, unknown> };
    for (const [id, value] of Object.entries(raw.appareils ?? {})) {
      const m = MachineSchema.safeParse(value);
      if (m.success) start[id] = m.data;
    }
  } catch {
    // Fichier absent ou illisible : aucun appareil de départ.
  }
  if (!databaseConfigured()) return start;
  const saved = await readRecords("materiel").catch(() => ({}));
  const all: Record<string, unknown> = { ...start, ...Object.fromEntries(Object.entries(saved).map(([k, e]) => [k, e.value])) };
  // Une valeur nulle est un appareil retiré : il ne revient pas depuis le fichier de départ.
  return Object.fromEntries(Object.entries(all).flatMap(([id, v]) => {
    const m = MachineSchema.safeParse(v);
    return m.success ? [[id, m.data]] : [];
  }));
}
