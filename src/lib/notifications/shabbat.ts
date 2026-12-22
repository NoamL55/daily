import "server-only";
import { recordRun } from "@/lib/service-runs";
import { addDays, parisParts, todayParis } from "@/lib/time";
import type { Window } from "./policy";
import { getState, setState } from "./store";

/** Horaires de Chabbat à Paris (Hebcal), gardés en base pour 4 semaines : une panne d'Hebcal ne change rien. */
const STATE = "shabbat";
export type ShabbatStore = { windows: Window[]; fetchedAt: string | null; error: string | null };

/** Allumage → sortie. Une fête accolée (plusieurs allumages avant une sortie) forme une seule période. */
export function windowsFromItems(items: Array<{ category?: string; date?: string }>): Window[] {
  const out: Window[] = [];
  let start: string | null = null;
  for (const i of [...items].filter((x) => x.date && (x.category === "candles" || x.category === "havdalah") && x.date.includes("T")).sort((a, b) => Date.parse(a.date!) - Date.parse(b.date!))) {
    if (i.category === "candles") start ??= new Date(i.date!).toISOString();
    else if (start) {
      const end = new Date(i.date!).toISOString();
      if (Date.parse(end) - Date.parse(start) < 5 * 86400_000) out.push({ start, end });
      start = null;
    }
  }
  return out;
}

export async function readShabbat(): Promise<ShabbatStore> {
  return (await getState<ShabbatStore>(STATE)) ?? { windows: [], fetchedAt: null, error: null };
}

export async function refreshShabbat(now = new Date(), fetchImpl: typeof fetch = fetch): Promise<ShabbatStore> {
  const old = await readShabbat();
  if (process.env.DAILY_DISABLE_LIVE === "1" && fetchImpl === fetch) return old;
  const today = todayParis(now);
  // Vendredi en cours ou à venir ; le samedi, celui de la veille.
  const wd = parisParts(now).weekday;
  const friday = addDays(today, wd === 6 ? -1 : (5 - wd + 7) % 7);
  const found = new Map(old.windows.filter((w) => Date.parse(w.end) > now.getTime() - 86400_000).map((w) => [w.start.slice(0, 10), w]));
  let error: string | null = null;
  for (let i = 0; i < 4; i++) {
    const [y, m, d] = addDays(friday, 7 * i).split("-");
    try {
      const res = await fetchImpl(`https://www.hebcal.com/shabbat?cfg=json&geonameid=2988507&b=18&M=on&leyning=off&gy=${y}&gm=${m}&gd=${d}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`Hebcal a répondu ${res.status}`);
      const body = (await res.json()) as { items?: Array<{ category?: string; date?: string }> };
      for (const w of windowsFromItems(body.items ?? [])) found.set(w.start.slice(0, 10), w);
    } catch (e) {
      error = e instanceof Error ? e.message : "Hebcal indisponible";
    }
  }
  void recordRun("hebcal", !error, { error: error ?? undefined });
  const next: ShabbatStore = { windows: [...found.values()].sort((a, b) => a.start.localeCompare(b.start)), fetchedAt: error ? old.fetchedAt : now.toISOString(), error };
  await setState(STATE, next);
  return next;
}
