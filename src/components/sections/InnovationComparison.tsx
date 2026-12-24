import Link from "next/link";
import { OctagonAlert } from "lucide-react";
import { Chip, Stat } from "@/components/ui/Card";
import { COST_LABEL, DIFFICULTY_LABEL, HARDWARE_META, MATURITY_LABEL, PRIORITY_META, STATUS_META, type InnovationStats } from "@/lib/innovation-meta";
import type { Innovation } from "@/lib/schema/innovation";

/** Texte sans accents ni majuscules, pour une recherche tolérante. */
export function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Tout ce qui est interrogeable dans une fiche : nom, description, catégorie, usage, étiquettes. */
export function innovationSearchText(item: Innovation): string {
  return normalizeText([item.name, item.description, item.category, item.useCase, ...(item.tags ?? [])].join(" \n "));
}

/** Tous les mots de la requête doivent figurer dans la fiche. */
export function matchesInnovation(haystack: string, query: string): boolean {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  return words.every((w) => haystack.includes(w));
}

const HARDWARE_SHORT: Record<Innovation["hardware"]["compatibility"], string> = { compatible: "Compatible", limited: "Avec des limites", incompatible: "Incompatible", unknown: "Inconnue" };

/**
 * Tableau comparatif défilant. Composant sans état : utilisable côté serveur.
 * Ne montre que ce que contiennent les fiches ; une valeur absente est dite absente.
 */
