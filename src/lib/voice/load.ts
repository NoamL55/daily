import "server-only";
import { entriesToSchedule } from "@/components/sections/agenda/shared";
import { psgOverview } from "../football";
import { loadDay } from "../planner/day";
import { isTechnicalText } from "../quality";
import type { Briefing } from "../schema/briefing";
import { getWeather } from "../services/weather";
import { addDays, parisParts } from "../time";
import { loadPlan } from "../trips/load";
import { loadInnovations } from "../innovations";
import { buildVoiceScript, type Discovery, type VoiceChapter } from "./script";

const PROJECTS = [["dars", "DARS", "/innovations/dars", "darsInnovations"], ["le-dernier-soleil", "Le Dernier Soleil", "/innovations/dernier-soleil", "lastSunInnovations"]] as const;
/** Fiches citées par l'édition lue, avec leur nom réel ; une fiche introuvable est ignorée. */
async function discoveries(b: Briefing | null): Promise<Discovery[]> {
  if (!b) return [];
  const lists = await Promise.all(PROJECTS.map(async ([key, project, href, field]) => {
    if (!b[field].length) return [];
    const items = (await loadInnovations(key).catch(() => null))?.file.items ?? [];
    return b[field].flatMap((ref) => {
      const f = items.find((x) => x.id === ref.id);
      return f ? [{ name: f.name, project, summary: ref.note?.trim() || f.useCase, image: f.images?.find((x) => x.kind !== "logo"), href: `${href}?fiche=${encodeURIComponent(f.id)}` }] : [];
    }).slice(0, 2);
  }));
  return lists.flat();
}

/** Rassemble ce que l'accueil affiche déjà. Une source en panne retire son chapitre, sans bloquer les autres. */
export async function loadVoiceChapters(o: { briefing: Briefing | null; today: string; isToday: boolean; archiveDate: string | null }): Promise<VoiceChapter[]> {
  const { briefing, today, archiveDate } = o;
  const archive = Boolean(archiveDate);
  const [day, weather, football, tomorrow] = archive
    ? [null, null, null, null]
    : await Promise.all([loadDay(today).catch(() => null), getWeather().catch(() => null), psgOverview().catch(() => null), loadPlan(addDays(today, 1)).catch(() => null)]);
  const { hour, minutes } = parisParts();
  const owner = process.env.DAILY_OWNER_NAME?.trim();
  const hello = `${hour < 5 || hour >= 18 ? "Bonsoir" : "Bonjour"}${owner ? ` ${owner}` : ""}`;
  return buildVoiceScript({
    date: archiveDate ?? today,
    archive,
    isToday: o.isToday,
    // La salutation d'une édition plus ancienne n'est pas reprise telle quelle.
    greeting: briefing?.greeting && (o.isToday || archive) && !isTechnicalText(briefing.greeting) ? briefing.greeting : hello,
    briefing,
    schedule: day ? { events: entriesToSchedule(day.entries, today), confirmed: day.origin !== "habitual", nowMinutes: minutes } : archive && briefing ? { events: briefing.schedule, confirmed: true, nowMinutes: null } : null,
    weather: weather ? { location: weather.location, temperature: weather.current.temperature, label: weather.current.label, min: weather.today.min, max: weather.today.max } : null,
    psg: { next: football?.next.value.find((m) => m.status === "scheduled") ?? null, last: football?.last.value.find((m) => m.status === "finished" && m.score) ?? null },
    tomorrow: tomorrow?.message ?? null,
    discoveries: await discoveries(o.isToday || archive ? briefing : null),
  });
}
