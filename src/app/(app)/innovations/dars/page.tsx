import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RepoPanel } from "@/components/sections/github/RepoPanel";
import { loadProjectRepos } from "@/lib/github";
import { Cpu, HardDrive, Layers, Library, Table2 } from "lucide-react";
import { InnovationComparison, InnovationErrors, InnovationSectionHeading, InnovationStatGrid, sortByPriority } from "@/components/sections/InnovationComparison";
import { InnovationLibrary } from "@/components/sections/InnovationLibrary";
import { InnovationProposalsSection } from "@/components/sections/InnovationProposalsSection";
import { InnovationTabs } from "@/components/sections/InnovationTabs";
import { Card, PageTitle } from "@/components/ui/Card";
import { fitOf } from "@/lib/compat";
import { PROJECT_META, innovationStats } from "@/lib/innovation-meta";
import { DARS_CATEGORIES } from "@/lib/last-sun-rubrics";
import { loadMachines } from "@/lib/hardware";
import { loadInnovations } from "@/lib/innovations";
import { pageEdition, type PageSearch } from "@/lib/page";
import { todayParis } from "@/lib/time";

export const metadata: Metadata = { title: "DARS — Innovations" };

const COMPARED = 12;

async function ProjectRepo() {
  return <RepoPanel repo={(await loadProjectRepos())["dars"]} tone="dars" project="dars" />;
}

export default async function DarsInnovationsPage({ searchParams }: { searchParams: PageSearch }) {
  const [{ briefing, archiveDate, params }, base, machines] = await Promise.all([pageEdition(searchParams), loadInnovations("dars"), loadMachines()]);
  const today = todayParis();
  const items = base.file.items;
  const stats = innovationStats(items, today);
  // La pastille « Signalée aujourd'hui » n'a de sens que pour l'édition du jour.
  const highlightIds = briefing && briefing.date === today && !archiveDate ? briefing.darsInnovations.map((ref) => ref.id) : [];
  const compared = sortByPriority(items).slice(0, COMPARED);
  const devices = Object.entries(machines);
  const fits = items.map((i) => fitOf(i, machines));
  const covered = DARS_CATEGORIES.map((label) => ({ label, count: items.filter((i) => i.category === label).length }));

  return (
    <div data-tone="dars">
      <PageTitle title="DARS — Innovations" subtitle="Les technologies repérées pendant la veille qui pourraient améliorer DARS ou DARS Enterprise." tone="dars" />
      <InnovationTabs />
      <InnovationErrors label={PROJECT_META.dars.short} errors={base.errors} />

      <div className="space-y-8 md:space-y-10">
        <InnovationProposalsSection project="dars" items={items} view={params.vue} machines={machines} />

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
                <h2 className="title text-[15.5px]">Mes appareils</h2>
                {devices.length ? (
                  <ul className="mt-1 space-y-0.5 text-[14px] text-fg2">
                    {devices.map(([id, m]) => <li key={id}><span className="font-medium text-fg">{m.label}</span> : {fits.filter((f) => f?.machines.some((x) => x.id === id && (x.verdict === "good" || x.verdict === "limited"))).length} fiche(s) compatibles en théorie</li>)}
                  </ul>
                ) : <p className="mt-1 text-[14px] text-fg2">Aucun appareil déclaré : la compatibilité ne peut pas être comparée.</p>}
                <Link href="/reglages#materiel" className="mt-1.5 inline-block text-[13.5px] font-medium underline underline-offset-2">Modifier mes appareils</Link>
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

        <section aria-labelledby="domaines">
          <InnovationSectionHeading id="domaines" icon={<Layers size={17} />} title="Domaines suivis" />
          <ul className="flex flex-wrap gap-2">
            {covered.filter((c) => c.count).map((c) => (
              <li key={c.label}>
                <Link href={`/innovations/dars?cat=${encodeURIComponent(c.label)}#bibliotheque`} className="glass-clear pressable inline-flex h-11 items-center gap-2 !rounded-full px-4 text-[14px] font-medium">{c.label}<span className="num text-[12.5px] text-fg3">{c.count}</span></Link>
              </li>
            ))}
          </ul>
          {covered.some((c) => !c.count) ? <p className="mt-3 px-1 text-[13.5px] text-fg3">Pas encore de fiche : {covered.filter((c) => !c.count).map((c) => c.label.toLowerCase().replace(/\b(ia|gpu|rag)\b/g, (x) => x.toUpperCase())).join(", ")}.</p> : null}
        </section>

        <section aria-labelledby="bibliotheque">
          <InnovationSectionHeading id="bibliotheque" icon={<Library size={17} />} title="Bibliothèque" count={items.length} />
          <InnovationLibrary items={items} project="dars" highlightIds={highlightIds} machines={machines} />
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
