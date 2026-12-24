import Link from "next/link";
import { AlarmClock, CalendarClock, GraduationCap, Hourglass, ListChecks, Megaphone, PieChart, TriangleAlert } from "lucide-react";
import { parisDate } from "@/components/sections/agenda/shared";
import { Card, CardHeader, Chip, Empty, Stat } from "@/components/ui/Card";
import { Countdown } from "@/components/ui/Live";
import type { GradeBook } from "@/lib/grades/compute";
import type { MygesNews } from "@/lib/myges/client";
import { NEWS_MAX_AGE_DAYS, prepareNews } from "@/lib/myges/news";
import { serviceState } from "@/lib/data-state";
import { DataStateBadge } from "@/components/ui/DataStateBadge";
import type { AgendaEntry } from "@/lib/planner/agenda";
import type { PlannerItem } from "@/lib/planner/schema";
import { formatDateTime, formatDay, formatDuration, formatShortDate, formatTime } from "@/lib/time";
import { SourceLine, avgColor, fmtAvg } from "./shared";

export type Deadline = { key: string; title: string; course?: string; dueAt: string; source: "MyGES" | "DAILY"; kind: string };
export type Alert = { key: string; text: string; href?: string; tone: "bad" | "warn" };
export type Share = { school: number; work: number; projects: number };

function ShareBars({ title, data }: { title: string; data: Share }) {
  const total = data.school + data.work + data.projects;
  const rows = [
    { label: "École", minutes: data.school, color: "#a56bff" },
    { label: "Alternance", minutes: data.work, color: "#4c8dff" },
    { label: "Projets personnels", minutes: data.projects, color: "#94a3b8" },
  ];
  return (
    <div className="well p-3.5">
      <div className="flex items-baseline justify-between"><span className="title text-[14px]">{title}</span><span className="num text-[12.5px] text-fg3">{total ? formatDuration(total) : "aucune durée"}</span></div>
      {total ? (
        <>
          <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-fill2" role="img" aria-label={rows.map((r) => `${r.label} ${Math.round((r.minutes / total) * 100)} %`).join(", ")}>
            {rows.map((r) => (r.minutes ? <span key={r.label} style={{ width: `${(r.minutes / total) * 100}%`, background: r.color }} /> : null))}
          </div>
          <ul className="mt-2 space-y-0.5 text-[12.5px]">
            {rows.map((r) => (
              <li key={r.label} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: r.color }} aria-hidden />{r.label}</span>
                <span className="num text-fg2">{formatDuration(r.minutes)} · {Math.round((r.minutes / total) * 100)} %</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-1.5 text-[12.5px] text-fg3">Aucune entrée d&apos;agenda avec un début et une fin sur cette période.</p>
      )}
    </div>
  );
}

/** Emplacements de la vue d'ensemble : mêmes classes pour la carte et son squelette (aucun décalage). */
export const OVERVIEW_SLOTS = {
  next: "min-h-[300px] xl:col-span-4",
  averages: "min-h-[300px] xl:col-span-4",
  alerts: "min-h-[300px] xl:col-span-4",
  deadlines: "min-h-[280px] xl:col-span-6",
  overdue: "min-h-[280px] xl:col-span-6",
  load: "min-h-[300px] md:col-span-2 xl:col-span-4",
  share: "min-h-[300px] md:col-span-2 xl:col-span-8",
  news: "min-h-[240px] md:col-span-2 xl:col-span-12",
} as const;
export type OverviewSlot = keyof typeof OVERVIEW_SLOTS;

export function OverviewGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-12">{children}</div>;
}

export function NextCourseCard({ currentCourse, nextCourse, sync }: { currentCourse: AgendaEntry | null; nextCourse: AgendaEntry | null; sync: string | null }) {
  const c = currentCourse ?? nextCourse;
  return (
    <Card tone="planning" tinted className={`pb-4 ${OVERVIEW_SLOTS.next}`} index={0}>
      <CardHeader icon={<AlarmClock size={17} />} title={currentCourse ? "Cours en cours" : "Prochain cours"} />
      {c ? (
        <div className="px-5 pt-3">
          <div className="title text-[19px]">{c.title}</div>
          <div className="mt-1 text-[13.5px] text-fg2">{formatDateTime(c.start)}{c.end ? ` – ${formatTime(c.end)}` : ""}{c.location ? ` · ${c.location}` : ""}{c.campus ? ` · ${c.campus}` : ""}</div>
          {c.teacher ? <div className="text-[13px] text-fg3">{c.teacher}</div> : null}
          {c.status === "changed" ? <div className="mt-1"><Chip color="var(--warn)">Modifié</Chip></div> : null}
          <div className="mt-3 text-[12.5px] text-fg3">{currentCourse ? "Fin dans" : "Commence dans"}</div>
          <Countdown to={currentCourse ? currentCourse.end! : c.start!} className="display text-[34px]" />
        </div>
      ) : (
        <Empty icon={<AlarmClock size={24} />} title="Aucun cours à venir" className="!py-6">Aucun cours MyGES connu dans les 15 prochains jours.</Empty>
      )}
      <SourceLine source="MyGES" at={sync} />
    </Card>
  );
}

