import type { Metadata } from "next";
import Link from "next/link";
import { ChartColumn, Cpu, FolderGit2, ShieldAlert, Table2 } from "lucide-react";
import { ChartEngine } from "@/components/charts/ChartEngine";
import { ArticleCard, ArticleHero } from "@/components/sections/Articles";
import { ModelComparison, RepoCard, SecurityAlertCard, sortAlerts } from "@/components/sections/Tech";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { FreshnessChip } from "@/components/ui/Meta";
import type { Article } from "@/lib/schema/briefing";
import { withEdition } from "@/lib/nav";
import { pageEdition, type PageSearch } from "@/lib/page";
import { formatLongDate } from "@/lib/time";

export const metadata: Metadata = { title: "Tech & IA" };

function hasContent(article: Article): boolean {
  return article.title.trim().length > 0 && article.summary.trim().length > 0;
}

function SectionHeading({ id, icon, title, count }: { id: string; icon: React.ReactNode; title: string; count: number }) {
  return (
    <h2 id={id} className="mb-3 flex items-center gap-2.5 px-1">
      <span className="grid size-8 flex-none place-items-center rounded-[10px]" style={{ background: "color-mix(in srgb, var(--tone) 20%, transparent)", color: "var(--tone)" }} aria-hidden>{icon}</span>
      <span className="title text-[19px]">{title}</span>
      <span className="num rounded-full bg-fill2 px-2 py-0.5 font-mono text-[12px] text-fg3">{count}</span>
    </h2>
  );
}

export default async function TechPage({ searchParams }: { searchParams: PageSearch }) {
  const { briefing, archiveDate, params } = await pageEdition(searchParams);

  if (!briefing) {
    return (
      <div data-tone="tech">
        <PageTitle title="Tech & IA" tone="tech" />
        <Card tone="tech">
          <Empty icon={<Cpu size={26} />} title="Aucune édition disponible">
            {archiveDate ? "Aucun briefing valide n'existe pour cette date." : "Aucun briefing valide n'a encore été publié. La veille technologique apparaîtra ici dès la prochaine publication."}
          </Empty>
        </Card>
      </div>
    );
  }

  const tech = briefing.technology;
  const date = briefing.date;
  const articles = tech.articles.filter(hasContent);
  const categories = [...new Set(articles.map((a) => a.category?.trim()).filter((c): c is string => Boolean(c)))];
  const requested = typeof params.cat === "string" ? params.cat : null;
  const cat = requested && categories.includes(requested) ? requested : null;
  const filtered = cat ? articles.filter((a) => a.category?.trim() === cat) : articles;

  const lead = filtered.find((a) => a.id === briefing.headlineArticleId) ?? filtered.find((a) => a.importance === "lead") ?? filtered[0] ?? null;
  const rest = filtered.filter((a) => a !== lead);
  const alerts = sortAlerts(tech.securityAlerts);
  const hasAnything = articles.length + tech.modelComparisons.length + tech.charts.length + alerts.length + tech.repositories.length > 0;

  const pill = "glass-clear pressable inline-flex h-10 flex-none items-center gap-2 !rounded-full px-4 text-[14px] font-semibold";
  const pillStyle = (active: boolean): React.CSSProperties => (active ? { background: "color-mix(in srgb, var(--tone) 34%, transparent)", color: "var(--fg)" } : { color: "var(--fg-2)" });

  return (
    <div data-tone="tech">
      <PageTitle title="Tech & IA" subtitle={`Modèles, outils, sécurité et dépôts — édition du ${formatLongDate(date)}`} tone="tech">
        <FreshnessChip checkedAt={briefing.freshness.technology} />
      </PageTitle>

      {!hasAnything ? (
        <Card tone="tech">
          <Empty icon={<Cpu size={26} />} title="Aucune actualité technologique dans cette édition">
            Le briefing ne contient ni article, ni comparatif, ni graphique, ni alerte, ni dépôt. Rien n&apos;est affiché plutôt que d&apos;inventer.
          </Empty>
        </Card>
      ) : (
        <div className="space-y-8 md:space-y-10">
          {categories.length ? (
            <nav aria-label="Sous-catégories" className="scroll-x no-scrollbar -mx-1 -mb-3 flex gap-2 px-1 py-1 md:-mb-4">
              <Link href={withEdition("/tech", archiveDate)} aria-current={cat === null ? "page" : undefined} className={pill} style={pillStyle(cat === null)}>
                Tout<span className="num font-mono text-[12px] font-medium text-fg3">{articles.length}</span>
              </Link>
              {categories.map((c) => (
                <Link key={c} href={withEdition(`/tech?cat=${encodeURIComponent(c)}`, archiveDate)} aria-current={cat === c ? "page" : undefined} className={pill} style={pillStyle(cat === c)}>
                  {c}<span className="num font-mono text-[12px] font-medium text-fg3">{articles.filter((a) => a.category?.trim() === c).length}</span>
                </Link>
              ))}
            </nav>
          ) : null}

          {lead ? (
            <section aria-label="À la une" className="space-y-4 md:space-y-5">
              <ArticleHero article={lead} section="tech" date={date} priority className="min-h-[460px] md:min-h-[540px]" />
              {rest.length ? (
                <div className="grid gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
                  {rest.map((article, i) => (
                    <ArticleCard key={article.id} article={article} section="tech" date={date} className={i === 0 && rest.length % 3 === 1 && rest.length > 1 ? "xl:col-span-3" : i === 0 && rest.length % 3 === 2 ? "xl:col-span-2" : ""} />
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          {tech.modelComparisons.length ? (
            <section aria-labelledby="tech-comparatifs">
              <SectionHeading id="tech-comparatifs" icon={<Table2 size={17} />} title="Comparatifs de modèles" count={tech.modelComparisons.length} />
              <div className="space-y-4 md:space-y-5">
                {tech.modelComparisons.map((table) => <ModelComparison key={table.id} table={table} />)}
              </div>
            </section>
          ) : null}

          {tech.charts.length ? (
            <section aria-labelledby="tech-graphiques">
              <SectionHeading id="tech-graphiques" icon={<ChartColumn size={17} />} title="Graphiques" count={tech.charts.length} />
              <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
                {tech.charts.map((chart, i) => (
                  <Card key={chart.id} as="div" tone="tech" index={i} className={`min-w-0 p-4 md:p-5 ${tech.charts.length % 2 === 1 && i === tech.charts.length - 1 ? "lg:col-span-2" : ""}`}>
                    <ChartEngine chart={chart} bare />
                  </Card>
                ))}
              </div>
            </section>
          ) : null}

          {alerts.length ? (
            <section aria-labelledby="tech-securite" data-tone="security">
              <SectionHeading id="tech-securite" icon={<ShieldAlert size={17} />} title="Alertes de sécurité" count={alerts.length} />
              <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
                {alerts.map((alert) => <SecurityAlertCard key={alert.id} alert={alert} />)}
              </div>
            </section>
          ) : null}

          {tech.repositories.length ? (
            <section aria-labelledby="tech-depots">
              <SectionHeading id="tech-depots" icon={<FolderGit2 size={17} />} title="Dépôts à suivre" count={tech.repositories.length} />
              <div className="grid gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
                {tech.repositories.map((repo) => <RepoCard key={repo.id} repo={repo} />)}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
