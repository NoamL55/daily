import { Boxes, ExternalLink, Lightbulb, ShieldAlert, Star, Wrench } from "lucide-react";
import { Chip } from "@/components/ui/Card";
import { SourceLink } from "@/components/ui/Meta";
import { anchorId } from "@/lib/links";
import type { Briefing } from "@/lib/schema/briefing";

type Technology = Briefing["technology"];
export type SecurityAlert = Technology["securityAlerts"][number];
export type ModelTable = Technology["modelComparisons"][number];
export type TechRepo = Technology["repositories"][number];

const SEVERITY: Record<SecurityAlert["severity"], { label: string; color: string; rank: number }> = {
  critical: { label: "Critique", color: "var(--bad)", rank: 0 },
  high: { label: "Élevée", color: "#ff7a3d", rank: 1 },
  medium: { label: "Moyenne", color: "var(--warn)", rank: 2 },
  low: { label: "Faible", color: "var(--info)", rank: 3 },
};

/** Ordre d'affichage : les alertes les plus graves d'abord, puis par score CVSS décroissant. */
export function sortAlerts(alerts: SecurityAlert[]): SecurityAlert[] {
  return [...alerts].sort((a, b) => SEVERITY[a.severity].rank - SEVERITY[b.severity].rank || (b.cvss ?? -1) - (a.cvss ?? -1));
}

const scoreFmt = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const numberFmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const compactFmt = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });

