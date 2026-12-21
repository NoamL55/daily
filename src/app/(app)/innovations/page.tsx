import type { Metadata } from "next";
import Link from "next/link";
import { ChartColumn, ChevronRight, FileQuestion, Flame, Lightbulb, Search, SearchX, Sparkles } from "lucide-react";
import { ChartEngine } from "@/components/charts/ChartEngine";
import { InnovationErrors, InnovationSectionHeading, InnovationStatGrid, innovationSearchText, matchesInnovation, sortByPriority } from "@/components/sections/InnovationComparison";
import { InnovationCard } from "@/components/sections/InnovationLibrary";
import { InnovationTabs } from "@/components/sections/InnovationTabs";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { PROJECT_META, STATUS_META, byCategory, innovationStats, overTime, type InnovationStats } from "@/lib/innovation-meta";
import { loadInnovations } from "@/lib/innovations";
import { withEdition } from "@/lib/nav";
import { pageEdition, type PageSearch } from "@/lib/page";
import type { Chart } from "@/lib/schema/briefing";
import { INNOVATION_PROJECTS, isInnovationProject, type Innovation, type InnovationProject, type InnovationStatus } from "@/lib/schema/innovation";
import { TZ, formatLongDate, todayParis } from "@/lib/time";

export const metadata: Metadata = { title: "Innovations" };

type Entry = { item: Innovation; project: InnovationProject };

const CHART_SOURCE = { name: "Base des innovations DAILY" };

