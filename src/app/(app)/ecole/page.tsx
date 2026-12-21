import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Database } from "lucide-react";
import { AgendaBoard, Legend, NowPanel } from "@/components/sections/agenda/AgendaBoard";
import { MygesBanner } from "@/components/sections/agenda/MygesBanner";
import { DATE_RE, MONTHS, mondayOf, parisInstant } from "@/components/sections/agenda/shared";
import { CoursesView } from "@/components/sections/school/CoursesView";
import { GradesBoard } from "@/components/sections/school/GradesBoard";
import { Overview, type Alert, type Deadline } from "@/components/sections/school/Overview";
import { AbsencesView, ProjectsView } from "@/components/sections/school/ProjectsAbsences";
import { SCHOOL_VIEWS, SchoolTabs, fmtAvg, type SchoolViewId } from "@/components/sections/school/shared";
import { Card, CardHeader, Empty, PageTitle } from "@/components/ui/Card";
import { databaseConfigured } from "@/lib/db/client";
import { buildGradeBook } from "@/lib/grades/compute";
import { loadGradeState } from "@/lib/grades/repo";
import type { MygesAbsence, MygesAnnualProject, MygesGrade, MygesNews, MygesProjectStep, MygesYearCourse } from "@/lib/myges/client";
import { accountStatus, storedData, syncIfStale, type CourseFilesPayload } from "@/lib/myges/sync";
import { workload, type AgendaEntry } from "@/lib/planner/agenda";
import { loadAgenda } from "@/lib/planner/load";
import { listItems } from "@/lib/planner/repo";
import type { PlannerItem } from "@/lib/planner/schema";
import { addDays, formatLongDate, todayParis } from "@/lib/time";

export const metadata = { title: "École" };
export const dynamic = "force-dynamic";

const DAY = 86400_000;
type Search = Promise<Record<string, string | string[] | undefined>>;

function share(entries: AgendaEntry[], kinds: Map<string, PlannerItem["kind"]>, from: number, to: number) {
  const acc = { school: 0, work: 0, projects: 0 };
  for (const e of entries) {
    if (!e.start || !e.end || e.allDay || e.status === "cancelled") continue;
    const s = Math.max(Date.parse(e.start), from);
    const en = Math.min(Date.parse(e.end), to);
    if (en <= s) continue;
    const minutes = Math.round((en - s) / 60000);
    if (e.category === "school") acc.school += minutes;
    else if (e.category === "work") acc.work += minutes;
    else if (e.source === "manual" && (kinds.get(e.id) === "personal-project" || e.category === "personal")) acc.projects += minutes;
  }
  return acc;
}

/** Les sections sont des fonctions de chargement (pas des composants) : appelées une fois, hors rendu. */
async function overviewSection() {
  const now = Date.now();
  const today = todayParis();
  const [agenda, items, steps, news, grades] = await Promise.all([
    loadAgenda(parisInstant(addDays(today, -30)), parisInstant(addDays(today, 15))),
    listItems(new Date(now - 120 * DAY), new Date(now + 180 * DAY), { includeUndated: true }),
    storedData<MygesProjectStep[]>("projects"),
    storedData<MygesNews[]>("news"),
    loadGradeState(),
  ]);
  const open = (i: PlannerItem) => i.status === "todo" || i.status === "doing";
  const kinds = new Map(items.map((i) => [i.id, i.kind]));
  const live = agenda.entries.filter((e) => e.source === "myges" && e.status !== "cancelled" && e.start);
  const currentCourse = live.find((e) => e.end && Date.parse(e.start!) <= now && Date.parse(e.end) > now) ?? null;
  const nextCourse = live.find((e) => Date.parse(e.start!) > now) ?? null;
  const deadlines: Deadline[] = [
    ...(steps?.data ?? []).filter((p) => Date.parse(p.dueAt) >= now).map((p, i) => ({ key: `myges-${i}`, title: p.title, course: p.course, dueAt: p.dueAt, source: "MyGES" as const, kind: "Étape de projet MyGES" })),
    ...items.filter((i) => i.kind === "homework" && open(i) && i.dueAt && Date.parse(i.dueAt) >= now).map((i) => ({ key: i.id, title: i.title, course: i.subject ?? undefined, dueAt: i.dueAt!, source: "DAILY" as const, kind: "Devoir" })),
  ].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  const overdue = items.filter((i) => i.kind !== "course-note" && open(i) && i.dueAt && Date.parse(i.dueAt) < now).sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!));
  const book = buildGradeBook(grades.blocks, grades.subjects, grades.entries, grades.weighting);

  const alerts: Alert[] = [];
  const m = agenda.myges;
  if (m?.status === "expired") alerts.push({ key: "expired", text: "Session MyGES expirée : reconnecte-toi pour reprendre la synchronisation.", href: "/reglages/integrations/myges", tone: "bad" });
  else if (m?.expiresSoon) alerts.push({ key: "soon", text: "La session MyGES expire dans moins de 24 h : pense à te reconnecter.", href: "/reglages/integrations/myges", tone: "warn" });
  if (m?.lastError && m.status !== "expired") alerts.push({ key: "sync", text: `Dernière synchro MyGES : ${m.lastError}`, tone: "warn" });
  for (const s of grades.subjects) {
    const r = book.results[s.id];
    if (!s.hidden && r.average !== null && r.average < 10) alerts.push({ key: `low-${s.id}`, text: `${s.name} : ${fmtAvg(r.average)} de moyenne, sous 10.`, href: "/ecole?vue=notes", tone: "bad" });
  }
  if (book.general.missingCoef.length) alerts.push({ key: "coef", text: `${book.general.missingCoef.length} matière(s) notée(s) sans coefficient, exclue(s) des moyennes.`, href: "/ecole?vue=notes", tone: "warn" });
  if (book.unclassified.length) alerts.push({ key: "classer", text: `${book.unclassified.length} matière(s) à classer dans un trimestre.`, href: "/ecole?vue=notes", tone: "warn" });
  const changed = live.filter((e) => e.status === "changed" && Date.parse(e.start!) > now);
  if (changed.length) alerts.push({ key: "changed", text: `${changed.length} cours à venir modifié(s) (salle, horaire ou intervenant).`, href: "/ecole?vue=planning", tone: "warn" });

  return (
    <>
      {agenda.error ? <p role="alert" className="well mb-3 px-4 py-3 text-[13.5px] text-bad">Agenda indisponible : {agenda.error}</p> : null}
      <Overview
        currentCourse={currentCourse}
        nextCourse={nextCourse}
        sync={m?.lastSyncAt ?? null}
        deadlines={deadlines}
        deadlinesAt={steps?.fetchedAt}
        overdue={overdue}
        book={book}
        alerts={alerts}
        news={news}
        load={workload(items, new Date(`${today}T12:00:00Z`))}
        share7={share(agenda.entries, kinds, now - 7 * DAY, now)}
        share30={share(agenda.entries, kinds, now - 30 * DAY, now)}
      />
    </>
  );
}

