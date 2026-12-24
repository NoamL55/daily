import Link from "next/link";
import { CalendarDays, CalendarRange, CalendarX2, Info, ListChecks } from "lucide-react";
import { MygesSyncWatcher } from "@/components/sections/agenda/MygesSyncWatcher";
import { PlanningWeeks } from "@/components/sections/agenda/PlanningWeeks";
import { entriesToSchedule } from "@/components/sections/agenda/shared";
import { ScheduleTimeline } from "@/components/sections/Schedule";
import { Card, CardHeader, Chip, Empty, PageTitle, Stat } from "@/components/ui/Card";
import { DataStateBadge } from "@/components/ui/DataStateBadge";
import { briefingSectionState } from "@/lib/data-state";
import { pageEdition, type PageSearch } from "@/lib/page";
import { CATEGORY_META, eventDuration, sortEvents } from "@/lib/schedule";
import type { DayType } from "@/lib/planner/daytype";
import { loadDays, type DayPlan } from "@/lib/planner/day";
import type { ScheduleEvent } from "@/lib/schema/briefing";
import { addDays, formatDuration, formatLongDate, formatTime, weekdayOf } from "@/lib/time";

export const metadata = { title: "Planning" };

type DayView = { date: string; events: ScheduleEvent[]; origin: DayPlan["origin"]; hasEdition: boolean; day?: DayType };

/** Frise d'un jour : exactement les entrées de la source commune (loadDays), converties au format du planning. */
const toView = (plan: DayPlan): DayView => ({ date: plan.date, events: sortEvents(entriesToSchedule(plan.entries, plan.date)), origin: plan.origin, hasEdition: plan.hasEdition, day: plan.day });

const DAY_STYLE: Record<DayType["kind"], { label: string; color: string }> = {
  holiday: { label: "Férié", color: "#e8b84a" },
  leave: { label: "Congé", color: "#2fd08f" },
  school: { label: "École", color: "#a56bff" },
  work: { label: "Travail", color: "#4c8dff" },
  vacation: { label: "Vacances scolaires", color: "#e8b84a" },
  rest: { label: "Repos", color: "#94a3b8" },
};

const dayNote = (day: DayType) => ({
  color: DAY_STYLE[day.kind].color,
  label: `${day.kind === "holiday" || day.kind === "leave" || day.kind === "vacation" ? day.label : DAY_STYLE[day.kind].label}${day.presumed && day.kind === "school" ? " (présumée)" : ""}${day.conflict ? " ⚠" : ""}`,
  title: [day.label, ...day.reasons, day.conflict].filter(Boolean).join(" · "),
});

/** Type de la journée selon la règle du planning (férié, congé, école, travail, vacances, repos). */
function DayBadge({ day }: { day: DayType }) {
  const note = dayNote(day);
  return <Chip color={note.color} title={note.title}>{note.label}</Chip>;
}