function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-15T12:00:00Z`));
}

export default async function InnovationsPage({ searchParams }: { searchParams: PageSearch }) {
  const [{ briefing, archiveDate, params }, dars, lastSun] = await Promise.all([pageEdition(searchParams), loadInnovations("dars"), loadInnovations("le-dernier-soleil")]);
  const today = todayParis();
  const bases = { dars, "le-dernier-soleil": lastSun };
  const entries: Entry[] = INNOVATION_PROJECTS.flatMap((project) => bases[project].file.items.map((item) => ({ item, project })));
  const items = entries.map((e) => e.item);
  const hasErrors = dars.errors.length + lastSun.errors.length > 0;

  const stats = innovationStats(items, today);
  const perProject = { dars: innovationStats(dars.file.items, today), "le-dernier-soleil": innovationStats(lastSun.file.items, today) };
  const hint = (key: keyof InnovationStats) => `DARS ${perProject.dars[key]} · Dernier Soleil ${perProject["le-dernier-soleil"][key]}`;

  /* Graphiques : calculés sur les fiches réelles, tracés seulement s'il y a de quoi tracer. */
  const updatedAt = INNOVATION_PROJECTS.filter((p) => bases[p].file.items.length).map((p) => bases[p].file.updatedAt).sort().at(-1);
  const asOf = updatedAt ? new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(new Date(updatedAt)) : "";
  const series = [{ key: "value", label: "Fiches" }];
  const categories = byCategory(items);
  const timeline = overTime(items);
  const statuses = (Object.keys(STATUS_META) as InnovationStatus[]).map((status) => ({ label: STATUS_META[status].label, value: items.filter((i) => i.status === status).length })).filter((row) => row.value > 0);
  const charts: Chart[] = items.length
    ? [
        { id: "innovations-categories", type: "horizontal-bar", title: "Répartition par catégorie", description: categories.length > 12 ? "Les douze catégories les plus fournies." : undefined, unit: "fiches", series, data: categories.slice(0, 12), source: CHART_SOURCE, asOf },
        ...(timeline.length >= 2 ? [{ id: "innovations-evolution", type: "line" as const, title: "Évolution dans le temps", description: "Nombre cumulé de fiches, par mois de découverte.", unit: "fiches", series, data: timeline.map((row) => ({ label: monthLabel(row.label), value: row.value })), source: CHART_SOURCE, asOf }] : []),
        { id: "innovations-etats", type: "pie", title: "Répartition par état de validation", unit: "fiches", series, data: statuses, source: CHART_SOURCE, asOf },
      ]
    : [];

  /* Fiches signalées par l'édition consultée : des renvois, jamais des copies. */
  const refs = briefing
    ? [...briefing.darsInnovations.map((ref) => ({ ref, project: "dars" as const })), ...briefing.lastSunInnovations.map((ref) => ({ ref, project: "le-dernier-soleil" as const }))]
    : [];
  const flagged = refs.map(({ ref, project }) => ({ ref, project, item: bases[project].file.items.find((i) => i.id === ref.id) ?? null }));
  const isToday = briefing?.date === today && !archiveDate;

  const priority = sortByPriority(items.filter((i) => (i.priority === "critical" || i.priority === "high") && i.status !== "rejected"));
  const priorityEntries = priority.map((item) => entries.find((e) => e.item === item)).filter((e): e is Entry => Boolean(e));

  /* Recherche commune et filtre par projet, portés par l'URL. */
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const p = isInnovationProject(params.p) ? params.p : null;
  const searching = q.length > 0 || p !== null;
  const found = entries
    .filter((e) => (p ? e.project === p : true) && (q ? matchesInnovation(innovationSearchText(e.item), q) : true))
    .sort((a, b) => b.item.discoveredAt.localeCompare(a.item.discoveredAt) || a.item.name.localeCompare(b.item.name, "fr"));
  const shown = found.slice(0, searching ? 30 : 6);
  const searchHref = (project: InnovationProject | null) => {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    if (project) query.set("p", project);
    const qs = query.toString();
    return `${withEdition(qs ? `/innovations?${qs}` : "/innovations", archiveDate)}#recherche`;
  };

  const pill = "glass-clear pressable inline-flex h-10 flex-none items-center gap-2 !rounded-full px-4 text-[14px] font-semibold";
  const pillStyle = (active: boolean): React.CSSProperties => (active ? { background: "color-mix(in srgb, var(--tone) 34%, transparent)", color: "var(--fg)" } : { color: "var(--fg-2)" });
  const more = "pressable hover-fill inline-flex h-9 items-center gap-1 rounded-full bg-fill px-3.5 text-[13px] font-medium text-fg2";

  return (
    <div data-tone="innovation">
      <PageTitle title="Innovations" subtitle="Les découvertes utiles à DARS et au Dernier Soleil, conservées au fil de la veille." tone="innovation" />
      <InnovationTabs />

      <InnovationErrors label={PROJECT_META.dars.short} errors={dars.errors} />
      <InnovationErrors label={PROJECT_META["le-dernier-soleil"].short} errors={lastSun.errors} />

      <div className="space-y-8 md:space-y-10">
        {flagged.length ? (
          <section aria-labelledby="innovations-signalees">
            <InnovationSectionHeading id="innovations-signalees" icon={<Sparkles size={17} />} title={isToday ? "Signalées aujourd'hui" : `Signalées dans l'édition du ${formatLongDate(briefing?.date ?? today)}`} count={flagged.length} />
            <div className="grid gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
              {flagged.map(({ ref, project, item }, i) =>
                item ? (
                  <InnovationCard key={`${project}-${ref.id}`} item={item} project={project} showProject highlighted={isToday} note={ref.note} index={i} />
                ) : (
                  <div key={`${project}-${ref.id}`} data-tone={PROJECT_META[project].tone} className="glass flex flex-col gap-2 p-4 md:p-5">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-fg2"><FileQuestion size={16} className="text-warn" aria-hidden />{PROJECT_META[project].short}</div>
                    <div className="title text-[16px]">Fiche introuvable dans la base</div>
                    <p className="text-[13.5px] text-fg2">L&apos;édition renvoie vers l&apos;identifiant <code className="rounded bg-fill2 px-1.5 py-0.5 font-mono text-[12.5px] [overflow-wrap:anywhere]">{ref.id}</code>, qui ne correspond à aucune fiche enregistrée.</p>
                    {ref.note ? <p className="text-[13.5px] text-fg3 [overflow-wrap:anywhere]">Note de l&apos;édition : {ref.note}</p> : null}
                  </div>
                ),
              )}
            </div>
          </section>
        ) : null}

        {!items.length ? (
          hasErrors ? null : (
            <Card tone="innovation">
              <Empty icon={<Lightbulb size={28} />} title="Aucune innovation enregistrée." className="py-12">
                Elles sont ajoutées au fil de la veille. Une journée sans découverte pertinente n&apos;ajoute rien : les deux bases ne contiennent que des technologies réellement repérées.
                <span className="mt-4 flex flex-wrap justify-center gap-2">
                  {INNOVATION_PROJECTS.map((project) => (
                    <Link key={project} href={withEdition(PROJECT_META[project].href, archiveDate)} data-tone={PROJECT_META[project].tone} className="pressable inline-flex h-10 items-center gap-1 rounded-full bg-fill2 px-4 text-[13.5px] font-semibold text-fg">{PROJECT_META[project].short}<ChevronRight size={14} className="text-fg3" aria-hidden /></Link>
                  ))}
                </span>
              </Empty>
            </Card>
          )
        ) : (
          <>
            <section aria-label="Synthèse">
              <Card tone="innovation" className="p-3 md:p-4">
                <InnovationStatGrid stats={stats} hint={hint} />
              </Card>
            </section>

            {priorityEntries.length ? (
              <section aria-labelledby="innovations-prioritaires">
                <InnovationSectionHeading id="innovations-prioritaires" icon={<Flame size={17} />} title="Prioritaires" count={priorityEntries.length}>
                  <div className="flex flex-wrap gap-2">
                    {INNOVATION_PROJECTS.filter((project) => priorityEntries.some((e) => e.project === project)).map((project) => (
                      <Link key={project} href={withEdition(`${PROJECT_META[project].href}?prio=critical&prio=high`, archiveDate)} className={more}>{PROJECT_META[project].short}<ChevronRight size={14} aria-hidden /></Link>
                    ))}
                  </div>
                </InnovationSectionHeading>
                <div className="grid grid-flow-row-dense gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
                  {priorityEntries.slice(0, 6).map(({ item, project }, i) => {
                    const featured = i === 0 && Boolean(item.images?.length);
                    return <InnovationCard key={`${project}-${item.id}`} item={item} project={project} showProject featured={featured} index={i} className={featured ? "sm:col-span-2" : ""} />;
                  })}
                </div>
                {priorityEntries.length > 6 ? <p className="mt-3 px-1 text-[13px] text-fg3">Les six premières sur {priorityEntries.length}. La liste complète se trouve dans chaque bibliothèque.</p> : null}
              </section>
            ) : null}

            <section aria-labelledby="innovations-graphiques">
              <InnovationSectionHeading id="innovations-graphiques" icon={<ChartColumn size={17} />} title="Répartition et évolution" />
              <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
                {charts.map((chart, i) => (
                  <Card key={chart.id} as="div" tone="innovation" index={i} className={`min-w-0 p-4 md:p-5 ${chart.id === "innovations-categories" ? "lg:col-span-2" : ""}`}>
                    <ChartEngine chart={chart} bare />
                  </Card>
                ))}
                {timeline.length < 2 ? (
                  <Card as="div" tone="innovation" className="grid min-w-0 place-items-center p-5">
                    <p className="max-w-xs text-center text-[13.5px] text-fg3">La courbe d&apos;évolution sera tracée dès que les découvertes s&apos;étaleront sur au moins deux mois.</p>
                  </Card>
                ) : null}
              </div>
            </section>

            <section aria-labelledby="recherche">
              <InnovationSectionHeading id="recherche" icon={<Search size={17} />} title={searching ? "Résultats" : "Dernières découvertes"} count={searching ? found.length : undefined} />
              <Card tone="innovation" className="mb-4 p-3 md:mb-5 md:p-4">
                <form action="/innovations#recherche" method="get" role="search" className="flex flex-wrap items-center gap-2">
                  {archiveDate ? <input type="hidden" name="d" value={archiveDate} /> : null}
                  {p ? <input type="hidden" name="p" value={p} /> : null}
                  <label className="relative min-w-0 flex-1 basis-[220px]">
                    <span className="sr-only">Rechercher dans les deux bases</span>
                    <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg3" aria-hidden />
                    <input type="search" name="q" defaultValue={q} maxLength={120} placeholder="Rechercher dans les deux bases" autoComplete="off" enterKeyHint="search" className="h-11 w-full rounded-full bg-fill pl-10 pr-4 text-[16px] text-fg shadow-[inset_0_0_0_1px_var(--line)] outline-none placeholder:text-fg3 focus-visible:shadow-[inset_0_0_0_2px_var(--tone)] md:text-[14.5px]" />
                  </label>
                  <button type="submit" className="pressable h-11 flex-none rounded-full bg-fill2 px-5 text-[14px] font-semibold">Rechercher</button>
                </form>
                <nav aria-label="Filtrer par projet" className="scroll-x no-scrollbar -mx-1 mt-2.5 flex gap-2 px-1 py-1">
                  <Link href={searchHref(null)} aria-current={p === null ? "true" : undefined} className={pill} style={pillStyle(p === null)}>Tous les projets<span className="num font-mono text-[12px] font-medium text-fg3">{items.length}</span></Link>
                  {INNOVATION_PROJECTS.map((project) => (
                    <Link key={project} href={searchHref(project)} aria-current={p === project ? "true" : undefined} data-tone={PROJECT_META[project].tone} className={pill} style={pillStyle(p === project)}>
                      {PROJECT_META[project].short}<span className="num font-mono text-[12px] font-medium text-fg3">{bases[project].file.items.length}</span>
                    </Link>
                  ))}
                  {searching ? <Link href={`${withEdition("/innovations", archiveDate)}#recherche`} className={pill} style={pillStyle(false)}>Réinitialiser</Link> : null}
                </nav>
              </Card>

              {shown.length ? (
                <div className="grid gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
                  {shown.map(({ item, project }, i) => <InnovationCard key={`${project}-${item.id}`} item={item} project={project} showProject index={i} />)}
                </div>
              ) : (
                <Card tone="innovation">
                  <Empty icon={<SearchX size={26} />} title="Aucune fiche ne correspond">Aucune technologie enregistrée ne répond à cette recherche.</Empty>
                </Card>
              )}
              {found.length > shown.length ? (
                <p className="mt-3 px-1 text-[13px] text-fg3">
                  {shown.length} fiches affichées sur {found.length}. {searching ? "Précisez la recherche ou ouvrez" : "Ouvrez"} une bibliothèque pour tout parcourir et filtrer.
                </p>
              ) : null}
            </section>
          </>
        )}

        <p className="px-1 text-[12.5px] text-fg3">DAILY consigne ces découvertes sans jamais modifier DARS ni Le Dernier Soleil : toute intégration relève d&apos;une décision distincte.</p>
      </div>
    </div>
  );
}
