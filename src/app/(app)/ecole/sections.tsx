import { ChangesView } from "@/components/sections/school/ChangesView";
import { CourseNotes } from "@/components/sections/school/CourseNotes";
import { courseHistory } from "@/lib/myges/history";
import { listCourseNotes, recentBlocks } from "@/lib/school/notes";
import "server-only";
import { cache } from "react";
import { Database } from "lucide-react";
import { AgendaBoard, Legend, NowPanel } from "@/components/sections/agenda/AgendaBoard";
import { MygesBanner } from "@/components/sections/agenda/MygesBanner";
import { MygesSyncWatcher } from "@/components/sections/agenda/MygesSyncWatcher";
import { mondayOf, parisInstant } from "@/components/sections/agenda/shared";
import { CoursesView } from "@/components/sections/school/CoursesView";
import { GradesBoard } from "@/components/sections/school/GradesBoard";
import { AlertsCard, AveragesCard, DeadlinesCard, LoadCard, NewsCard, NextCourseCard, OVERVIEW_SLOTS, OverdueCard, ShareCard, type Alert, type Deadline, type OverviewSlot, type Share } from "@/components/sections/school/Overview";
import { AbsencesView, ProjectsView } from "@/components/sections/school/ProjectsAbsences";
import { fmtAvg } from "@/components/sections/school/shared";
import { Card, Empty } from "@/components/ui/Card";
import { buildGradeBook } from "@/lib/grades/compute";
import { loadGradeState } from "@/lib/grades/repo";
import type { MygesAbsence, MygesAnnualProject, MygesGrade, MygesNews, MygesProjectStep, MygesYearCourse } from "@/lib/myges/client";
import { accountStatus, storedData, type CourseFilesPayload } from "@/lib/myges/sync";
import { workload, type AgendaEntry } from "@/lib/planner/agenda";
import { loadAgenda, scheduleMygesSync } from "@/lib/planner/load";
import { listItems } from "@/lib/planner/repo";
import type { PlannerItem } from "@/lib/planner/schema";
import { addDays, todayParis } from "@/lib/time";

/*
 * Chaque bloc de l'école est un composant serveur asynchrone indépendant, enveloppé dans <Suspense> par la page :
 * il lit uniquement les données déjà en base et s'affiche dès qu'elles sont là. La synchronisation MyGES ne bloque
 * jamais le rendu : elle est programmée après l'envoi de la réponse (voir SchoolStatus).
 * Les lectures communes à plusieurs blocs sont dédoublonnées par requête avec `cache` de React.
 */

const DAY = 86400_000;

/** Instant de référence unique pour toute la requête (évite les écarts entre blocs). */
const requestNow = cache(() => Date.now());

const overviewAgenda = cache(() => {
  const today = todayParis();
  return loadAgenda(parisInstant(addDays(today, -30)), parisInstant(addDays(today, 15)), { sync: false });
});
const upcomingAgenda = cache(() => {
  const today = todayParis();
  return loadAgenda(parisInstant(today), parisInstant(addDays(today, 14)), { sync: false });
});
const weekAgenda = cache((monday: string) => loadAgenda(parisInstant(monday), parisInstant(addDays(monday, 7)), { sync: false }));
const plannerItems = cache(() => {
  const now = requestNow();
  return listItems(new Date(now - 120 * DAY), new Date(now + 180 * DAY), { includeUndated: true });
});
const gradeState = cache(() => loadGradeState());
const gradeBook = cache(async () => {
  const g = await gradeState();
  return buildGradeBook(g.blocks, g.subjects, g.entries, g.weighting);
});
const projectSteps = cache(() => storedData<MygesProjectStep[]>("projects"));
const mygesStatus = cache(() => accountStatus());

const isOpen = (i: PlannerItem) => i.status === "todo" || i.status === "doing";

