import "server-only";
import { z } from "zod";
import type { DayType } from "./planner/daytype";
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

/**
 * Journée par défaut selon son type (règle du planning, voir planner/daytype.ts) :
 * férié ou congé → bandeau de journée libre ; école sans cours MyGES publiés → « École (horaires non publiés par MyGES) »
 * sans horaire inventé ; vacances scolaires → bandeau « Vacances scolaires » ;
 * travail → créneaux « work » de DAILY_HABITUAL_SCHEDULE (sinon « Travail » sans horaire) ; repos → rien.
 * `hasCourses` : la journée a déjà des cours MyGES affichés, inutile d'ajouter un bloc « École ».
 */
export function defaultDaySchedule(day: DayType, hasCourses = false): ScheduleEvent[] {
  const base = { location: undefined, priority: undefined } as const;
  switch (day.kind) {
    case "holiday":
      return [{ ...base, id: `jour-${day.date}`, title: day.label, category: "rest", status: "confirmed", description: "Jour férié : ni travail ni école." }];
    case "leave":
      return [{ ...base, id: `jour-${day.date}`, title: day.label, category: "rest", status: "confirmed", description: day.conflict ?? "Congé posé : il passe avant le travail." }];
    case "school":
      return hasCourses
        ? []
        : [{ ...base, id: `jour-${day.date}`, title: "École (horaires non publiés par MyGES)", category: "school", status: "assumed", description: [day.reasons.filter((r) => !/horaires non publi/.test(r)).join(", "), day.conflict].filter(Boolean).join(" · ") || undefined }];
    case "vacation":
      return [{ ...base, id: `jour-${day.date}`, title: day.label, category: "rest", status: "assumed", description: "Vacances scolaires : pas d'école ce jour." }];
    case "work": {
      const work = habitualSchedule(day.date).filter((e) => e.category === "work");
      if (work.length) return work;
      const configured = slots().find((s) => s.category === "work");
      return [{ ...base, id: `jour-${day.date}`, title: configured?.title ?? "Travail", start: configured?.start, end: configured?.end, category: "work", status: "assumed", description: `${day.reasons.join(", ")} ; non vérifié.` }];
    }
    default:
      return [];
  }
}

/** Ajoute la journée par défaut sans doublon : rien si un créneau du même type (ou du même titre) existe déjà. */
export function mergeDayDefaults(events: ScheduleEvent[], defaults: ScheduleEvent[]): ScheduleEvent[] {
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const extra = defaults.filter((d) => !events.some((e) => e.status !== "cancelled" && (norm(e.title) === norm(d.title) || ((d.category === "work" || d.category === "school") && e.category === d.category))));
  return [...events, ...extra];
}