async function planningSection({ date }: { date: string | null }) {
  const today = todayParis();
  const monday = mondayOf(date ?? today);
  const sunday = addDays(monday, 6);
  const [agenda, upcoming] = await Promise.all([loadAgenda(parisInstant(monday), parisInstant(addDays(monday, 7))), loadAgenda(parisInstant(today), parisInstant(addDays(today, 14)), { sync: false })]);
  const label = `Semaine du ${Number(monday.slice(8))} ${MONTHS[Number(monday.slice(5, 7)) - 1]} au ${formatLongDate(sunday).replace(/^\S+\s/, "")}`;
  return (
    <>
      {agenda.error ? <p role="alert" className="well mb-3 px-4 py-3 text-[13.5px] text-bad">Agenda indisponible : {agenda.error}</p> : null}
      <NowPanel upcoming={upcoming.entries} />
      <Card tone="planning" className="pb-5">
        <CardHeader icon={<CalendarDays size={17} />} title="Semaine" href={`/agenda?vue=semaine&date=${monday}`} meta={<span className="num">{agenda.entries.length} élément{agenda.entries.length > 1 ? "s" : ""}</span>} />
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
          <div className="mt-4"><AgendaBoard view="semaine" anchor={monday} today={today} entries={agenda.entries} /></div>
          <p className="mt-3 text-[12.5px] text-fg3">Cours MyGES, devoirs et événements DAILY. Les vues jour, mois et année sont dans l&apos;<Link href="/agenda" className="font-semibold underline underline-offset-2">agenda complet</Link>.</p>
        </div>
      </Card>
    </>
  );
}

async function notesSection() {
  const [state, grades] = await Promise.all([loadGradeState(), storedData<MygesGrade[]>("grades")]);
  return <GradesBoard initial={state} mygesFetchedAt={grades?.fetchedAt ?? null} mygesSubjects={grades?.data.length ?? 0} />;
}

async function coursesSection() {
  const [courses, files] = await Promise.all([storedData<MygesYearCourse[]>("courses"), storedData<CourseFilesPayload>("course-files")]);
  return <CoursesView courses={courses?.data ?? []} files={files?.data.byCourse ?? {}} fetchedAt={courses?.fetchedAt ?? null} />;
}

async function projectsSection() {
  const [projects, steps] = await Promise.all([storedData<MygesAnnualProject[]>("annual-projects"), storedData<MygesProjectStep[]>("projects")]);
  return <ProjectsView projects={projects} nextSteps={steps} now={Date.now()} />;
}

async function absencesSection() {
  return <AbsencesView absences={await storedData<MygesAbsence[]>("absences")} />;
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

  let body: React.ReactNode;
  let status: Awaited<ReturnType<typeof accountStatus>> | null = null;
  try {
    // Les vues agenda synchronisent déjà via loadAgenda ; les autres déclenchent la synchro si elle a plus de 2 h.
    if (view !== "apercu" && view !== "planning") await syncIfStale(120).catch(() => null);
    body =
      view === "planning" ? await planningSection({ date })
      : view === "notes" ? await notesSection()
      : view === "cours" ? await coursesSection()
      : view === "projets" ? await projectsSection()
      : view === "absences" ? await absencesSection()
      : await overviewSection();
    status = await accountStatus();
  } catch (error) {
    body = (
      <Card tone="planning"><Empty icon={<Database size={28} />} title="Espace école indisponible">{error instanceof Error ? error.message : "Base de données indisponible"}</Empty></Card>
    );
  }

  return (
    <div data-tone="planning">
      {header}
      <SchoolTabs active={view} />
      <MygesBanner status={status} databaseReady />
      {body}
    </div>
  );
}
