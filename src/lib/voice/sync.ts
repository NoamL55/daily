import type { Mark } from "./layout";
import type { VoiceCue } from "./script";

/** Phrase dite à cet instant (-1 avant la première). Marge d'un vingtième de seconde pour les sauts arrondis. */
export const sentenceAt = (marks: Mark[] | undefined, at: number): number => (marks ?? []).findLastIndex((m) => at >= m.start - 0.05);

/** Visuel de cette phrase : le dernier repère passé. Sans repère (ancien format), null : le titre du chapitre suffit. */
export const cueAt = (cues: VoiceCue[] | undefined, sentence: number): VoiceCue | null => cues?.findLast((c) => c.at <= sentence) ?? null;
