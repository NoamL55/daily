import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Database } from "lucide-react";
import { Legend } from "@/components/sections/agenda/AgendaBoard";
import { DATE_RE, MONTHS, mondayOf } from "@/components/sections/agenda/shared";
import { OVERVIEW_SLOTS, OverviewGrid } from "@/components/sections/school/Overview";
import { BannerSkeleton, CardSkeleton, NowSkeleton } from "@/components/sections/school/Skeletons";
import { SCHOOL_VIEWS, type SchoolViewId } from "@/components/sections/school/shared";
import { SchoolTabs } from "@/components/sections/school/SchoolTabs";
import { Card, CardHeader, Empty, PageTitle } from "@/components/ui/Card";
import { databaseConfigured } from "@/lib/db/client";
import { addDays, formatLongDate, todayParis } from "@/lib/time";
import {
  AbsencesSection,
  AlertsSection,
  AveragesSection,
  ChangesSection,
  CourseNotesSection,
  CoursesSection,
  DeadlinesSection,
  LoadSection,
  NewsSection,
  NextCourseSection,
  NotesSection,
  OverdueSection,
  PlanningBoardSection,
  PlanningCountSection,
  PlanningNowSection,
  ProjectsSection,
  SchoolStatus,
  ShareSection,
} from "./sections";

export const metadata = { title: "École" };
export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;

/*
 * L'École s'affiche tout de suite (titre, onglets, squelettes) puis chaque bloc se remplit dès que ses données
 * sont lues en base. Aucun bloc n'attend la synchronisation MyGES, lancée après l'envoi de la réponse.
 */

function OverviewView() {
  const blocks = [
    { key: "next", label: "prochain cours", lines: 3, node: <NextCourseSection /> },
    { key: "averages", label: "moyennes et ECTS", lines: 2, node: <AveragesSection /> },
    { key: "alerts", label: "alertes", lines: 3, node: <AlertsSection /> },
    { key: "deadlines", label: "échéances", lines: 3, node: <DeadlinesSection /> },
    { key: "overdue", label: "retards", lines: 3, node: <OverdueSection /> },
    { key: "load", label: "charge de la semaine", lines: 4, node: <LoadSection /> },
    { key: "share", label: "répartition du temps", lines: 3, node: <ShareSection /> },
    { key: "news", label: "actualités", lines: 2, node: <NewsSection /> },
  ] as const;
  return (
    <OverviewGrid>
      {blocks.map((b) => (
        <Suspense key={b.key} fallback={<CardSkeleton className={OVERVIEW_SLOTS[b.key]} lines={b.lines} label={b.label} />}>
          {b.node}
        </Suspense>
      ))}
    </OverviewGrid>
  );
}

function PlanningView({ date }: { date: string | null }) {
  const today = todayParis();
  const monday = mondayOf(date ?? today);
  const sunday = addDays(monday, 6);
  const label = `Semaine du ${Number(monday.slice(8))} ${MONTHS[Number(monday.slice(5, 7)) - 1]} au ${formatLongDate(sunday).replace(/^\S+\s/, "")}`;
  return (
    <>
      <Suspense fallback={<NowSkeleton />}>
        <PlanningNowSection />
      </Suspense>
      <Card tone="planning" className="pb-5">
        <CardHeader
          icon={<CalendarDays size={17} />}
          title="Semaine"
          href={`/agenda?vue=semaine&date=${monday}`}
          meta={<Suspense fallback={<span className="skeleton inline-block h-4 w-16" aria-hidden />}><PlanningCountSection date={date} /></Suspense>}
        />
        <div className="px-4 pt-3 md:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="title text-[17px]">{label}</h2>
            <div className="flex items-center gap-1.5">
              <Link href={`/ecole?vue=planning&date=${addDays(monday, -7)}`} aria-label="Semaine précédente" className="pressable grid size-9 place-items-center rounded-full bg-fill2"><ChevronLeft size={17} /></Link>
              <Link href="/ecole?vue=planning" className="pressable rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold">Cette semaine</Link>
              <Link href={`/ecole?vue=planning&date=${addDays(monday, 7)}`} aria-label="Semaine suivante" className="pressable grid size-9 place-items-center rounded-full bg-fill2"><ChevronRight size={17} /></Link>
            </div>
          </div>
          <div className="mt-2"><Legend /></div>
          <div className="mt-4">
            <Suspense fallback={<div className="skeleton h-[420px] md:h-[740px]" aria-busy="true" aria-label="Chargement : semaine" />}>
              <PlanningBoardSection date={date} />
            </Suspense>
          </div>
          <p className="mt-3 text-[12.5px] text-fg3">Cours MyGES, devoirs et événements DAILY. Les vues jour, mois et année sont dans l&apos;<Link href="/agenda" className="font-semibold underline underline-offset-2">agenda complet</Link>.</p>
        </div>
      </Card>
    </>
  );
}

