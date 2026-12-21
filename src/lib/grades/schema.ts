import { z } from "zod";
import { ENTRY_KINDS } from "./compute";

const percent = z.number().min(0, "pourcentage entre 0 et 100").max(100, "pourcentage entre 0 et 100");

export const WeightingSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("cc-exam"), ccPercent: percent }).strict(),
  z.object({ mode: z.literal("equal") }).strict(),
  z
    .object({ mode: z.literal("custom"), percents: z.partialRecord(z.enum(ENTRY_KINDS), percent) })
    .strict()
    .refine((w) => Math.abs(Object.values(w.percents).reduce((s: number, v) => s + (v ?? 0), 0) - 100) < 0.01, { message: "la somme des pourcentages par type doit faire 100 %", path: ["percents"] }),
]);

const trimester = z.number().int().min(1, "trimestre 1, 2 ou 3").max(3, "trimestre 1, 2 ou 3").nullable();
const name = z.string().trim().min(1, "nom obligatoire").max(160, "160 caractères au plus");

export const BlockInputSchema = z
  .object({
    name,
    trimester: trimester.default(null),
    position: z.number().finite().default(0),
    ectsTarget: z.number().min(0).max(120).nullable().default(null),
  })
  .strict();
export const BlockPatchSchema = z.object({ name, trimester, position: z.number().finite(), ectsTarget: z.number().min(0).max(120).nullable() }).partial().strict();

export const SubjectInputSchema = z
  .object({
    name,
    blockId: z.string().min(1).max(64).nullable().default(null),
    trimester: trimester.default(null),
    coef: z.number().min(0).max(100).nullable().default(null),
    ects: z.number().min(0).max(120).nullable().default(null),
    weighting: WeightingSchema.nullable().default(null),
    hidden: z.boolean().default(false),
    position: z.number().finite().default(0),
  })
  .strict();
export const SubjectPatchSchema = z
  .object({
    name,
    blockId: z.string().min(1).max(64).nullable(),
    trimester,
    coef: z.number().min(0).max(100).nullable(),
    ects: z.number().min(0).max(120).nullable(),
    weighting: WeightingSchema.nullable(),
    hidden: z.boolean(),
    position: z.number().finite(),
  })
  .partial()
  .strict();

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const date = z.string().regex(DATE, "date au format AAAA-MM-JJ").nullable();

const entryFields = {
  subjectId: z.string().min(1).max(64),
  label: z.string().trim().min(1, "intitulé obligatoire").max(120),
  kind: z.enum(ENTRY_KINDS),
  value: z.number().min(0, "note positive"),
  outOf: z.number().positive("barème positif").max(1000),
  weight: z.number().positive("poids positif").max(100).nullable(),
  date,
};

export const EntryInputSchema = z
  .object({ ...entryFields, outOf: entryFields.outOf.default(20), weight: entryFields.weight.default(null), date: date.default(null) })
  .strict()
  .refine((e) => e.value <= e.outOf, { message: "la note dépasse le barème", path: ["value"] });
export const EntryPatchSchema = z.object(entryFields).omit({ subjectId: true }).partial().strict();

export const SettingsSchema = z.object({ weighting: WeightingSchema }).strict();

export function issues(error: z.ZodError): string[] {
  return error.issues.map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`);
}
