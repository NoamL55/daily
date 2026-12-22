import { sleep } from "workflow";
import type { TickHint, TickResult } from "@/lib/notifications/scheduler";

/**
 * Boucle durable du planificateur (Vercel Workflow) : un passage, puis un sommeil sans aucun calcul jusqu'au prochain
 * réveil utile. Elle survit aux redémarrages et n'a pas besoin que DAILY soit ouvert.
 * Après TICKS_PER_RUN passages, elle se relance sur la dernière version en ligne pour garder un historique court.
 */
const TICKS_PER_RUN = 150;

export async function notificationLoop(generation: number) {
  "use workflow";
  let hint: TickHint = null;
  for (let i = 0; i < TICKS_PER_RUN; i++) {
    const r: TickResult = await runTick(generation, hint);
    if (r.stop) return { stopped: generation };
    hint = r.hint;
    await sleep(new Date(r.next));
  }
  await relay(generation);
  return { relayed: generation };
}

async function runTick(generation: number, hint: TickHint): Promise<TickResult> {
  "use step";
  const { tick } = await import("@/lib/notifications/scheduler");
  return tick(generation, hint);
}

async function relay(generation: number) {
  "use step";
  const { restartLoop } = await import("@/lib/notifications/loop");
  await restartLoop(generation);
}
