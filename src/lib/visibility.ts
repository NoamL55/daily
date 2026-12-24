import "server-only";
import { createSessionToken, SESSION_COOKIE } from "./auth/session";
import { loadBriefing } from "./briefings";
import { todayParis } from "./time";

export type Visibility = { visible: boolean; checkedAt: string; page: string; reason: string | null; attempts: number };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Version annoncée par une page d'accueil de DAILY, ou null si aucune édition n'y figure. */
export function shownVersion(html: string): { date: string; version: string } | null {
  const tag = /data-daily-edition="(\d{4}-\d{2}-\d{2})" data-daily-version="([0-9a-f]{16})"/.exec(html);
  return tag ? { date: tag[1], version: tag[2] } : null;
}

/**
 * Contrôle réel de l'affichage : ouvre la page du site par son adresse publique, comme un navigateur, et compare
 * l'empreinte affichée à celle de l'édition enregistrée. Ce n'est pas une déduction : si la page ne la montre pas, la réponse est non.
 * La session utilisée est créée ici pour une minute et ne sort pas du serveur.
 */
export async function checkVisible(date: string, origin: string, now = new Date(), tries = 4): Promise<Visibility> {
  const page = date === todayParis(now) ? "/" : `/?d=${date}`;
  const result = (visible: boolean, reason: string | null, attempts: number): Visibility => ({ visible, checkedAt: new Date().toISOString(), page, reason, attempts });
  if (date > todayParis(now)) return result(false, "Édition datée d'un jour à venir : elle s'affichera ce jour-là.", 0);
  let reason = "";
  for (let i = 1; i <= tries; i++) {
    const expected = await loadBriefing(date);
    if (!expected) return result(false, "Aucune édition enregistrée pour cette date.", i);
    if (!expected.ok) return result(false, "Édition enregistrée mais illisible : le site garde la précédente.", i);
    if (expected.value.briefing.status === "draft") return result(false, "Édition en brouillon : passe status à published.", i);
    try {
      const res = await fetch(`${origin}${page}`, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(15_000), headers: { Cookie: `${SESSION_COOKIE}=${await createSessionToken("60s")}`, Accept: "text/html", "User-Agent": "daily-controle" } });
      if (res.status !== 200) reason = `La page a répondu ${res.status}.`;
      else {
        const shown = shownVersion(await res.text());
        if (shown?.date === date && shown.version === expected.value.fingerprint) return result(true, null, i);
        reason = shown ? `La page montre encore une autre version (édition du ${shown.date}).` : "La page s'ouvre mais ne montre aucune édition.";
      }
    } catch {
      reason = "La page n'a pas répondu à temps.";
    }
    if (i < tries) await wait(1500);
  }
  return result(false, reason, tries);
}
