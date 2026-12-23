import { z } from "zod";

/** Accueil personnalisable : ordre, taille et visibilité des blocs. Sans réglage, la mise en page d'origine s'applique. */
export const HOME_BLOCKS = {
  planning: { label: "Planning", size: "S" },
  reveil: { label: "Réveil et départ", size: "S" },
  meteo: { label: "Météo et tenue", size: "S" },
  mails: { label: "Mails importants", size: "S" },
  actions: { label: "À faire en priorité", size: "S" },
  transports: { label: "Ligne 8 et trajets", size: "S" },
  resume: { label: "Résumé du briefing", size: "L" },
  une: { label: "À la une", size: "M" },
  psg: { label: "PSG", size: "S" },
  actus: { label: "Actualités", size: "M" },
  tech: { label: "Tech et IA", size: "M" },
  jeux: { label: "Jeux vidéo", size: "M" },
  innovations: { label: "Découvertes pour mes projets", size: "M" },
  chabbat: { label: "Chabbat, le vendredi", size: "L" },
  motivation: { label: "Pour bien démarrer", size: "M" },
  anecdote: { label: "Le saviez-vous", size: "M" },
} as const;
export type HomeBlockId = keyof typeof HOME_BLOCKS;
export const HOME_IDS = Object.keys(HOME_BLOCKS) as HomeBlockId[];
export type HomeSize = "S" | "M" | "L";

const Block = z.object({ id: z.enum(HOME_IDS as [HomeBlockId, ...HomeBlockId[]]), size: z.enum(["S", "M", "L"]), hidden: z.boolean().default(false) });
export const HomeLayoutSchema = z.object({ blocks: z.array(Block).max(40) });
export type HomeLayout = z.infer<typeof HomeLayoutSchema>;

export const DEFAULT_HOME: HomeLayout = { blocks: HOME_IDS.map((id) => ({ id, size: HOME_BLOCKS[id].size, hidden: false })) };

/** Doublons retirés ; un bloc ajouté par une version plus récente apparaît à la fin. */
export function completeLayout(l: HomeLayout): HomeLayout {
  const seen = new Set<HomeBlockId>();
  const kept = l.blocks.filter((b) => !seen.has(b.id) && seen.add(b.id));
  return { blocks: [...kept, ...DEFAULT_HOME.blocks.filter((b) => !seen.has(b.id))] };
}

export const SIZE_CLASS: Record<HomeSize, string> = { S: "xl:col-span-4", M: "xl:col-span-6", L: "md:col-span-2 xl:col-span-12" };
