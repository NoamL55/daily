import "server-only";
import { entriesToSchedule } from "@/components/sections/agenda/shared";
import { psgOverview } from "../football";
import { loadDay } from "../planner/day";
import { isTechnicalText } from "../quality";
import type { Briefing } from "../schema/briefing";
import { getWeather } from "../services/weather";
import { addDays, parisParts } from "../time";
import { loadPlan } from "../trips/load";
import { buildVoiceScript, type VoiceChapter } from "./script";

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
  });
}