function share(entries: AgendaEntry[], kinds: Map<string, PlannerItem["kind"]>, from: number, to: number): Share {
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

function SectionError({ className = "", title, error }: { className?: string; title: string; error: unknown }) {
  return (
    <Card tone="planning" className={className}>
      <Empty icon={<Database size={24} />} title={`${title} indisponible`} className="!py-6">{error instanceof Error ? error.message : "Base de données indisponible"}</Empty>
    </Card>
  );
}

/** Lit les données d'un bloc ; une erreur n'affecte que ce bloc, jamais le reste de la page. */
async function guarded(title: string, className: string, render: () => Promise<React.ReactNode>): Promise<React.ReactNode> {
  try {
    return await render();
  } catch (error) {
    return <SectionError className={className} title={title} error={error} />;
  }
}

/* ---------- État MyGES et synchro en arrière-plan ---------- */

export async function SchoolStatus() {
  let status: Awaited<ReturnType<typeof accountStatus>> | null = null;
  try {
    status = await mygesStatus();
  } catch {
    status = null;
  }
  // Synchro de plus de 2 h : lancée après l'envoi de la page, jamais attendue ici.
  const pending = scheduleMygesSync(status);
  return (
    <>
      <MygesBanner status={status} databaseReady />
      {pending && status ? <MygesSyncWatcher key={status.lastSyncAt ?? "jamais"} lastSyncAt={status.lastSyncAt} status={status.status} lastError={status.lastError} /> : null}
    </>
  );
}

/* ---------- Vue d'ensemble ---------- */

const slot = (s: OverviewSlot) => OVERVIEW_SLOTS[s];

export async function NextCourseSection() {
  return guarded("Prochain cours", slot("next"), async () => {
    const agenda = await overviewAgenda();
    if (agenda.error) return <SectionError className={slot("next")} title="Agenda" error={new Error(agenda.error)} />;
    const now = requestNow();
    const live = agenda.entries.filter((e) => e.source === "myges" && e.status !== "cancelled" && e.start);
    const currentCourse = live.find((e) => e.end && Date.parse(e.start!) <= now && Date.parse(e.end) > now) ?? null;
    const nextCourse = live.find((e) => Date.parse(e.start!) > now) ?? null;
    return <NextCourseCard currentCourse={currentCourse} nextCourse={nextCourse} sync={agenda.myges?.lastSyncAt ?? null} />;
  });
}

export async function AveragesSection() {
  return guarded("Moyennes", slot("averages"), async () => <AveragesCard book={await gradeBook()} />);
}

export async function AlertsSection() {
  return guarded("Alertes", slot("alerts"), async () => {
    const [agenda, grades, book] = await Promise.all([overviewAgenda(), gradeState(), gradeBook()]);
    const now = requestNow();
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
    const changed = agenda.entries.filter((e) => e.source === "myges" && e.status === "changed" && e.start && Date.parse(e.start) > now);
    if (changed.length) alerts.push({ key: "changed", text: `${changed.length} cours à venir modifié(s) (salle, horaire ou intervenant).`, href: "/ecole?vue=planning", tone: "warn" });
    return <AlertsCard alerts={alerts} />;
  });
}

export async function DeadlinesSection() {
  return guarded("Échéances", slot("deadlines"), async () => {
    const [steps, items] = await Promise.all([projectSteps(), plannerItems()]);
    const now = requestNow();
    const deadlines: Deadline[] = [
      ...(steps?.data ?? []).filter((p) => Date.parse(p.dueAt) >= now).map((p, i) => ({ key: `myges-${i}`, title: p.title, course: p.course, dueAt: p.dueAt, source: "MyGES" as const, kind: "Étape de projet MyGES" })),
      ...items.filter((i) => i.kind === "homework" && isOpen(i) && i.dueAt && Date.parse(i.dueAt) >= now).map((i) => ({ key: i.id, title: i.title, course: i.subject ?? undefined, dueAt: i.dueAt!, source: "DAILY" as const, kind: "Devoir" })),
    ].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
    return <DeadlinesCard deadlines={deadlines} deadlinesAt={steps?.fetchedAt} />;
  });
}

export async function OverdueSection() {
  return guarded("Retards", slot("overdue"), async () => {
    const items = await plannerItems();
    const now = requestNow();
    const overdue = items.filter((i) => i.kind !== "course-note" && isOpen(i) && i.dueAt && Date.parse(i.dueAt) < now).sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!));
    return <OverdueCard overdue={overdue} />;
  });
}