/** Alerte de sécurité : identifiant CVE, jauge de criticité, produits touchés et correctif. */
export function SecurityAlertCard({ alert, className = "" }: { alert: SecurityAlert; className?: string }) {
  const sev = SEVERITY[alert.severity];
  return (
    <article id={anchorId.alert(alert.id)} data-tone="security" className={`glass materialize flex scroll-mt-28 flex-col gap-4 p-5 ${className}`}>
      <header className="flex items-start gap-3">
        <span className="grid size-10 flex-none place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${sev.color} 18%, transparent)`, color: sev.color }} aria-hidden>
          <ShieldAlert size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip color={sev.color} solid={alert.severity === "critical"}>Gravité {sev.label.toLowerCase()}</Chip>
            {alert.cve ? <span className="num rounded-full bg-fill2 px-2.5 py-[3px] font-mono text-[12px] text-fg2">{alert.cve}</span> : null}
          </div>
          <h3 className="title mt-2 text-[17px]">{alert.title}</h3>
        </div>
      </header>

      <div className="well px-4 py-3">
        {alert.cvss !== undefined ? (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[12.5px] text-fg3">Score CVSS</span>
              <span className="num text-[22px] font-semibold tracking-tight" style={{ color: sev.color }}>
                {scoreFmt.format(alert.cvss)}
                <span className="ml-1 text-[13px] font-medium text-fg3">/ 10</span>
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-fill2" role="meter" aria-valuemin={0} aria-valuemax={10} aria-valuenow={alert.cvss} aria-label={`Score CVSS ${scoreFmt.format(alert.cvss)} sur 10, gravité ${sev.label.toLowerCase()}`}>
              <div className="h-full rounded-full" style={{ width: `${Math.max(2, Math.min(100, alert.cvss * 10))}%`, background: `linear-gradient(90deg, color-mix(in srgb, ${sev.color} 55%, transparent), ${sev.color})` }} />
            </div>
          </>
        ) : (
          <p className="text-[13px] text-fg3">Score CVSS non communiqué.</p>
        )}
      </div>

      <p className="text-[14.5px] text-fg2">{alert.summary}</p>

      {alert.affected || alert.fix ? (
        <dl className="grid gap-2.5 sm:grid-cols-2">
          {alert.affected ? (
            <div className="well px-3.5 py-3">
              <dt className="flex items-center gap-1.5 text-[12.5px] text-fg3"><Boxes size={13} aria-hidden />Produits touchés</dt>
              <dd className="mt-1 text-[14px]">{alert.affected}</dd>
            </div>
          ) : null}
          {alert.fix ? (
            <div className="well px-3.5 py-3">
              <dt className="flex items-center gap-1.5 text-[12.5px] text-fg3"><Wrench size={13} aria-hidden />Correctif</dt>
              <dd className="mt-1 text-[14px]">{alert.fix}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      <footer className="mt-auto flex flex-wrap items-center gap-1.5">
        <span className="text-[12.5px] text-fg3">Source</span>
        <SourceLink source={alert.source} />
      </footer>
    </article>
  );
}

function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "–";
  return typeof value === "number" ? numberFmt.format(value) : value;
}

/** Tableau comparatif de modèles : défilement horizontal, première colonne toujours visible. */
export function ModelComparison({ table, className = "" }: { table: ModelTable; className?: string }) {
  const sticky = "sticky left-0 z-[1] bg-[rgb(var(--glass-rgb)/0.94)]";
  return (
    <section data-tone="tech" aria-label={table.title} className={`glass materialize overflow-hidden ${className}`}>
      <header className="px-5 pt-4">
        <h3 className="title text-[17px]">{table.title}</h3>
        {table.description ? <p className="mt-1 max-w-3xl text-[13.5px] text-fg2">{table.description}</p> : null}
      </header>
      {table.rows.length ? (
        <div className="mt-3 overflow-x-auto overscroll-x-contain" tabIndex={0} role="region" aria-label={`${table.title} : tableau défilant`}>
          <table className="w-full min-w-max border-separate border-spacing-0 text-left text-[14px]">
            <thead>
              <tr>
                {table.columns.map((column, i) => (
                  <th key={i} scope="col" className={`whitespace-nowrap border-b border-line px-4 py-2.5 text-[12.5px] font-medium text-fg3 ${i === 0 ? `${sticky} pl-5` : ""}`}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r}>
                  {table.columns.map((_, c) =>
                    c === 0 ? (
                      <th key={c} scope="row" className={`${sticky} max-w-[46vw] border-b border-line py-3 pl-5 pr-4 text-left font-semibold sm:max-w-none sm:whitespace-nowrap`}>{cell(row[c])}</th>
                    ) : (
                      <td key={c} className="num whitespace-nowrap border-b border-line px-4 py-3 text-fg2">{cell(row[c])}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 pt-3 text-[13.5px] text-fg3">Aucune ligne fournie pour ce comparatif.</p>
      )}
      <footer className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-3.5">
        <span className="flex flex-wrap items-center gap-1.5"><span className="text-[12.5px] text-fg3">Source</span><SourceLink source={table.source} /></span>
        <span className="num text-[12.5px] text-fg3">Données au {table.asOf}</span>
      </footer>
    </section>
  );
}

/** Dépôt à suivre : ce que c'est, et surtout pourquoi il mérite l'attention. */
export function RepoCard({ repo, className = "" }: { repo: TechRepo; className?: string }) {
  return (
    <article id={anchorId.repo(repo.id)} data-tone="tech" className={`glass lift materialize group relative flex scroll-mt-28 flex-col gap-3 p-5 ${className}`}>
      <header className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 break-words font-mono text-[15px] font-semibold leading-snug">
          <a href={repo.url} target="_blank" rel="noopener noreferrer" className="after:absolute after:inset-0">{repo.name}</a>
        </h3>
        <ExternalLink size={15} className="mt-0.5 flex-none text-fg3" aria-hidden />
      </header>
      <p className="text-[14px] text-fg2">{repo.description}</p>
      {repo.why ? (
        <div className="well flex gap-2.5 px-3.5 py-3">
          <Lightbulb size={16} className="mt-0.5 flex-none" style={{ color: "var(--tone)" }} aria-hidden />
          <div className="min-w-0">
            <div className="text-[12.5px] text-fg3">Pourquoi c&apos;est intéressant</div>
            <p className="mt-0.5 text-[13.5px]">{repo.why}</p>
          </div>
        </div>
      ) : null}
      <footer className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-[12.5px] text-fg3">
        {repo.language ? <span className="inline-flex items-center gap-1.5"><span className="dot !size-[7px]" style={{ color: "var(--tone)" }} />{repo.language}</span> : null}
        {repo.stars !== undefined ? (
          <span className="num inline-flex items-center gap-1" title={`${numberFmt.format(repo.stars)} étoiles`}>
            <Star size={13} aria-hidden />{compactFmt.format(repo.stars)}<span className="sr-only"> étoiles</span>
          </span>
        ) : null}
        {repo.source ? <span className="relative z-[1] ml-auto max-w-full"><SourceLink source={repo.source} /></span> : null}
      </footer>
    </article>
  );
}
