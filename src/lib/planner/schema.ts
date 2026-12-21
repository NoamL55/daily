import { z } from "zod";

export const PLANNER_KINDS = ["homework", "appointment", "work-task", "personal-project", "study-session", "event", "holiday", "leave", "school-period", "work-period", "vacation", "course-note"] as const;
export const PLANNER_CATEGORIES = ["school", "work", "appointment", "task", "leisure", "holiday", "personal"] as const;

const iso = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Date ISO attendue");

export const PlannerInputSchema = z
  .object({
    kind: z.enum(PLANNER_KINDS),
    title: z.string().trim().min(1, "Titre obligatoire").max(200),
    description: z.string().max(5000).optional().nullable(),
    category: z.enum(PLANNER_CATEGORIES).default("personal"),
    subject: z.string().max(120).optional().nullable(),
    startAt: iso.optional().nullable(),
    endAt: iso.optional().nullable(),
    allDay: z.boolean().default(false),
    dueAt: iso.optional().nullable(),
    priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
    status: z.enum(["todo", "doing", "done", "cancelled"]).default("todo"),
    estimateMinutes: z.number().int().min(0).max(100000).optional().nullable(),
    location: z.string().max(300).optional().nullable(),
    recurrence: z
      .object({ freq: z.enum(["daily", "weekly", "monthly"]), interval: z.number().int().min(1).max(52).default(1), until: iso.optional().nullable(), byWeekday: z.array(z.number().int().min(0).max(6)).max(7).optional() })
      .optional()
      .nullable(),
    subtasks: z.array(z.object({ id: z.string().max(40), title: z.string().min(1).max(200), done: z.boolean() })).max(100).default([]),
    links: z.array(z.object({ label: z.string().max(120), url: z.string().url().refine((u) => /^https:\/\//.test(u), "Lien https attendu") })).max(30).default([]),
    reminders: z.array(z.object({ minutesBefore: z.number().int().min(0).max(43200) })).max(10).default([]),
    position: z.number().default(0),
    /** Pour une note ou une modification sur un cours MyGES : identifiant de réservation concerné. */
    externalId: z.string().max(80).optional().nullable(),
  })
  .refine((v) => !v.startAt || !v.endAt || Date.parse(v.endAt) >= Date.parse(v.startAt), { message: "La fin doit suivre le début", path: ["endAt"] });

export type PlannerInput = z.infer<typeof PlannerInputSchema>;
export type PlannerItem = PlannerInput & { id: string; source: "manual" | "override"; createdAt: string; updatedAt: string };

export const PlannerPatchSchema = z.object({}).passthrough();
