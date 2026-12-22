import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RepoPanel } from "@/components/sections/github/RepoPanel";
import { loadProjectRepos } from "@/lib/github";
import { ChartColumn, Layers, Library, Newspaper, Table2 } from "lucide-react";
import { ChartEngine } from "@/components/charts/ChartEngine";
import { ArticleCard, ArticleRow } from "@/components/sections/Articles";
import { InnovationComparison, InnovationErrors, InnovationSectionHeading, InnovationStatGrid, sortByPriority } from "@/components/sections/InnovationComparison";
import { InnovationLibrary } from "@/components/sections/InnovationLibrary";
import { InnovationProposalsSection } from "@/components/sections/InnovationProposalsSection";
import { InnovationTabs } from "@/components/sections/InnovationTabs";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { FreshnessChip } from "@/components/ui/Meta";
import { PROJECT_META, byCategory, innovationStats } from "@/lib/innovation-meta";
import { loadInnovations } from "@/lib/innovations";
import { withEdition } from "@/lib/nav";
import { pageEdition, type PageSearch } from "@/lib/page";
import { formatLongDate, todayParis } from "@/lib/time";

export const metadata: Metadata = { title: "Le Dernier Soleil — Laboratoire de développement" };

const COMPARED = 12;
const LEAD = 3;

async function ProjectRepo() {
  return <RepoPanel repo={(await loadProjectRepos())["le-dernier-soleil"]} tone="lastsun" project="le-dernier-soleil" />;
}

export default async function LastSunPage({ searchParams }: { searchParams: PageSearch }) {
  const [{ briefing, archiveDate, params }, base] = await Promise.all([pageEdition(searchParams), loadInnovations("le-dernier-soleil")]);
  const today = todayParis();
  const items = base.file.items;
  const stats = innovationStats(items, today);
  const highlightIds = briefing && briefing.date === today && !archiveDate ? briefing.lastSunInnovations.map((ref) => ref.id) : [];
  const compared = sortByPriority(items).slice(0, COMPARED);
  const families = byCategory(items);

  const articles = (briefing?.gameDevelopment.articles ?? []).filter((a) => a.title.trim().length > 0 && a.summary.trim().length > 0);
  const charts = briefing?.gameDevelopment.charts ?? [];
  const lead = articles.slice(0, LEAD);
  const rest = articles.slice(LEAD);

  return (
    <div data-tone="lastsun">
      <PageTitle title="Le Dernier Soleil" subtitle="Laboratoire de développement" tone="lastsun">
        {briefing ? <FreshnessChip checkedAt={briefing.freshness.gameDevelopment} /> : null}
      </PageTitle>
      <InnovationTabs />
      <InnovationErrors label={PROJECT_META["le-dernier-soleil"].short} errors={base.errors} />

      <div className="space-y-8 md:space-y-10">
        <InnovationProposalsSection project="le-dernier-soleil" items={items} view={params.vue} />

        <Suspense fallback={<Card tone="lastsun" className="skeleton min-h-[320px]"><span className="sr-only">Lecture de GitHub</span></Card>}>
          <ProjectRepo />
        </Suspense>

        <section aria-labelledby="veille">
          <InnovationSectionHeading id="veille" icon={<Newspaper size={17} />} title={briefing ? `Veille du ${formatLongDate(briefing.date)}` : "Veille du jour"} count={articles.length || undefined} />
          {articles.length ? (
            <div className="space-y-4 md:space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
                {lead.map((article, i) => (
                  <ArticleCard key={article.id} article={article} section="gamedev" date={briefing?.date ?? today} className={lead.length === 1 ? "sm:col-span-2 xl:col-span-3" : lead.length === 2 && i === 0 ? "xl:col-span-2" : lead.length === 3 && i === 0 ? "sm:col-span-2 xl:col-span-1" : ""} />
                ))}
              </div>
              {rest.length ? (
                <Card tone="lastsun" as="div" className="grid gap-1 p-2 lg:grid-cols-2">
                  {rest.map((article) => <ArticleRow key={article.id} article={article} section="gamedev" date={briefing?.date ?? today} />)}
                </Card>
              ) : null}
            </div>
          ) : (
            <Card tone="lastsun" as="div">
              <Empty icon={<Newspaper size={24} />} title={briefing ? "Aucune actualité de développement de jeu dans cette édition" : "Aucune édition disponible"}>
                {briefing ? "Rien de pertinent n'a été relevé ce jour-là. Rien n'est affiché plutôt que d'inventer." : "La veille apparaîtra ici dès la prochaine publication."}
              </Empty>
            </Card>
          )}
        </section>

        {charts.length ? (
          <section aria-labelledby="veille-graphiques">
            <InnovationSectionHeading id="veille-graphiques" icon={<ChartColumn size={17} />} title="Graphiques de la veille" count={charts.length} />
            <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
              {charts.map((chart, i) => (
                <Card key={chart.id} as="div" tone="lastsun" index={i} className={`min-w-0 p-4 md:p-5 ${charts.length % 2 === 1 && i === charts.length - 1 ? "lg:col-span-2" : ""}`}>
                  <ChartEngine chart={chart} bare />
                </Card>
              ))}
            </div>
          </section>
        ) : null}

        {items.length ? (
          <section aria-label="Synthèse de la bibliothèque">
            <Card tone="lastsun" className="p-3 md:p-4">
              <InnovationStatGrid stats={stats} />
            </Card>
          </section>
        ) : null}

        {families.length >= 2 ? (
          <nav aria-labelledby="familles">
            <InnovationSectionHeading id="familles" icon={<Layers size={17} />} title="Grandes familles" count={families.length} />
            <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
              {families.map((family) => (
                <li key={family.label} className="min-w-0">
                  <Link href={`${withEdition(`/innovations/dernier-soleil?cat=${encodeURIComponent(family.label)}`, archiveDate)}#bibliotheque`} className="glass pressable lift flex h-full items-center justify-between gap-3 !rounded-[var(--radius-sm)] px-4 py-3.5">
                    <span className="min-w-0 text-[14.5px] font-semibold leading-snug [overflow-wrap:anywhere]">{family.label}</span>
                    <span className="num flex-none rounded-full px-2 py-0.5 font-mono text-[12px]" style={{ background: "color-mix(in srgb, var(--tone) 22%, transparent)" }}>{family.value}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        <section aria-labelledby="bibliotheque">
          <InnovationSectionHeading id="bibliotheque" icon={<Library size={17} />} title="Bibliothèque technologique" count={items.length} />
          <InnovationLibrary items={items} project="le-dernier-soleil" highlightIds={highlightIds} />
        </section>

        {items.length >= 2 ? (
          <section aria-labelledby="comparatif">
            <InnovationSectionHeading id="comparatif" icon={<Table2 size={17} />} title="Comparatif" count={compared.length} />
            <Card tone="lastsun" as="div" className="overflow-hidden p-2 md:p-3">
              <InnovationComparison items={compared} caption="Comparatif des technologies pour Le Dernier Soleil" />
            </Card>
            {items.length > COMPARED ? <p className="mt-3 px-1 text-[13px] text-fg3">Les {COMPARED} fiches les plus prioritaires sur {items.length}.</p> : null}
          </section>
        ) : null}

        <p className="px-1 text-[12.5px] text-fg3">DAILY ne modifie ni le projet ni son scénario : adopter une technologie relève d&apos;une décision distincte.</p>
      </div>
    </div>
  );
}
