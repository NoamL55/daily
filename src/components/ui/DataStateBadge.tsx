import { DATA_STATE, describeState, type DataState } from "@/lib/data-state";
import type { Source } from "@/lib/schema/briefing";
import { formatDateTime } from "@/lib/time";

/**
 * Pastille compacte d'état des données (Vérifié, Non vérifié, Données anciennes…).
 * L'heure de vérification et la source sont lisibles en infobulle et par les lecteurs d'écran.
 * Complète FreshnessChip et SourceList (Meta.tsx) : même pastille ronde, même typographie.
 */
export function DataStateBadge({
  state,
  checkedAt,
  sources,
  source,
  showTime = true,
  className = "",
}: {
  state: DataState;
  checkedAt?: string | null;
  /** Sources du briefing ; seul le nom est repris dans l'infobulle. */
  sources?: readonly Source[];
  /** Nom de source libre (service externe). */
  source?: string;
  /** Affiche l'heure de vérification à côté du libellé. */
  showTime?: boolean;
  className?: string;
}) {
  const meta = DATA_STATE[state];
  const formatted = checkedAt ? formatDateTime(checkedAt) : "";
  const sourceText = source ?? (sources?.length ? sources.map((s) => s.name).join(", ") : null);
  const description = describeState(state, { checkedAt, source: sourceText, formatted: formatted || undefined });
  return (
    <span
      className={`inline-flex min-w-0 max-w-full items-center gap-1.5 overflow-hidden whitespace-nowrap text-[12.5px] text-fg3 ${className}`}
      title={`${description}. ${meta.description}`}
      data-state={state}
    >
      <span className="dot !size-[7px] flex-none" style={{ color: meta.color }} aria-hidden />
      <span className="min-w-0 break-words font-medium" style={{ color: `color-mix(in srgb, ${meta.color} 70%, var(--fg-2))` }} aria-hidden>{meta.label}</span>
      {showTime && formatted ? <span className="num min-w-0 break-words" aria-hidden>· {formatted}</span> : null}
      <span className="sr-only">{description}</span>
    </span>
  );
}
