import "server-only";
import { listEditions, loadBriefing } from "@/lib/briefings";
import type { Briefing } from "@/lib/schema/briefing";
import { getStore } from "@/lib/store";
import { cached } from "./cache";
import { mergeTransfers, type MergedTransfer } from "./transfers";

/** Nombre d'éditions relues pour reconstituer les dossiers du mercato. */
export const MERCATO_EDITIONS = 30;

export type Mercato = { transfers: MergedTransfer[]; editionsRead: number; from: string | null; to: string | null; error?: string };

/**
 * Dossiers du mercato publiés dans les 30 dernières éditions disponibles jusqu'à `upTo` (incluse).
 * L'édition affichée (`shown`) est toujours prise telle quelle, même si elle vient d'être publiée.
 */
export async function loadMercato(shown: Briefing | null, upTo?: string | null): Promise<Mercato> {
  const limit = upTo ?? shown?.date ?? null;
  try {
    const r = await cached(`mercato:${limit ?? "dernier"}`, 5 * 60_000, async () => {
      const [dates, index] = await Promise.all([listEditions(), getStore().index()]);
      const wanted = [...dates].sort((a, b) => b.localeCompare(a)).filter((d) => !limit || d <= limit).slice(0, MERCATO_EDITIONS);
      const editions: Array<{ date: string; transfers: Briefing["psg"]["transfers"] }> = [];
      for (const date of wanted) {
        if (shown && date === shown.date) continue;
        const outcome = await loadBriefing(date, index.updates[date] ?? []).catch(() => null);
        if (outcome?.ok && outcome.value.briefing.status !== "draft") editions.push({ date, transfers: outcome.value.briefing.psg.transfers });
      }
      return editions;
    });
    const editions = shown ? [...r.value, { date: shown.date, transfers: shown.psg.transfers }] : r.value;
    const dates = editions.map((e) => e.date).sort();
    return { transfers: mergeTransfers(editions), editionsRead: editions.length, from: dates[0] ?? null, to: dates[dates.length - 1] ?? null, error: r.stale ? r.error : undefined };
  } catch (error) {
    const editions = shown ? [{ date: shown.date, transfers: shown.psg.transfers }] : [];
    return { transfers: mergeTransfers(editions), editionsRead: editions.length, from: shown?.date ?? null, to: shown?.date ?? null, error: error instanceof Error ? error.message : "Historique des éditions indisponible" };
  }
}
