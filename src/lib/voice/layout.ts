export type Mark = { start: number; end: number };
/** À changer si la voix, le débit ou le découpage change : les anciens enregistrements ne sont plus réutilisés. */
export const VOICE_VERSION = "siwis-1";
/** Silence entre deux phrases, en secondes. */
const GAP = 0.32;

/** Repères de chaque phrase dans la piste, d'après la durée réelle du son. */
export function layout(lengths: number[], rate: number): { marks: Mark[]; total: number } {
  const gap = Math.round(GAP * rate);
  let at = 0;
  const marks = lengths.map((n) => {
    const m = { start: at / rate, end: (at + n) / rate };
    at += n + gap;
    return m;
  });
  return { marks, total: at };
}
