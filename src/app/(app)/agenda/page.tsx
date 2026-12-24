import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Database, ListChecks } from "lucide-react";
import { AgendaBoard, Legend, NowPanel } from "@/components/sections/agenda/AgendaBoard";
import { MygesBanner } from "@/components/sections/agenda/MygesBanner";
import { MygesSyncWatcher } from "@/components/sections/agenda/MygesSyncWatcher";
import { AGENDA_VIEWS, DATE_RE, MONTHS, type AgendaViewId, mondayOf, parisInstant } from "@/components/sections/agenda/shared";
import { Card, CardHeader, Empty, PageTitle } from "@/components/ui/Card";
import { loadDays } from "@/lib/planner/day";
import { loadAgenda } from "@/lib/planner/load";
import { addDays, formatLongDate, todayParis } from "@/lib/time";

export const metadata = { title: "Agenda" };
export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;

function shiftMonth(date: string, n: number): string {
  const [y, m] = date.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}

/** Période couverte par une vue autour de la date d'ancrage (jours de Paris, fin exclue). */
function rangeOf(view: AgendaViewId, anchor: string): { first: string; days: number; prev: string; next: string; label: string } {
  switch (view) {
    case "semaine": {
      const monday = mondayOf(anchor);
      const sunday = addDays(monday, 6);
      return { first: monday, days: 7, prev: addDays(monday, -7), next: addDays(monday, 7), label: `Semaine du ${Number(monday.slice(8))} ${MONTHS[Number(monday.slice(5, 7)) - 1]} au ${formatLongDate(sunday).replace(/^\S+\s/, "")}` };
    }
    case "mois": {
      const first = `${anchor.slice(0, 7)}-01`;
      const start = mondayOf(first);
      return { first: start, days: 42, prev: shiftMonth(first, -1), next: shiftMonth(first, 1), label: `${MONTHS[Number(anchor.slice(5, 7)) - 1]} ${anchor.slice(0, 4)}` };
    }
    case "annee": {
      const y = Number(anchor.slice(0, 4));
      const first = `${y}-01-01`;
      const days = Math.round((Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 86400_000);
      return { first, days, prev: `${y - 1}-01-01`, next: `${y + 1}-01-01`, label: String(y) };
    }
    case "liste":
      return { first: anchor, days: 30, prev: addDays(anchor, -30), next: addDays(anchor, 30), label: `30 jours à partir du ${formatLongDate(anchor)}` };
    default:
      return { first: anchor, days: 1, prev: addDays(anchor, -1), next: addDays(anchor, 1), label: formatLongDate(anchor) };
  }
}

export default async function AgendaPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const today = todayParis();
  const rawView = typeof params.vue === "string" ? params.vue : "semaine";
  const rawDate = typeof params.date === "string" && DATE_RE.test(params.date) ? params.date : null;
  const known = [...AGENDA_VIEWS.map((v) => v.id), "jour"] as string[];
  let view: AgendaViewId = known.includes(rawView) ? (rawView as AgendaViewId) : "semaine";
  let anchor = rawDate ?? today;
  if (view === "aujourdhui") anchor = rawDate ?? today;
  if (view === "demain") anchor = rawDate ?? addDays(today, 1);
  if (view === "aujourdhui" || view === "demain") view = anchor === today ? "aujourdhui" : anchor === addDays(today, 1) ? "demain" : "jour";

  const range = rangeOf(view, anchor);
  const nowFrom = parisInstant(today);
  // Source commune avec le planning : MyGES, planificateur, briefing et journée par défaut, sans doublon.
  const [agenda, upcoming] = await Promise.all([loadDays(range.first, addDays(range.first, range.days - 1)), loadAgenda(nowFrom, parisInstant(addDays(today, 14)), { sync: false })]);

  const dayView = view === "aujourdhui" || view === "demain" || view === "jour";
  const navView = dayView ? "jour" : view;
  const tabActive = (id: string) => id === view;

  return (
    <div data-tone="planning">
      <PageTitle title="Agenda" subtitle="Cours MyGES, alternance, rendez-vous et tâches, à l'heure de Paris." tone="planning">
        <Link href="/taches" className="pressable inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold"><ListChecks size={14} aria-hidden />Tâches</Link>
        <Link href="/planning" className="pressable inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold"><CalendarDays size={14} aria-hidden />Planning</Link>
      </PageTitle>

      {!agenda.databaseReady ? (
        <Card tone="planning" className="mb-3">
          <Empty icon={<Database size={28} />} title="Base de données à configurer">
            Les cours MyGES et les tâches ont besoin de la base Neon. En attendant, seuls le briefing et la journée par défaut (non confirmée) sont affichés. <Link href="/reglages" className="font-semibold underline underline-offset-2">Ouvrir les réglages</Link>
          </Empty>
        </Card>
      ) : null}
      <>
          {agenda.databaseReady ? <MygesBanner status={agenda.myges} databaseReady={agenda.databaseReady} /> : null}
          {agenda.syncPending && agenda.myges ? <MygesSyncWatcher key={agenda.myges.lastSyncAt ?? "jamais"} lastSyncAt={agenda.myges.lastSyncAt} status={agenda.myges.status} lastError={agenda.myges.lastError} /> : null}
          {agenda.error ? <p role="alert" className="well mb-3 px-4 py-3 text-[13.5px] text-bad">Agenda indisponible : {agenda.error}</p> : null}
          {agenda.rhythmErrors.length ? <p className="well mb-3 px-4 py-3 text-[13px] text-warn">Rythme de la semaine (DAILY_WEEK_RHYTHM) : {agenda.rhythmErrors.join(" ; ")}</p> : null}
          {agenda.football.enabled && agenda.football.error ? <p className="well mb-3 px-4 py-3 text-[13px] text-fg2">Matchs du PSG indisponibles : {agenda.football.error}</p> : null}
          <NowPanel upcoming={upcoming.entries} />

          <Card tone="planning" className="pb-5">
            <CardHeader icon={<CalendarDays size={17} />} title="Agenda" meta={<span className="num">{agenda.entries.length} élément{agenda.entries.length > 1 ? "s" : ""}</span>} />
            <div className="px-4 pt-3 md:px-5">
              <nav aria-label="Vues de l'agenda" className="scroll-x no-scrollbar -mx-1 flex gap-1.5 px-1">
                {AGENDA_VIEWS.map((v) => (
                  <Link
                    key={v.id}
                    href={`/agenda?vue=${v.id}`}
                    aria-current={tabActive(v.id) ? "page" : undefined}
                    className={`pressable flex-none rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold ${tabActive(v.id) ? "" : "bg-fill2 text-fg2"}`}
                    style={tabActive(v.id) ? { background: "var(--tone)", color: "#fff" } : undefined}
                  >
                    {v.label}
                  </Link>
                ))}
              </nav>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="title text-[17px] first-letter:uppercase">{range.label}</h2>
                <div className="flex items-center gap-1.5">
                  <Link href={`/agenda?vue=${navView}&date=${range.prev}`} aria-label="Période précédente" className="pressable grid size-9 place-items-center rounded-full bg-fill2"><ChevronLeft size={17} /></Link>
                  <Link href={`/agenda?vue=${dayView ? "aujourdhui" : view}`} className="pressable rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold">Aujourd&apos;hui</Link>
                  <Link href={`/agenda?vue=${navView}&date=${range.next}`} aria-label="Période suivante" className="pressable grid size-9 place-items-center rounded-full bg-fill2"><ChevronRight size={17} /></Link>
                </div>
              </div>
              <div className="mt-2"><Legend entries={agenda.entries} /></div>
              <div className="mt-4">
                <AgendaBoard view={view} anchor={view === "mois" ? `${anchor.slice(0, 7)}-01` : anchor} today={today} entries={agenda.entries} />
              </div>
              {view === "semaine" ? <p className="mt-3 hidden text-[12.5px] text-fg3 lg:block">Grille de 8 h à 21 h. Les éléments sans horaire, sur plusieurs jours ou hors de cette plage apparaissent dans la ligne « Journée ».</p> : null}
            </div>
          </Card>
      </>
    </div>
  );
}
