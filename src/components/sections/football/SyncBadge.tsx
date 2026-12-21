import { CloudOff, Database, Info } from "lucide-react";
import { parisDate, parisTime } from "./format";

type Props = {
  source: { name: string; url?: string };
  fetchedAt: string;
  stale?: boolean;
  error?: string;
  partial?: boolean;
  className?: string;
};

/**
 * Provenance et fraîcheur d'une donnée football : source, heure du dernier relevé
 * (périodique, avec retard), et avertissements si la donnée est en cache ou partielle.
 */
export function SyncBadge({ source, fetchedAt, stale, error, partial, className = "" }: Props) {
  const today = parisDate(new Date().toISOString()) === parisDate(fetchedAt);
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-fg3 ${className}`}>
      <span className="inline-flex items-center gap-1.5">
        <Database size={13} aria-hidden />
        Source :{" "}
        {source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-fg2">{source.name}</a> : source.name}
      </span>
      <span className="inline-flex items-center gap-1.5" title="Relevé périodique du fournisseur, avec un léger retard">
        <span className="dot !size-[7px]" style={{ color: stale ? "var(--warn)" : "var(--ok)" }} aria-hidden />
        <span suppressHydrationWarning>Synchronisé à <span className="num">{parisTime(fetchedAt)}</span>{today ? "" : ` le ${parisDate(fetchedAt)}`}</span>
      </span>
      {stale ? (
        <span className="inline-flex items-center gap-1.5" style={{ color: "color-mix(in srgb, var(--warn) 80%, var(--fg))" }} title={error}>
          <CloudOff size={13} aria-hidden />Données en cache, fournisseur indisponible
        </span>
      ) : null}
      {partial ? (
        <span className="inline-flex items-center gap-1.5"><Info size={13} aria-hidden />Données partielles : offre gratuite du fournisseur</span>
      ) : null}
    </div>
  );
}