function ProjectsSkeleton() {
  return (
    <div className="grid gap-3 xl:grid-cols-12">
      <CardSkeleton className="min-h-[280px] xl:col-span-4" lines={3} label="prochaines étapes" />
      <CardSkeleton className="min-h-[280px] xl:col-span-8" lines={4} label="projets annuels" />
    </div>
  );
}

function ViewBody({ view, date, course }: { view: SchoolViewId; date: string | null; course: string | null }) {
  switch (view) {
    case "planning":
      return <PlanningView date={date} />;
    case "notes":
      return <Suspense fallback={<CardSkeleton className="min-h-[640px]" lines={8} label="notes" />}><NotesSection /></Suspense>;
    case "cours":
      return <Suspense fallback={<CardSkeleton className="min-h-[520px]" lines={6} label="cours et supports" />}><CoursesSection /></Suspense>;
    case "projets":
      return <Suspense fallback={<ProjectsSkeleton />}><ProjectsSection /></Suspense>;
    case "resumes":
      return <Suspense fallback={<CardSkeleton className="min-h-[360px]" lines={4} label="résumés de cours" />}><CourseNotesSection focus={course} /></Suspense>;
    case "changements":
      return <Suspense fallback={<CardSkeleton className="min-h-[360px]" lines={5} label="changements" />}><ChangesSection /></Suspense>;
    case "absences":
      return <Suspense fallback={<CardSkeleton className="min-h-[260px]" lines={3} label="absences" />}><AbsencesSection /></Suspense>;
    default:
      return <OverviewView />;
  }
}

export default async function EcolePage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const raw = typeof params.vue === "string" ? params.vue : "apercu";
  const view: SchoolViewId = SCHOOL_VIEWS.some((v) => v.id === raw) ? (raw as SchoolViewId) : "apercu";
  const date = typeof params.date === "string" && DATE_RE.test(params.date) ? params.date : null;

  const header = (
    <PageTitle title="École" subtitle="Planning, notes, supports de cours et projets, d'après MyGES et tes propres réglages." tone="planning">
      <Link href="/agenda" className="pressable rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold">Agenda</Link>
      <Link href="/taches" className="pressable rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold">Tâches</Link>
    </PageTitle>
  );

  if (!databaseConfigured()) {
    return (
      <div data-tone="planning">
        {header}
        <Card tone="planning">
          <Empty icon={<Database size={28} />} title="Base de données à configurer">L&apos;espace école s&apos;appuie sur la base Neon (cours, notes et tâches). <Link href="/reglages" className="font-semibold underline underline-offset-2">Ouvrir les réglages</Link></Empty>
        </Card>
      </div>
    );
  }

  return (
    <div data-tone="planning">
      {header}
      <SchoolTabs active={view} />
      <Suspense fallback={<BannerSkeleton />}>
        <SchoolStatus />
      </Suspense>
      <ViewBody view={view} date={date} course={typeof params.cours === "string" ? params.cours : null} />
    </div>
  );
}
