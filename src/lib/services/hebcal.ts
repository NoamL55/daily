import "server-only";
import { recordRun } from "@/lib/service-runs";

export type LiveShabbat = { parasha: string | null; candleLighting: string | null; havdalah: string | null; convention: string; fetchedAt: string; sourceUrl: string };

let cache: { at: number; value: LiveShabbat } | null = null;
const TTL = 6 * 3600_000;
const PARIS_GEONAME = "2988507";

/** Horaires Hebcal pour Paris (diaspora). Allumage 18 min avant le coucher du soleil, sortie à la tombée de la nuit (soleil à 8,5° sous l'horizon). */
export async function getLiveShabbat(): Promise<LiveShabbat | null> {
  if (process.env.DAILY_DISABLE_LIVE === "1") return null;
  if (cache && Date.now() - cache.at < TTL) return cache.value;
  const url = `https://www.hebcal.com/shabbat?cfg=json&geonameid=${PARIS_GEONAME}&b=18&M=on&lg=fr&leyning=off`;
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (!res.ok) {
      void recordRun("hebcal", false, { error: `Hebcal a répondu ${res.status}` });
      return cache?.value ?? null;
    }
    const body = (await res.json()) as { items?: Array<{ category: string; title: string; date: string; hebrew?: string }> };
    const items = body.items ?? [];
    const candles = items.find((i) => i.category === "candles");
    const havdalah = items.find((i) => i.category === "havdalah");
    const parasha = items.find((i) => i.category === "parashat");
    const value: LiveShabbat = {
      parasha: parasha ? parasha.title.replace(/^Parachat\s+/i, "") : null,
      candleLighting: candles?.date ?? null,
      havdalah: havdalah?.date ?? null,
      convention: "Hebcal, Paris : allumage 18 minutes avant le coucher du soleil ; sortie à la tombée de la nuit (soleil à 8,5° sous l'horizon).",
      fetchedAt: new Date().toISOString(),
      sourceUrl: "https://www.hebcal.com/shabbat?geonameid=2988507",
    };
    cache = { at: Date.now(), value };
    void recordRun("hebcal", true);
    return value;
  } catch (error) {
    void recordRun("hebcal", false, { error });
    return cache?.value ?? null;
  }
}
