import "server-only";
import { illustrateBriefing } from "./media/engine";
import type { Briefing } from "./schema/briefing";

/**
 * Enrichit l'édition affichée : chaque article sans photo reçoit, si possible, une illustration
 * autorisée clairement marquée comme telle, choisie par le moteur d'images (src/lib/media/engine.ts :
 * sujet exact, puis thème, puis défaut de rubrique ; sans répétition dans l'édition et stable d'une
 * actualisation à l'autre). Les données publiées ne sont pas modifiées.
 */
export async function enrichBriefing(b: Briefing): Promise<Briefing> {
  if (process.env.DAILY_DISABLE_LIVE === "1") return b;
  try {
    return await illustrateBriefing(b);
  } catch {
    return b;
  }
}