export async function LoadSection() {
  return guarded("Charge", slot("load"), async () => <LoadCard load={workload(await plannerItems(), new Date(`${todayParis()}T12:00:00Z`))} />);
}

export async function ShareSection() {
  return guarded("Répartition du temps", slot("share"), async () => {
    const [agenda, items] = await Promise.all([overviewAgenda(), plannerItems()]);
    const now = requestNow();
    const kinds = new Map(items.map((i) => [i.id, i.kind]));
    return <ShareCard share7={share(agenda.entries, kinds, now - 7 * DAY, now)} share30={share(agenda.entries, kinds, now - 30 * DAY, now)} sync={agenda.myges?.lastSyncAt ?? null} />;
  });
}

export async function NewsSection() {
  return guarded("Actualités", slot("news"), async () => <NewsCard news={await storedData<MygesNews[]>("news")} />);
}

/* ---------- Planning ---------- */

export async function PlanningNowSection() {
  const upcoming = await upcomingAgenda();
  return <NowPanel upcoming={upcoming.entries} />;
}

export async function PlanningCountSection({ date }: { date: string | null }) {
  const agenda = await weekAgenda(mondayOf(date ?? todayParis()));
  return <span className="num">{agenda.entries.length} élément{agenda.entries.length > 1 ? "s" : ""}</span>;
}

export async function PlanningBoardSection({ date }: { date: string | null }) {
  const today = todayParis();
  const monday = mondayOf(date ?? today);
  const agenda = await weekAgenda(monday);
  return (
    <>
      {agenda.error ? <p role="alert" className="well mb-3 px-4 py-3 text-[13.5px] text-bad">Agenda indisponible : {agenda.error}</p> : null}
      <AgendaBoard view="semaine" anchor={monday} today={today} entries={agenda.entries} />
      <div className="mt-4"><Legend entries={agenda.entries} /></div>
    </>
  );
}

/* ---------- Notes, cours, projets, absences ---------- */

export async function NotesSection() {
  return guarded("Notes", "", async () => {
    const [state, grades] = await Promise.all([gradeState(), storedData<MygesGrade[]>("grades")]);
    return <GradesBoard initial={state} mygesFetchedAt={grades?.fetchedAt ?? null} mygesSubjects={grades?.data.length ?? 0} />;
  });
}

export async function CoursesSection() {
  return guarded("Cours", "", async () => {
    const [courses, files] = await Promise.all([storedData<MygesYearCourse[]>("courses"), storedData<CourseFilesPayload>("course-files")]);
    return <CoursesView courses={courses?.data ?? []} files={files?.data.byCourse ?? {}} fetchedAt={courses?.fetchedAt ?? null} />;
  });
}

export async function ProjectsSection() {
  return guarded("Projets", "", async () => {
    const [projects, steps] = await Promise.all([storedData<MygesAnnualProject[]>("annual-projects"), projectSteps()]);
    return <ProjectsView projects={projects} nextSteps={steps} now={requestNow()} />;
  });
}

export async function AbsencesSection() {
  return guarded("Absences", "", async () => <AbsencesView absences={await storedData<MygesAbsence[]>("absences")} />);
}

export async function CourseNotesSection({ focus }: { focus: string | null }) {
  return guarded("Résumés de cours", "", async () => {
    const [blocks, notes] = await Promise.all([recentBlocks(), listCourseNotes()]);
    const recent = new Set(blocks.flatMap((b) => (b.note ? [b.note.id] : [])));
    return <CourseNotes key={focus ?? "liste"} blocks={blocks} older={notes.filter((n) => !recent.has(n.id))} focus={focus} />;
  });
}

export async function ChangesSection() {
  return guarded("Changements", "", async () => {
    const [entries, status] = await Promise.all([courseHistory(), mygesStatus().catch(() => null)]);
    return <ChangesView entries={entries} syncedAt={status?.lastSyncAt ?? null} />;
  });
}