export function AveragesCard({ book }: { book: GradeBook }) {
  return (
    <Card tone="planning" className={`pb-4 ${OVERVIEW_SLOTS.averages}`} index={1}>
      <CardHeader icon={<GraduationCap size={17} />} title="Moyennes" href="/ecole?vue=notes" />
      <div className="grid grid-cols-2 gap-2 px-4 pt-3">
        <Stat label="Moyenne générale" value={<span style={{ color: avgColor(book.general.average) }}>{fmtAvg(book.general.average)}</span>} hint={book.general.counted ? `${book.general.counted} matière${book.general.counted > 1 ? "s" : ""} notée${book.general.counted > 1 ? "s" : ""}` : "aucune note"} />
        <Stat label="ECTS estimés" value={book.ects.total ? `${book.ects.validated}/${book.ects.total}` : "—"} hint={book.ects.failed ? `${book.ects.failed} en danger` : book.ects.pending ? `${book.ects.pending} en attente` : undefined} />
        {book.trimesters.map((t) => (
          <Stat key={t.trimester} label={`Trimestre ${t.trimester}`} value={<span style={{ color: avgColor(t.aggregate.average) }}>{fmtAvg(t.aggregate.average)}</span>} hint={t.ects.total ? `${t.ects.validated}/${t.ects.total} ECTS` : undefined} />
        ))}
      </div>
      <p className="px-5 pt-2 text-[12px] text-fg3">Calculées par DAILY à partir de ton carnet (pondération et blocs réglables dans Notes).</p>
    </Card>
  );
}

