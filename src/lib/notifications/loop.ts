import "server-only";
import { after } from "next/server";
import { getRun, start } from "workflow/api";
import { sanitizeRunText } from "@/lib/service-runs";
import { notificationLoop } from "@/workflows/notifications";
import { claimGeneration, needsRestart, patchScheduler, readScheduler, schedulerEnabled, type SchedulerState } from "./scheduler";

async function launch(previous: SchedulerState | null, cancelPrevious = true) {
  const generation = await claimGeneration(previous);
  if (generation === null) return;
  try {
    const run = process.env.VERCEL ? await start(notificationLoop, [generation], { deploymentId: "latest" }) : await start(notificationLoop, [generation]);
    await patchScheduler(generation, { runId: run.runId });
    // L'ancienne boucle s'arrêterait seule à son prochain passage ; on lui évite des réveils inutiles.
    if (cancelPrevious && previous?.runId) await getRun(previous.runId).cancel().catch(() => {});
  } catch (error) {
    await patchScheduler(generation, { lastError: `Démarrage impossible : ${sanitizeRunText(error) ?? "erreur"}` });
  }
}

export async function restartLoop(generation: number) {
  const state = await readScheduler();
  if (state?.generation === generation) await launch(state, false);
}

let lastCheck = 0;

/** Vérifie que la boucle vit, et la relance au besoin. Appelée à l'ouverture de l'app et une fois par jour par Vercel. */
export async function ensureLoop(force = false): Promise<void> {
  if (!schedulerEnabled() || (!force && Date.now() - lastCheck < 5 * 60_000)) return;
  lastCheck = Date.now();
  try {
    const state = await readScheduler();
    if (needsRestart(state)) await launch(state);
  } catch {
    // Jamais bloquant pour l'affichage : nouvel essai à la prochaine ouverture.
    lastCheck = 0;
  }
}

/** Réveille la boucle tout de suite (tâche modifiée, réglage changé, briefing publié). */
export async function poke(): Promise<void> {
  if (!schedulerEnabled()) return;
  try {
    const state = await readScheduler();
    if (needsRestart(state) || !state?.runId) return void (await launch(state));
    // Un passage peut être en cours : il aurait lu les données d'avant. On réessaie jusqu'à interrompre le sommeil suivant.
    for (let i = 0; i < 6; i++) {
      if ((await getRun(state.runId).wakeUp()).stoppedCount > 0) return;
      await new Promise((r) => setTimeout(r, 2500));
    }
  } catch {
    await ensureLoop(true);
  }
}

/** Réveil après la réponse. Ne fait jamais échouer l'action de l'utilisateur, déjà enregistrée. */
export function pokeSoon(): void {
  try {
    after(poke);
  } catch {
    // Hors d'une requête (tests) : la boucle verra le changement à son prochain passage.
  }
}
