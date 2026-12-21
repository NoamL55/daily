import "server-only";
import { z } from "zod";
import type { ScheduleEvent } from "./schema/briefing";
import { weekdayOf } from "./time";

/**
 * Planning habituel, utilisé seulement quand ni l'agenda ni le briefing ne fournissent d'événement.
 * Il est configuré côté serveur dans DAILY_HABITUAL_SCHEDULE (jamais dans le code public), par ex. :
 * [{"days":[1,2,3],"start":"09:30","end":"17:30","title":"Entreprise","category":"work"},
 *  {"days":[4,5],"title":"École","category":"school"}]
 * Chaque créneau est marqué « assumed » : jamais présenté comme confirmé.
 */
const SlotSchema = z.object({
  days: z.array(z.number().int().min(0).max(6)).min(1),
  start: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  end: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  title: z.string().min(1).max(120),
  category: z.enum(["work", "school", "rest", "appointment", "personal", "other"]).default("other"),
  location: z.string().max(200).optional(),
});

let cache: { raw: string | undefined; slots: z.infer<typeof SlotSchema>[] } | null = null;

function slots(): z.infer<typeof SlotSchema>[] {
  const raw = process.env.DAILY_HABITUAL_SCHEDULE;
  if (cache && cache.raw === raw) return cache.slots;
  let parsed: z.infer<typeof SlotSchema>[] = [];
  try {
    const r = z.array(SlotSchema).safeParse(JSON.parse(raw || "[]"));
    parsed = r.success ? r.data : [];
  } catch {
    parsed = [];
  }
  cache = { raw, slots: parsed };
  return parsed;
}

export function habitualSchedule(date: string): ScheduleEvent[] {
  const day = weekdayOf(date);
  return slots()
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.days.includes(day))
    .map(({ s, i }) => ({
      id: `habituel-${i}`,
      start: s.start,
      end: s.end,
      title: s.title,
      location: s.location,
      category: s.category,
      status: "assumed" as const,
      description: s.start ? "Horaire habituel, non vérifié pour ce jour." : "Horaires non communiqués pour ce jour.",
    }));
}
