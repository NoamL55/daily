import Link from "next/link";
import { CalendarDays, CalendarRange, CalendarX2, Info, ListChecks } from "lucide-react";
import { MygesSyncWatcher } from "@/components/sections/agenda/MygesSyncWatcher";
import { parisInstant, toScheduleEvents } from "@/components/sections/agenda/shared";
import { ScheduleTimeline } from "@/components/sections/Schedule";
import { Card, CardHeader, Chip, Empty, PageTitle, Stat } from "@/components/ui/Card";
import { FreshnessChip } from "@/components/ui/Meta";
import { loadBriefing } from "@/lib/briefings";
import { withEdition } from "@/lib/nav";
import { pageEdition, type PageSearch } from "@/lib/page";
import { CATEGORY_META, STATUS_LABEL, eventDuration, sortEvents } from "@/lib/schedule";
import { defaultDaySchedule, mergeDayDefaults } from "@/lib/habitual";
import type { DayType } from "@/lib/planner/daytype";
import { loadDayTypes } from "@/lib/planner/days";
import { loadAgenda, type AgendaLoad } from "@/lib/planner/load";
import type { ScheduleEvent } from "@/lib/schema/briefing";
import { addDays, formatDuration, formatLongDate, formatTime, weekdayOf } from "@/lib/time";

export const metadata = { title: "Planning" };

type DayView = { date: string; events: ScheduleEvent[]; origin: "agenda" | "edition" | "habitual"; hasEdition: boolean; day?: DayType };

/** Planning d'un jour de la semaine : celui de son édition si elle existe, sinon le planning habituel (non confirmé). */
async function loadDay(date: string, editions: string[], day: DayType | undefined): Promise<DayView> {
  let hasEdition = false;
  if (editions.includes(date)) {
    try {
      const outcome = await loadBriefing(date);
      if (outcome?.ok && outcome.value.briefing.status !== "draft") {
        hasEdition = true;
        const schedule = outcome.value.briefing.schedule;
        if (schedule.length) return { date, events: sortEvents(mergeDayDefaults(schedule, day ? defaultDaySchedule(day) : [])), origin: "edition", hasEdition, day };
      }
    } catch {
      // Stockage indisponible pour ce jour : on retombe sur le planning habituel, marqué non confirmé.
    }
  }
  return { date, events: sortEvents(day ? defaultDaySchedule(day) : []), origin: "habitual", hasEdition, day };
}

const DAY_STYLE: Record<DayType["kind"], { label: string; color: string }> = {
  holiday: { label: "Férié", color: "#e8b84a" },
  leave: { label: "Congé", color: "#2fd08f" },
  school: { label: "École", color: "#a56bff" },
  work: { label: "Travail", color: "#4c8dff" },
  rest: { label: "Repos", color: "#94a3b8" },
};

/** Type de la journée selon la règle du planning (férié, congé, école, travail, repos). */
function DayBadge({ day }: { day: DayType }) {
  const style = DAY_STYLE[day.kind];
  return (
    <Chip color={style.color} title={[day.label, ...day.reasons, day.conflict].filter(Boolean).join(" · ")}>
      {day.kind === "holiday" || day.kind === "leave" ? day.label : style.label}
      {day.conflict ? " ⚠" : ""}
    </Chip>
  );
}

const weekdayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "UTC" });
const dayNumber = (date: string) => Number(date.slice(8, 10));
const weekdayShort = (date: string) => weekdayFmt.format(new Date(`${date}T12:00:00Z`)).replace(".", "");