export function AlertsCard({ alerts }: { alerts: Alert[] }) {
  return (
    <Card tone="planning" className={`pb-4 ${OVERVIEW_SLOTS.alerts}`} index={2}>
      <CardHeader icon={<TriangleAlert size={17} />} title="Alertes" meta={alerts.length ? <Chip color="var(--warn)">{alerts.length}</Chip> : null} />
      {alerts.length ? (
        <ul className="space-y-1.5 px-4 pt-3">
          {alerts.slice(0, 6).map((a) => (
            <li key={a.key}>
              {a.href ? (
                <Link href={a.href} className={`pressable well block px-3.5 py-2.5 text-[13.5px] ${a.tone === "bad" ? "text-bad" : ""}`}>{a.text}</Link>
              ) : (
                <p className={`well px-3.5 py-2.5 text-[13.5px] ${a.tone === "bad" ? "text-bad" : ""}`}>{a.text}</p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon={<TriangleAlert size={24} />} title="Rien à signaler" className="!py-6">Aucune matière sous 10, aucun coefficient manquant, synchronisation à jour.</Empty>
      )}
    </Card>
  );
}

export function DeadlinesCard({ deadlines, deadlinesAt }: { deadlines: Deadline[]; deadlinesAt?: string | null }) {
  return (
    <Card tone="planning" className={`pb-4 ${OVERVIEW_SLOTS.deadlines}`} index={3}>
      <CardHeader icon={<CalendarClock size={17} />} title="Prochaines échéances" meta={deadlines.length ? <span className="num">{deadlines.length}</span> : null} />
      {deadlines.length ? (
        <ul className="space-y-1.5 px-4 pt-3">
          {deadlines.slice(0, 6).map((d) => (
            <li key={d.key} className="well flex items-start justify-between gap-3 px-3.5 py-2.5">
              <span className="min-w-0"><span className="block min-w-0 break-words font-semibold">{d.title}</span><span className="block min-w-0 break-words text-[12.5px] text-fg2">{d.course ? `${d.course} · ` : ""}{d.kind}</span></span>
              <span className="flex-none text-right text-[12.5px]"><span className="block">{formatShortDate(parisDate(d.dueAt))}</span><Countdown to={d.dueAt} compact className="text-fg3" /></span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon={<CalendarClock size={24} />} title="Aucune échéance" className="!py-6">Ni étape de projet MyGES ni devoir à rendre.</Empty>
      )}
      <SourceLine source="projets MyGES et devoirs DAILY" at={deadlinesAt} />
    </Card>
  );
}

export function OverdueCard({ overdue }: { overdue: PlannerItem[] }) {
  return (
    <Card tone="planning" className={`pb-4 ${OVERVIEW_SLOTS.overdue}`} index={4}>
      <CardHeader icon={<ListChecks size={17} />} title="En retard" meta={overdue.length ? <Chip color="var(--bad)">{overdue.length}</Chip> : null} />
      {overdue.length ? (
        <ul className="space-y-1.5 px-4 pt-3">
          {overdue.slice(0, 6).map((i) => (
            <li key={i.id}>
              <Link href="/taches" className="pressable well block px-3.5 py-2.5">
                <span className="block min-w-0 break-words font-semibold">{i.title}</span>
                <span className="block text-[12.5px] text-bad">Échéance dépassée : {formatDateTime(i.dueAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon={<ListChecks size={24} />} title="Rien en retard" className="!py-6">Toutes les échéances passées sont traitées.</Empty>
      )}
      <SourceLine source="tâches DAILY" />
    </Card>
  );
}

export function LoadCard({ load }: { load: Array<{ date: string; minutes: number; count: number }> }) {
  const maxLoad = Math.max(1, ...load.map((d) => d.minutes));
  return (
    <Card tone="planning" className={`pb-4 ${OVERVIEW_SLOTS.load}`} index={5}>
      <CardHeader icon={<Hourglass size={17} />} title="Charge des 7 prochains jours" />
      {load.some((d) => d.count) ? (
        <ul className="space-y-1.5 px-4 pt-3">
          {load.map((d) => (
            <li key={d.date} className="grid grid-cols-[64px_1fr_auto] items-center gap-2 text-[12.5px]">
              <span className="inline-block first-letter:uppercase text-fg2">{formatShortDate(d.date)}</span>
              <span className="h-2 overflow-hidden rounded-full bg-fill2"><span className="block h-full rounded-full" style={{ width: `${(d.minutes / maxLoad) * 100}%`, background: "var(--tone)" }} /></span>
              <span className="num text-fg2">{d.count ? `${d.count} · ${d.minutes ? formatDuration(d.minutes) : "durée non estimée"}` : "—"}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon={<Hourglass size={24} />} title="Aucune échéance cette semaine" className="!py-6">La charge se calcule à partir des durées estimées des tâches à rendre.</Empty>
      )}
      <SourceLine source="durées estimées des tâches DAILY" />
    </Card>
  );
}

export function ShareCard({ share7, share30, sync }: { share7: Share; share30: Share; sync: string | null }) {
  return (
    <Card tone="planning" className={`pb-4 ${OVERVIEW_SLOTS.share}`} index={6}>
      <CardHeader icon={<PieChart size={17} />} title="Répartition du temps" />
      <div className="grid gap-2 px-4 pt-3 sm:grid-cols-2">
        <ShareBars title="7 derniers jours" data={share7} />
        <ShareBars title="30 derniers jours" data={share30} />
      </div>
      <p className="px-5 pt-2 text-[12px] text-fg3">Durées réelles des entrées d&apos;agenda passées (cours annulés exclus).</p>
      <SourceLine source="agenda (MyGES et DAILY)" at={sync} />
    </Card>
  );
}

function NewsItemRow({ n }: { n: MygesNews }) {
  return (
    <li className="well px-3.5 py-2.5">
      <div className="flex items-baseline justify-between gap-2"><span className="font-semibold">{n.title}</span><span className="flex-none text-[12px] text-fg3">{formatDay(n.date)}</span></div>
      {n.text ? <p className="mt-0.5 whitespace-pre-line text-[13px] text-fg2">{n.text}</p> : null}
    </li>
  );
}

export function NewsCard({ news }: { news: { data: MygesNews[]; fetchedAt: string } | null }) {
  // Entités décodées, plus récentes d'abord ; au-delà de 60 jours, repliées sous « Données anciennes ».
  const { recent, old } = prepareNews(news?.data ?? []);
  const state = news ? serviceState({ lastSuccessAt: news.fetchedAt, maxAgeMinutes: 48 * 60 }) : "unverified";
  return (
    <Card tone="planning" className={`pb-4 ${OVERVIEW_SLOTS.news}`} index={7}>
      <CardHeader icon={<Megaphone size={17} />} title="Actualités de l'école" meta={<DataStateBadge state={state} checkedAt={news?.fetchedAt} source="MyGES" showTime={false} />} />
      {recent.length ? (
        <ul className="grid gap-2 px-4 pt-3 md:grid-cols-2">
          {recent.slice(0, 6).map((n) => <NewsItemRow key={n.id} n={n} />)}
        </ul>
      ) : news ? (
        <Empty icon={<Megaphone size={24} />} title="Aucune actualité récente" className="!py-6">MyGES ne publie aucune actualité de moins de {NEWS_MAX_AGE_DAYS} jours.</Empty>
      ) : (
        <Empty icon={<Megaphone size={24} />} title="Actualités non vérifiées" className="!py-6">Aucune synchronisation MyGES réussie : les actualités ne sont pas encore connues.</Empty>
      )}
      {old.length ? (
        <details className="group mx-4 mt-2">
          <summary className="pressable flex cursor-pointer list-none items-center gap-2 rounded-lg px-1 py-1.5 text-[12.5px] text-fg3 [&::-webkit-details-marker]:hidden">
            <DataStateBadge state="stale" showTime={false} />
            <span>{old.length} actualité{old.length > 1 ? "s" : ""} de plus de {NEWS_MAX_AGE_DAYS} jours</span>
          </summary>
          <ul className="grid gap-2 pt-2 md:grid-cols-2">
            {old.slice(0, 6).map((n) => <NewsItemRow key={n.id} n={n} />)}
          </ul>
        </details>
      ) : null}
      <SourceLine source="MyGES" at={news?.fetchedAt} />
    </Card>
  );
}