export default async function Page({ searchParams }: { searchParams: PageSearch }) {
  const { edition, briefing, archiveDate } = await pageEdition(searchParams);
  // Sans date demandée, toujours aujourd'hui : avant 8 h, la dernière édition est celle de la veille.
  const date = archiveDate ?? edition.today;
  const dayBriefing = briefing?.date === date ? briefing : null;
  const isToday = date === edition.today;

  const monday = addDays(date, -((weekdayOf(date) + 6) % 7));
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  // Source commune (cours MyGES, planificateur, briefing, journée par défaut) : la même que l'agenda.
  // Toutes les semaines connues de MyGES sont chargées : la copie hors connexion les contient toutes.
  const thisMonday = addDays(edition.today, -((weekdayOf(edition.today) + 6) % 7));
  const first = monday < addDays(thisMonday, -7) ? monday : addDays(thisMonday, -7);
  const lastMonday = monday > addDays(thisMonday, 7 * 8) ? monday : addDays(thisMonday, 7 * 8);
  const agenda = await loadDays(isToday ? first : monday, addDays(isToday ? lastMonday : monday, 6));
  const week = agenda.days.filter((d) => weekDates.includes(d.date)).map(toView);
  const notes = Object.fromEntries(agenda.days.map((d) => [d.date, dayNote(d.day)]));
  const current = week.find((d) => d.date === date)!;
  const events = current.events;
  const today = current.day;
  const fromAgenda = current.origin === "agenda";
  const fromBriefing = current.origin === "edition";
  const confirmedSource = fromAgenda || fromBriefing;
  const mygesSync = agenda.myges?.lastSyncAt ?? null;

  const active = events.filter((e) => e.status !== "cancelled");
  const totalMinutes = active.reduce((sum, e) => sum + (eventDuration(e) ?? 0), 0);
  const starts = active.map((e) => e.start).filter((v): v is string => Boolean(v)).sort();
  const ends = active.map((e) => e.end).filter((v): v is string => Boolean(v)).sort();
  const unconfirmed = events.filter((e) => e.status === "assumed" || e.status === "tentative").length;
  const usedCategories = new Set(week.flatMap((d) => d.events.map((e) => e.category)));

  return (
    <div data-tone="planning">
      <PageTitle title="Planning" subtitle={`Journée du ${formatLongDate(date)}`} tone="planning">
        {!isToday ? <Chip color="var(--warn)">Édition archivée</Chip> : null}
        {fromAgenda ? <Chip color="var(--ok)">{mygesSync ? `MyGES, synchronisé à ${formatTime(mygesSync)}` : "Agenda DAILY"}</Chip> : <DataStateBadge {...briefingSectionState(dayBriefing, "schedule", { present: Boolean(dayBriefing?.schedule.length) })} />}
        <Link href="/agenda" className="pressable inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold"><CalendarRange size={14} aria-hidden />Agenda</Link>
        <Link href="/taches" className="pressable inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold"><ListChecks size={14} aria-hidden />Tâches</Link>
      </PageTitle>

      {today ? (
        <div className="well mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-[13.5px]">
          <DayBadge day={today} />
          <span className="text-fg2">{today.reasons.join(" · ")}</span>
          {today.conflict ? <span className="w-full text-warn">{today.conflict}</span> : null}
          <Link href="/taches" className="ml-auto text-[12.5px] font-semibold underline underline-offset-2">Poser un congé, une période d&apos;école ou de travail, des vacances</Link>
        </div>
      ) : null}

      {agenda.syncPending && agenda.myges ? <MygesSyncWatcher key={agenda.myges.lastSyncAt ?? "jamais"} lastSyncAt={agenda.myges.lastSyncAt} status={agenda.myges.status} lastError={agenda.myges.lastError} /> : null}

      {!agenda.databaseReady ? (
        <p className="well mb-3 px-4 py-3 text-[13px] text-fg2">Base de données à configurer : l&apos;agenda (cours MyGES et éléments manuels) n&apos;alimente pas encore ce planning. <Link href="/reglages" className="font-semibold underline underline-offset-2">Réglages</Link></p>
      ) : agenda.error ? (
        <p role="alert" className="well mb-3 px-4 py-3 text-[13px] text-warn">Agenda indisponible ({agenda.error}) : retour au briefing.</p>
      ) : null}

      {!briefing && !fromAgenda ? (
        <Card tone="planning" className="mb-3">
          <Empty icon={<CalendarX2 size={26} />} title="Aucun briefing publié">
            {archiveDate ? "Aucune édition n'existe pour cette date." : "Le planning du jour n'a pas encore été publié."} Seul le planning habituel est affiché ci-dessous, sans confirmation.
          </Empty>
        </Card>
      ) : null}

      <PlanningWeeks entries={agenda.entries} notes={notes} first={isToday ? first : monday} last={isToday ? lastMonday : monday} date={date} today={edition.today} syncedAt={mygesSync} />

      <div className="mt-3 grid gap-3 xl:grid-cols-12">
        {/* Sur téléphone, la semaine ouvre déjà ce jour : la frise ferait doublon. */}
        <Card tone="planning" className={`xl:col-span-8 ${confirmedSource ? "max-md:hidden" : ""}`} index={0}>
          <CardHeader icon={<CalendarDays size={17} />} title="Frise de la journée" meta={<span className="num">{events.length} événement{events.length > 1 ? "s" : ""}</span>} />
          <div className="p-4 md:p-5">
            {!confirmedSource ? (
              <div className="well mb-4 flex items-start gap-2.5 px-4 py-3 text-[13.5px]" role="note" style={{ boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--warn) 45%, transparent)" }}>
                <Info size={16} className="mt-0.5 flex-none text-warn" aria-hidden />
                <span><strong className="font-semibold">Planning habituel, non confirmé.</strong> Ni l&apos;agenda ni le briefing ne fournissent d&apos;événement pour ce jour : les horaires affichés sont ceux d&apos;une semaine type et n&apos;ont pas été vérifiés.</span>
              </div>
            ) : null}
            {events.length ? (
              <ScheduleTimeline events={events} date={date} isToday={isToday} />
            ) : (
              <Empty icon={<CalendarDays size={26} />} title="Aucun événement connu">Rien n&apos;est prévu au planning habituel pour ce jour.</Empty>
            )}
          </div>
        </Card>

        <div className="grid content-start gap-3 sm:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
          <Card tone="planning" tinted index={1}>
            <div className="p-5">
              <div className="text-[13px] text-fg2">Temps planifié</div>
              <div className="display num mt-1 text-[52px]">{totalMinutes ? formatDuration(totalMinutes) : "—"}</div>
              <p className="mt-1 text-[13px] text-fg3">{totalMinutes ? (confirmedSource ? `Somme des événements dont le début et la fin sont connus${fromAgenda ? " (agenda)" : " (briefing)"}.` : "D'après le planning habituel, non confirmé.") : "Durée inconnue : horaires non communiqués."}</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Stat label="Premier début" value={starts[0] ?? "—"} hint={starts[0] ? undefined : "Horaire inconnu"} />
                <Stat label="Dernière fin" value={ends[ends.length - 1] ?? "—"} hint={ends.length ? undefined : "Horaire inconnu"} />
              </div>
              {unconfirmed ? <p className="mt-3 text-[13px] text-warn">{unconfirmed} événement{unconfirmed > 1 ? "s" : ""} à confirmer</p> : null}
            </div>
          </Card>

          <Card tone="planning" index={2} className="max-md:hidden">
            <CardHeader title="Légende" />
            <ul className="grid grid-cols-2 gap-x-3 gap-y-2 p-5 pt-3 text-[13.5px]">
              {(Object.keys(CATEGORY_META) as Array<ScheduleEvent["category"]>).map((key) => (
                <li key={key} className={`flex items-center gap-2 ${usedCategories.has(key) ? "" : "text-fg3"}`}>
                  <span className="size-2.5 flex-none rounded-full" style={{ background: CATEGORY_META[key].color }} aria-hidden />
                  {CATEGORY_META[key].label}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
