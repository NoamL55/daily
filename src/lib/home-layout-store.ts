import "server-only";
import { databaseConfigured, db } from "./db/client";
import { getState, setState } from "./notifications/store";
import { HomeLayoutSchema, completeLayout, type HomeLayout } from "./home-layout";

/** null : mise en page d'origine. Une base en panne ne casse jamais l'accueil. */
export async function loadHomeLayout(): Promise<HomeLayout | null> {
  if (!databaseConfigured()) return null;
  const parsed = HomeLayoutSchema.safeParse(await getState("home-layout").catch(() => null));
  return parsed.success ? completeLayout(parsed.data) : null;
}
export const saveHomeLayout = (l: HomeLayout) => setState("home-layout", completeLayout(l));
export async function resetHomeLayout(): Promise<void> {
  await (await db()).query(`DELETE FROM notif_state WHERE key='home-layout'`);
}
