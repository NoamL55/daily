import type { Metadata } from "next";
import { Suspense } from "react";
import { RepoPanel } from "@/components/sections/github/RepoPanel";
import { loadProjectRepos } from "@/lib/github";
import { Cpu, HardDrive, Library, Table2 } from "lucide-react";
import { InnovationComparison, InnovationErrors, InnovationSectionHeading, InnovationStatGrid, sortByPriority } from "@/components/sections/InnovationComparison";
import { InnovationLibrary } from "@/components/sections/InnovationLibrary";
import { InnovationProposalsSection } from "@/components/sections/InnovationProposalsSection";
import { InnovationTabs } from "@/components/sections/InnovationTabs";
import { Card, PageTitle } from "@/components/ui/Card";
import { HARDWARE_META, PROJECT_META, innovationStats } from "@/lib/innovation-meta";
import { loadInnovations } from "@/lib/innovations";
import { pageEdition, type PageSearch } from "@/lib/page";
import type { Innovation } from "@/lib/schema/innovation";
import { todayParis } from "@/lib/time";

export const metadata: Metadata = { title: "DARS — Innovations" };

const COMPARED = 12;

async function ProjectRepo() {
  return <RepoPanel repo={(await loadProjectRepos())["dars"]} tone="dars" project="dars" />;
}

export default async function DarsInnovationsPage({ searchParams }: { searchParams: PageSearch }) {
  const [{ briefing, archiveDate, params }, base] = await Promise.all([pageEdition(searchParams), loadInnovations("dars")]);
  const today = todayParis();
  const items = base.file.items;
  const stats = innovationStats(items, today);
  // La pastille « Signalée aujourd'hui » n'a de sens que pour l'édition du jour.
  const highlightIds = briefing && briefing.date === today && !archiveDate ? briefing.darsInnovations.map((ref) => ref.id) : [];
  const compared = sortByPriority(items).slice(0, COMPARED);
  const hardware = (Object.keys(HARDWARE_META) as Array<Innovation["hardware"]["compatibility"]>).map((key) => ({ key, count: items.filter((i) => i.hardware.compatibility === key).length })).filter((row) => row.count > 0);

  return (
    <div data-tone="dars">
      <PageTitle title="DARS — Innovations" subtitle="Les technologies repérées pendant la veille qui pourraient améliorer DARS ou DARS Enterprise." tone="dars" />
      <InnovationTabs />
      <InnovationErrors label={PROJECT_META.dars.short} errors={base.errors} />

      <div className="space-y-8 md:space-y-10">
        <InnovationProposalsSection project="dars" items={items} view={params.vue} />

        <Suspense fallback={<Card tone="dars" className="skeleton min-h-[320px]"><span className="sr-only">Lecture de GitHub</span></Card>}>
          <ProjectRepo />
        </Suspense>

        <Card tone="dars" tinted label="Contraintes prises en compte" className="p-4 md:p-5">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="well flex gap-3 px-4 py-3.5">
              <HardDrive size={20} className="mt-0.5 flex-none" style={{ color: "var(--tone)" }} aria-hidden />
              <div className="min-w-0">
                <h2 className="title text-[15.5px]">Architecture local-first</h2>
                <p className="mt-1 text-[14px] text-fg2">DARS fonctionne d&apos;abord en local. Une technologie plus puissante mais inadaptée à ce principe n&apos;est pas privilégiée pour autant.</p>
              </div>
            </div>
            <div className="well flex gap-3 px-4 py-3.5">
              <Cpu size={20} className="mt-0.5 flex-none" style={{ color: "var(--tone)" }} aria-hidden />
              <div className="min-w-0">
                <h2 className="title text-[15.5px]">Serveur RTX 3060 12 Go</h2>
                <p className="mt-1 text-[14px] text-fg2">Chaque fiche indique sa compatibilité avec ce matériel. Une technologie incompatible est signalée comme telle.</p>
                {hardware.length ? (
                  <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-fg2">
                    {hardware.map(({ key, count }) => (
                      <li key={key} className="inline-flex items-center gap-1.5"><span className="dot !size-[7px]" style={{ color: HARDWARE_META[key].color }} aria-hidden /><span className="num font-semibold text-fg">{count}</span>{HARDWARE_META[key].label.toLowerCase()}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          </div>
          <p className="mt-3 px-1 text-[12.5px] text-fg3">DAILY ne modifie jamais DARS : toute intégration relève d&apos;une décision distincte.</p>
        </Card>

        {items.length ? (
          <section aria-label="Synthèse">
            <Card tone="dars" className="p-3 md:p-4">
              <InnovationStatGrid stats={stats} />
            </Card>
          </section>
        ) : null}

        <section aria-labelledby="bibliotheque">
          <InnovationSectionHeading id="bibliotheque" icon={<Library size={17} />} title="Bibliothèque" count={items.length} />
          <InnovationLibrary items={items} project="dars" highlightIds={highlightIds} />
        </section>

        {items.length >= 2 ? (
          <section aria-labelledby="comparatif">
            <InnovationSectionHeading id="comparatif" icon={<Table2 size={17} />} title="Comparatif" count={compared.length} />
            <Card tone="dars" as="div" className="overflow-hidden p-2 md:p-3">
              <InnovationComparison items={compared} caption="Comparatif des innovations DARS" />
            </Card>
            {items.length > COMPARED ? <p className="mt-3 px-1 text-[13px] text-fg3">Les {COMPARED} fiches les plus prioritaires sur {items.length}.</p> : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}