export function InnovationComparison({ items, caption = "Comparatif des technologies" }: { items: Innovation[]; caption?: string }) {
  if (!items.length) return null;
  const th = "whitespace-nowrap px-3.5 py-2.5 text-left text-[12.5px] font-semibold text-fg3";
  const td = "px-3.5 py-3 align-top text-[13.5px] text-fg2";
  return (
    <div className="scroll-x rounded-[var(--radius-sm)]" role="region" aria-label={caption} tabIndex={0}>
      <table className="w-full min-w-[860px] border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr style={{ boxShadow: "inset 0 -1px 0 var(--line)" }}>
            <th scope="col" className={`${th} sticky left-0 z-[1] bg-[rgb(var(--glass-rgb)/0.92)] backdrop-blur-sm`}>Technologie</th>
            <th scope="col" className={th}>Coût</th>
            <th scope="col" className={th}>Licence</th>
            <th scope="col" className={th}>Matériel</th>
            <th scope="col" className={th}>Difficulté</th>
            <th scope="col" className={th}>Maturité</th>
            <th scope="col" className={th}>Priorité</th>
            <th scope="col" className={th}>État</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} style={{ boxShadow: "inset 0 -1px 0 var(--line)" }}>
              <th scope="row" className="sticky left-0 z-[1] max-w-[220px] bg-[rgb(var(--glass-rgb)/0.92)] px-3.5 py-3 text-left align-top backdrop-blur-sm">
                <span className="block text-[14px] font-semibold leading-snug text-fg">{item.name}</span>
                <span className="block min-w-0 break-words text-[12px] font-normal text-fg3">{item.category}</span>
              </th>
              <td className={td}>
                {COST_LABEL[item.cost.kind]}
                {item.cost.detail ? <span className="block max-w-[200px] text-[12px] text-fg3">{item.cost.detail}</span> : null}
              </td>
              <td className={td}>
                {item.license ?? <span className="text-fg3">Non renseignée</span>}
                {item.openSource === true ? <span className="block text-[12px] text-fg3">Open source</span> : null}
              </td>
              <td className={td}>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title={HARDWARE_META[item.hardware.compatibility].label}>
                  <span className="dot !size-[7px]" style={{ color: HARDWARE_META[item.hardware.compatibility].color }} aria-hidden />
                  {HARDWARE_SHORT[item.hardware.compatibility]}
                </span>
                {item.hardware.detail ? <span className="block max-w-[220px] text-[12px] text-fg3">{item.hardware.detail}</span> : null}
              </td>
              <td className={`${td} whitespace-nowrap`}>{DIFFICULTY_LABEL[item.difficulty]}</td>
              <td className={`${td} whitespace-nowrap`}>{MATURITY_LABEL[item.maturity]}</td>
              <td className={td}>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="dot !size-[7px]" style={{ color: PRIORITY_META[item.priority].color }} aria-hidden />
                  {PRIORITY_META[item.priority].label}
                </span>
              </td>
              <td className={td}><Chip color={STATUS_META[item.status].color}>{STATUS_META[item.status].label}</Chip></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Éléments communs aux pages d'innovations (sans état, utilisables côté serveur) ---------- */

export function InnovationSectionHeading({ id, icon, title, count, children }: { id: string; icon: React.ReactNode; title: string; count?: number; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
      <h2 id={id} className="flex min-w-0 scroll-mt-24 items-center gap-2.5">
        <span className="grid size-8 flex-none place-items-center rounded-[10px]" style={{ background: "color-mix(in srgb, var(--tone) 20%, transparent)", color: "var(--tone)" }} aria-hidden>{icon}</span>
        <span className="title text-[19px]">{title}</span>
        {count !== undefined ? <span className="num rounded-full bg-fill2 px-2 py-0.5 font-mono text-[12px] text-fg3">{count}</span> : null}
      </h2>
      {children}
    </div>
  );
}

/** Les huit indicateurs de synthèse. `hint` ajoute le détail par projet sur le tableau de bord commun. */
export function InnovationStatGrid({ stats, hint }: { stats: InnovationStats; hint?: (key: keyof InnovationStats) => string | undefined }) {
  const tiles: Array<[keyof InnovationStats, string]> = [
    ["total", "Technologies"],
    ["newThisWeek", "Nouvelles cette semaine"],
    ["priority", "Prioritaires"],
    ["free", "Gratuites"],
    ["openSource", "Open source"],
    ["hardwareOk", "Matériel compatible"],
    ["toTest", "En attente de test"],
    ["validated", "Validées"],
  ];
  return (
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      {tiles.map(([key, label]) => <Stat key={key} label={label} value={stats[key]} hint={hint?.(key)} />)}
    </div>
  );
}

/** Base illisible : on le dit, avec le détail et le chemin pour corriger. Jamais de contenu de remplacement. */
export function InnovationErrors({ label, errors }: { label: string; errors: string[] }) {
  if (!errors.length) return null;
  return (
    <div role="alert" className="mb-5 flex gap-3 rounded-[var(--radius-sm)] px-4 py-3.5" style={{ background: "color-mix(in srgb, var(--bad) 14%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--bad) 36%, transparent)" }}>
      <OctagonAlert size={19} className="mt-0.5 flex-none text-bad" aria-hidden />
      <div className="min-w-0">
        <div className="font-semibold">La base « {label} » est invalide et n&apos;est pas affichée</div>
        <ul className="mt-1 space-y-0.5 text-[13.5px] text-fg2">
          {errors.slice(0, 5).map((error, i) => <li key={i} className="[overflow-wrap:anywhere]">{error}</li>)}
        </ul>
        {errors.length > 5 ? <p className="mt-1 text-[13px] text-fg3">Et {errors.length - 5} autres erreurs.</p> : null}
        <Link href="/admin" className="pressable mt-2.5 inline-flex h-9 items-center rounded-full bg-fill2 px-3.5 text-[13.5px] font-semibold">Ouvrir l&apos;administration</Link>
      </div>
    </div>
  );
}

/** Fiches par priorité puis par date de découverte, les fiches écartées en dernier. */
export function sortByPriority<T extends Innovation>(items: T[]): T[] {
  return [...items].sort((a, b) => Number(a.status === "rejected") - Number(b.status === "rejected") || PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank || b.discoveredAt.localeCompare(a.discoveredAt));
}