export default async function Page({ searchParams }: { searchParams: PageSearch }) {
  const { edition, briefing, archiveDate } = await pageEdition(searchParams);
  const date = briefing?.date ?? archiveDate ?? edition.today;
  const isToday = date === edition.today;

  const monday = addDays(date, -((weekdayOf(date) + 6) % 7));
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  // Agenda (cours MyGES + éléments manuels) quand la base est prête ; sinon briefing, puis planning habituel.
  const agenda: AgendaLoad = await loadAgenda(parisInstant(monday), parisInstant(addDays(monday, 7)));
  const agendaDay = (d: string) => (agenda.databaseReady && !agenda.error ? sortEvents(toScheduleEvents(agenda.entries, d)) : []);
  // Règle du planning : férié, puis congé, puis école (MyGES ou calendrier d'alternance), puis travail, sinon repos.
  const dayTypes = await loadDayTypes(monday, addDays(monday, 6));
  const withDefaults = (d: string, events: ScheduleEvent[]) => {
    const day = dayTypes.get(d);
    const hasCourses = agenda.entries.some((e) => e.source === "myges" && e.start && e.start.slice(0, 10) === d && e.status !== "cancelled");
    return day ? sortEvents(mergeDayDefaults(events, defaultDaySchedule(day, hasCourses))) : events;
  };

  const dayAgenda = agendaDay(date);
  const fromAgenda = dayAgenda.length > 0;
  const fromBriefing = !fromAgenda && Boolean(briefing && briefing.schedule.length);
  const events = withDefaults(date, fromAgenda ? dayAgenda : fromBriefing && briefing ? briefing.schedule : []);
  const today = dayTypes.get(date);
  const confirmedSource = fromAgenda || fromBriefing;

  const week = await Promise.all(
    weekDates.map((d) => {
      if (d === date) return Promise.resolve<DayView>({ date: d, events, origin: fromAgenda ? "agenda" : fromBriefing ? "edition" : "habitual", hasEdition: Boolean(briefing), day: today });
      const fromDb = agendaDay(d);
      if (fromDb.length) return Promise.resolve<DayView>({ date: d, events: withDefaults(d, fromDb), origin: "agenda", hasEdition: edition.editions.includes(d), day: dayTypes.get(d) });
      return loadDay(d, edition.editions, dayTypes.get(d));
    }),
  );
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
        {!isToday ? <Chip color="var(--warn)">{archiveDate ? "Édition archivée" : "Dernière édition disponible"}</Chip> : null}
        {fromAgenda ? <Chip color="var(--ok)">{mygesSync ? `MyGES, synchronisé à ${formatTime(mygesSync)}` : "Agenda DAILY"}</Chip> : <FreshnessChip checkedAt={briefing?.freshness.schedule} />}
        <Link href="/agenda" className="pressable inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold"><CalendarRange size={14} aria-hidden />Agenda</Link>
        <Link href="/taches" className="pressable inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold"><ListChecks size={14} aria-hidden />Tâches</Link>
      </PageTitle>

      {today ? (
        <div className="well mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-[13.5px]">
          <DayBadge day={today} />
          <span className="text-fg2">{today.reasons.join(" · ")}</span>
          {today.conflict ? <span className="w-full text-warn">{today.conflict}</span> : null}
          <Link href="/taches" className="ml-auto text-[12.5px] font-semibold underline underline-offset-2">Poser un congé ou une période d&apos;école</Link>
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

      <div className="grid gap-3 xl:grid-cols-12">
        <Card tone="planning" className="xl:col-span-8" index={0}>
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

          <Card tone="planning" index={2}>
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

        <Card tone="planning" className="xl:col-span-12" index={3} label="Semaine">
          <CardHeader icon={<CalendarDays size={17} />} title="Semaine" meta={<span>du {dayNumber(weekDates[0])} au {formatLongDate(weekDates[6]).replace(/^\S+\s/, "")}</span>} />
          <ol className="scroll-x no-scrollbar flex gap-2 p-4 md:p-5 lg:grid lg:grid-cols-7 lg:overflow-visible">
            {week.map((day) => {
              const selected = day.date === date;
              const href = day.date === edition.today ? "/planning" : day.hasEdition ? withEdition("/planning", day.date) : day.origin === "agenda" ? `/agenda?vue=jour&date=${day.date}` : null;
              const head = (
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[13px] capitalize text-fg2">{weekdayShort(day.date)}</span>
                  <span className={`num text-[22px] font-semibold tracking-tight ${selected ? "" : "text-fg2"}`}>{dayNumber(day.date)}</span>
                </div>
              );
              return (
                <li
                  key={day.date}
                  aria-current={selected ? "date" : undefined}
                  className="well flex w-[156px] flex-none flex-col gap-2 p-3 lg:w-auto lg:min-w-0"
                  style={selected ? { background: "color-mix(in srgb, var(--tone) 20%, transparent)", boxShadow: "inset 0 0 0 1.5px color-mix(in srgb, var(--tone) 70%, transparent)" } : undefined}
                >
                  {href && !selected ? <Link href={href} className="pressable rounded-lg" aria-label={`Ouvrir le planning du ${formatLongDate(day.date)}`}>{head}</Link> : head}
                  {day.date === edition.today ? <span className="text-[11.5px] font-semibold" style={{ color: "var(--tone)" }}>Aujourd&apos;hui</span> : null}
                  {day.day ? <DayBadge day={day.day} /> : null}
                  {day.events.length ? (
                    <ul className="space-y-1.5">
                      {day.events.map((event) => (
                        <li key={event.id} className="rounded-lg px-2 py-1.5 text-[12.5px] leading-snug" style={{ background: `color-mix(in srgb, ${CATEGORY_META[event.category].color} 15%, transparent)`, borderLeft: `3px solid ${CATEGORY_META[event.category].color}` }}>
                          <div className={`font-semibold ${event.status === "cancelled" ? "line-through" : ""}`}>{event.title}</div>
                          <div className="num text-fg2">{event.start ? `${event.start}${event.end ? ` – ${event.end}` : ""}` : "Horaire inconnu"}</div>
                          {event.status !== "confirmed" && day.origin !== "habitual" ? <div className="text-[11.5px]" style={{ color: event.status === "cancelled" ? "var(--bad)" : "var(--warn)" }}>{STATUS_LABEL[event.status]}</div> : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[12.5px] text-fg3">Aucun événement connu</p>
                  )}
                  {day.origin === "habitual" ? <p className="mt-auto text-[11.5px] text-warn">Habituel, non confirmé</p> : day.origin === "agenda" ? <p className="mt-auto text-[11.5px] text-fg3">Agenda</p> : null}
                </li>
              );
            })}
          </ol>
          <p className="px-5 pb-4 text-[12.5px] text-fg3">Chaque jour vient de l&apos;agenda (cours MyGES et éléments manuels) s&apos;il contient des événements, sinon du briefing publié, sinon du planning habituel, jamais présenté comme confirmé.</p>
        </Card>
      </div>
    </div>
  );
}
