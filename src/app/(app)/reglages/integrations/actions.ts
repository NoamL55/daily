"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/guard";
import { psgOverview } from "@/lib/football";
import { clearFootballCache } from "@/lib/football/cache";

/**
 * Vide le cache football de cette instance puis relit les derniers et prochains matchs du PSG.
 * Le cache persistant (journées, saisons) n'est pas effacé : il sera rechargé, pas perdu.
 * Sur Vercel, seule l'instance qui traite la demande est concernée.
 */
export async function reloadFootball(): Promise<{ ok: boolean; message: string }> {
  await requireSession();
  clearFootballCache();
  const overview = await psgOverview().catch(() => null);
  revalidatePath("/reglages/integrations");
  if (!overview) return { ok: false, message: "Rechargement impossible : le fournisseur ne répond pas." };
  const failed = overview.last.stale || overview.next.stale;
  return failed
    ? { ok: false, message: `Fournisseur en erreur : ${overview.last.error ?? overview.next.error ?? "réponse incomplète"}.` }
    : { ok: true, message: `Cache vidé et rechargé : ${overview.last.value.length} derniers matchs, ${overview.next.value.length} prochains.` };
}
