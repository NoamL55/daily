"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { Chip, Empty } from "@/components/ui/Card";
import { Countdown, useNow } from "@/components/ui/Live";
import { CATEGORY_STYLE, colorOf, type AgendaEntry } from "@/lib/planner/agenda";
import { campusLegend } from "@/lib/planner/campus";
import { addDays, formatLongDate } from "@/lib/time";
import { EntryCard, EntryDialog, entryTime } from "./EntryCard";
import { MONTHS, WEEKDAYS_SHORT, daysBetween, entryOnDay, homeworkHref, isCancelled, mondayOf, parisDate, parisHHMM, parisMinutes, type AgendaViewId } from "./shared";

const H_START = 8;
const H_END = 21;
const PX = 52;

const timed = (e: AgendaEntry) => Boolean(e.start) && !e.allDay;
const sortEntries = (list: AgendaEntry[]) => [...list].sort((a, b) => Number(timed(a)) - Number(timed(b)) || Date.parse(a.start ?? a.due ?? "9999") - Date.parse(b.start ?? b.due ?? "9999"));

function progressOf(e: AgendaEntry, now: Date | null): number | null {
  if (!now || !e.start || !e.end || e.allDay || isCancelled(e)) return null;
  const s = Date.parse(e.start);
  const en = Date.parse(e.end);
  const t = now.getTime();
  return t >= s && t < en ? Math.min(100, Math.max(0, ((t - s) / (en - s)) * 100)) : null;
}

/** Cours en cours (barre de progression) et compte à rebours avant le prochain événement. */
export function NowPanel({ upcoming }: { upcoming: AgendaEntry[] }) {
  const now = useNow(30_000);
  if (!now) return <div className="well mb-3 h-[74px] px-4 py-3" aria-hidden />;
  const t = now.getTime();
  const live = upcoming.filter((e) => timed(e) && !isCancelled(e) && e.status !== "done");
  const current = live.find((e) => Date.parse(e.start!) <= t && e.end && Date.parse(e.end) > t) ?? null;
  const next = live.find((e) => Date.parse(e.start!) > t) ?? null;
  const progress = current ? progressOf(current, now) : null;
  return (
    <div className="mb-3 grid gap-2 md:grid-cols-2">
      <div className="well px-4 py-3">
        <div className="text-[12.5px] text-fg3">En ce moment</div>
        {current ? (
          <>
            <div className="mt-0.5 flex items-baseline justify-between gap-2">
              <span className="min-w-0 break-words font-semibold">{current.title}</span>
              <span className="num flex-none text-[13px] text-fg2">{parisHHMM(current.start!)} – {parisHHMM(current.end!)}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fill2" role="progressbar" aria-label={`Avancement : ${current.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress ?? 0)}>
              <div className="h-full rounded-full" style={{ width: `${progress ?? 0}%`, background: colorOf(current) }} />
            </div>
            <div className="mt-1 text-[12px] text-fg3">Fin dans <Countdown to={current.end!} compact /></div>
          </>
        ) : (
          <div className="mt-0.5 text-[14px] text-fg2">Rien en cours</div>
        )}
      </div>
      <div className="well flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <div className="text-[12.5px] text-fg3">Prochain événement</div>
          {next ? (
            <>
              <div className="break-words font-semibold">{next.title}</div>
              <div className="num text-[12.5px] text-fg2">{new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(next.start!))}{next.location ? ` · ${next.location}` : ""}</div>
            </>
          ) : (
            <div className="text-[14px] text-fg2">Aucun dans les 14 prochains jours</div>
          )}
        </div>
        {next ? (
          <div className="flex-none text-right">
            <div className="text-[12.5px] text-fg3">dans</div>
            <Countdown to={next.start!} compact className="text-[18px] font-semibold" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function DayList({ entries, date, today, onOpen }: { entries: AgendaEntry[]; date: string; today: string; onOpen?: (e: AgendaEntry) => void }) {
  const now = useNow(30_000);
  const list = sortEntries(entries.filter((e) => entryOnDay(e, date)));
  if (!list.length) return <Empty icon={<CalendarDays size={26} />} title="Rien de prévu">Aucun cours, événement ou tâche connu pour le {formatLongDate(date)}.</Empty>;
  return (
    <ol className="space-y-2.5">
      {list.map((e) => {
        const past = date === today && now && e.end && Date.parse(e.end) < now.getTime();
        return (
          <li key={e.key} className={past ? "opacity-70" : ""}>
            {onOpen ? (
              <button type="button" onClick={() => onOpen(e)} aria-label={`${[e.title, entryTime(e), e.location, e.campus].filter(Boolean).join(", ")}${isCancelled(e) ? ", annulé" : e.status === "changed" ? ", modifié" : ""}. Voir le détail`} className="pressable block w-full text-left"><EntryCard entry={e} compact progress={date === today ? progressOf(e, now) : null} /></button>
            ) : (
              <EntryCard entry={e} progress={date === today ? progressOf(e, now) : null} homework={homeworkHref(e, entries)} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Placée dans la grille horaire de ce jour (sinon : bandeau « Journée » au-dessus). */
function inGridOn(e: AgendaEntry, d: string): boolean {
  if (!timed(e) || parisDate(e.start!) !== d || parisMinutes(e.start!) >= H_END * 60) return false;
  return !(e.end && parisDate(e.end) === d && parisMinutes(e.end) <= H_START * 60);
}

function layoutDay(entries: AgendaEntry[]) {
  const inGrid: Array<{ e: AgendaEntry; top: number; height: number; lane: number }> = [];
  const lanes: number[] = [];
  const sorted = [...entries].sort((a, b) => Date.parse(a.start!) - Date.parse(b.start!));
  for (const e of sorted) {
    const s = parisMinutes(e.start!);
    const en = e.end && parisDate(e.end) === parisDate(e.start!) ? parisMinutes(e.end) : H_END * 60;
    const top = Math.max(0, ((s - H_START * 60) / 60) * PX);
    const bottom = Math.min((H_END - H_START) * PX, ((en - H_START * 60) / 60) * PX);
    let lane = lanes.findIndex((end) => end <= s);
    if (lane === -1) {
      lane = lanes.length;
      lanes.push(en);
    } else lanes[lane] = en;
    inGrid.push({ e, top, height: Math.max(24, bottom - top), lane });
  }
  return { inGrid, laneCount: Math.max(1, lanes.length) };
}

/** Type de la journée (école, travail, férié…), affiché sous la date. */
export type DayNote = { label: string; color: string; title?: string };

export function WeekGrid({ entries, days, today, onOpen, notes }: { notes?: Record<string, DayNote>; entries: AgendaEntry[]; days: string[]; today: string; onOpen: (e: AgendaEntry) => void }) {
  const now = useNow(60_000);
  const nowMin = now ? parisMinutes(now) : -1;
  const hours = Array.from({ length: H_END - H_START + 1 }, (_, i) => H_START + i);
  return (
    <div className="hidden lg:block">
      <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] gap-x-1">
        <div />
        {days.map((d, i) => (
          <div key={d} className={`px-1 pb-2 text-center text-[13px] ${d === today ? "font-semibold" : "text-fg2"}`} style={d === today ? { color: "var(--tone)" } : undefined}>
            {WEEKDAYS_SHORT[i]} <span className="num">{Number(d.slice(8))}</span>
            {notes?.[d] ? <span className="block text-[11.5px] font-medium leading-tight" style={{ color: `color-mix(in srgb, ${notes[d].color} 75%, var(--fg))` }} title={notes[d].title}>{notes[d].label}</span> : null}
          </div>
        ))}
        <div className="pt-1 text-right text-[11px] text-fg3">Journée</div>
        {days.map((d) => {
          const strip = entries.filter((e) => entryOnDay(e, d) && !inGridOn(e, d));
          return (
            <div key={d} className="min-h-[30px] space-y-1 pb-1.5">
              {strip.map((e) => (
                <button key={e.key} type="button" onClick={() => onOpen(e)} className={`pressable block w-full break-words rounded-md px-1.5 py-1 leading-tight text-left text-[11.5px] font-medium ${isCancelled(e) ? "line-through opacity-60" : ""}`} style={{ background: `color-mix(in srgb, ${colorOf(e)} 22%, transparent)` }} title={`${e.title} · ${entryTime(e)}`}>
                  {e.title}
                </button>
              ))}
            </div>
          );
        })}
      </div>
      <div className="relative grid grid-cols-[52px_repeat(7,minmax(0,1fr))] gap-x-1" style={{ height: (H_END - H_START) * PX }}>
        <div className="relative">
          {hours.map((h) => <span key={h} className="num absolute right-2 -translate-y-1/2 text-[11px] text-fg3" style={{ top: (h - H_START) * PX }}>{h} h</span>)}
        </div>
        {days.map((d) => {
          const dayEntries = entries.filter((e) => inGridOn(e, d));
          const { inGrid, laneCount } = layoutDay(dayEntries);
          return (
            <div key={d} className="relative rounded-lg" style={{ background: d === today ? "color-mix(in srgb, var(--tone) 7%, transparent)" : "color-mix(in srgb, var(--fg) 3%, transparent)" }}>
              {hours.slice(1, -1).map((h) => <span key={h} className="absolute inset-x-0 border-t border-line" style={{ top: (h - H_START) * PX }} aria-hidden />)}
              {inGrid.map(({ e, top, height, lane }) => {
                const c = colorOf(e);
                const live = progressOf(e, now);
                return (
                  <button
                    key={e.key}
                    type="button"
                    onClick={() => onOpen(e)}
                    className="pressable absolute flex flex-col items-start justify-start overflow-hidden rounded-md px-1.5 py-1 text-left text-[11.5px] leading-tight"
                    style={{ top, height, left: `calc(${(lane / laneCount) * 100}% + 2px)`, width: `calc(${100 / laneCount}% - 4px)`, background: `color-mix(in srgb, ${c} ${live != null ? 34 : e.confirmation === "assumed" ? 10 : 24}%, rgb(var(--glass-rgb)))`, boxShadow: `inset 3px 0 0 ${c}`, outline: e.confirmation === "assumed" ? `1px dashed color-mix(in srgb, ${c} 60%, transparent)` : undefined, outlineOffset: -1 }}
                    title={`${e.title} · ${entryTime(e)}${e.location ? ` · ${e.location}` : ""}${e.confirmation === "assumed" ? " · non confirmé" : ""}`}
                  >
                    <span className={`block break-words font-semibold ${isCancelled(e) ? "line-through opacity-70" : ""}`}>{e.title}{height < 40 ? <span className="num font-normal text-fg2"> {parisHHMM(e.start!)}</span> : null}</span>
                    {height >= 40 ? <span className="num block text-fg2">{entryTime(e)}</span> : null}
                    {e.status === "changed" ? <span className="block font-semibold text-warn">Modifié</span> : e.status === "cancelled" ? <span className="block font-semibold text-bad">Annulé</span> : null}
                    {height > 56 && (e.location || e.campus) ? <span className="block break-words text-fg2">{[e.location, e.campus].filter(Boolean).join(" · ")}</span> : null}
                    {live != null ? <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: c, width: `${live}%` }} aria-hidden /> : null}
                  </button>
                );
              })}
              {d === today && nowMin >= H_START * 60 && nowMin <= H_END * 60 ? (
                <span className="pointer-events-none absolute inset-x-0 z-10 h-[2px] bg-bad" style={{ top: ((nowMin - H_START * 60) / 60) * PX }} aria-label="Heure actuelle" />
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function WeekMobile({ entries, days, today, onOpen, notes, selectedDay }: { notes?: Record<string, DayNote>; selectedDay?: string; entries: AgendaEntry[]; days: string[]; today: string; onOpen: (e: AgendaEntry) => void }) {
  const [selected, setSelected] = useState(selectedDay ?? (days.includes(today) ? today : days[0]));
  return (
    <div className="lg:hidden">
      <div role="tablist" aria-label="Jours de la semaine" className="mb-3 grid grid-cols-7 gap-1">
        {days.map((d, i) => {
          const list = sortEntries(entries.filter((e) => entryOnDay(e, d) && !isCancelled(e)));
          const active = d === selected;
          return (
            <button
              key={d}
              role="tab"
              type="button"
              aria-selected={active}
              aria-label={`${formatLongDate(d)} : ${list.length ? `${list.length} élément${list.length > 1 ? "s" : ""}` : "libre"}`}
              onClick={() => setSelected(d)}
              className={`pressable flex min-w-0 flex-col items-center rounded-2xl py-2 ${active ? "" : "bg-fill2"}`}
              style={active ? { background: "color-mix(in srgb, var(--tone) 22%, transparent)", boxShadow: "inset 0 0 0 1.5px color-mix(in srgb, var(--tone) 65%, transparent)" } : undefined}
            >
              <span className="text-[12px] text-fg2">{WEEKDAYS_SHORT[i]}</span>
              <span className="num text-[19px] font-semibold" style={d === today ? { color: "var(--tone)" } : undefined}>{Number(d.slice(8))}</span>
              <span className="mt-1 flex h-2 items-center gap-0.5" aria-hidden>{list.slice(0, 4).map((e) => <span key={e.key} className="size-[7px] rounded-full" style={{ background: colorOf(e) }} />)}</span>
            </button>
          );
        })}
      </div>
      <div role="tabpanel" aria-label={formatLongDate(selected)}>
        <h3 className="title mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[16px]"><span className="inline-block first-letter:uppercase">{formatLongDate(selected)}</span>{notes?.[selected] ? <Chip color={notes[selected].color} title={notes[selected].title}>{notes[selected].label}</Chip> : null}</h3>
        <DayList entries={entries} date={selected} today={today} onOpen={onOpen} />
      </div>
    </div>
  );
}

function MonthGrid({ entries, anchor, today }: { entries: AgendaEntry[]; anchor: string; today: string }) {
  const first = `${anchor.slice(0, 7)}-01`;
  const start = mondayOf(first);
  const days = daysBetween(start, 42).filter((d, i) => i < 35 || d.slice(0, 7) === anchor.slice(0, 7));
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[12px] text-fg3">{WEEKDAYS_SHORT.map((w) => <span key={w}>{w}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const list = sortEntries(entries.filter((e) => entryOnDay(e, d)));
          const out = d.slice(0, 7) !== anchor.slice(0, 7);
          return (
            <Link key={d} href={`/agenda?vue=jour&date=${d}`} className={`pressable well block min-h-[64px] p-1.5 md:min-h-[104px] ${out ? "opacity-45" : ""}`} aria-label={`${formatLongDate(d)} : ${list.length} élément${list.length > 1 ? "s" : ""}`} style={d === today ? { boxShadow: "inset 0 0 0 1.5px var(--tone)" } : undefined}>
              <span className="num text-[13px] font-semibold" style={d === today ? { color: "var(--tone)" } : undefined}>{Number(d.slice(8))}</span>
              <span className="mt-1 hidden space-y-0.5 md:block">
                {list.slice(0, 3).map((e) => (
                  <span key={e.key} className={`block break-words rounded px-1 py-0.5 text-[11px] leading-tight ${isCancelled(e) ? "line-through opacity-60" : ""}`} style={{ background: `color-mix(in srgb, ${colorOf(e)} 20%, transparent)` }}>
                    {timed(e) ? `${parisHHMM(e.start!)} ` : ""}{e.title}
                  </span>
                ))}
                {list.length > 3 ? <span className="block text-[11px] text-fg3">+ {list.length - 3}</span> : null}
              </span>
              <span className="mt-1 flex flex-wrap gap-0.5 md:hidden" aria-hidden>
                {list.slice(0, 4).map((e) => <span key={e.key} className="size-1.5 rounded-full" style={{ background: colorOf(e) }} />)}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function YearGrid({ entries, year, today }: { entries: AgendaEntry[]; year: number; today: string }) {
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) {
      if (isCancelled(e)) continue;
      const d = parisDate((e.start ?? e.due)!);
      m.set(d, (m.get(d) ?? 0) + 1);
    }
    return m;
  }, [entries]);
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {MONTHS.map((name, mi) => {
        const first = `${year}-${String(mi + 1).padStart(2, "0")}-01`;
        const start = mondayOf(first);
        const days = daysBetween(start, 42);
        const total = days.filter((d) => d.slice(0, 7) === first.slice(0, 7)).reduce((s, d) => s + (counts.get(d) ?? 0), 0);
        return (
          <section key={name} className="well p-3">
            <Link href={`/agenda?vue=mois&date=${first}`} className="pressable flex items-baseline justify-between rounded-md">
              <h3 className="title text-[14px] first-letter:uppercase">{name}</h3>
              <span className="num text-[12px] text-fg3">{total || "libre"}</span>
            </Link>
            <div className="mt-2 grid grid-cols-7 gap-0.5 text-center">
              {days.map((d) => {
                const inMonth = d.slice(0, 7) === first.slice(0, 7);
                const n = counts.get(d) ?? 0;
                if (!inMonth) return <span key={d} />;
                return (
                  <Link key={d} href={`/agenda?vue=jour&date=${d}`} className="num rounded-[5px] py-0.5 text-[11px]" aria-label={`${formatLongDate(d)} : ${n} élément${n > 1 ? "s" : ""}`} style={{ background: n ? `color-mix(in srgb, var(--tone) ${Math.min(70, 14 + n * 12)}%, transparent)` : undefined, outline: d === today ? "1.5px solid var(--tone)" : undefined }}>
                    {Number(d.slice(8))}
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function ListView({ entries, days, today, onOpen }: { entries: AgendaEntry[]; days: string[]; today: string; onOpen: (e: AgendaEntry) => void }) {
  const withEntries = days.filter((d) => entries.some((e) => entryOnDay(e, d)));
  if (!withEntries.length) return <Empty icon={<CalendarDays size={26} />} title="Rien de prévu">Aucun élément sur les 30 jours affichés.</Empty>;
  return (
    <div className="space-y-5">
      {withEntries.map((d) => (
        <section key={d}>
          <h3 className="title mb-2 text-[15px] first-letter:uppercase" style={d === today ? { color: "var(--tone)" } : undefined}>{d === today ? "Aujourd'hui, " : d === addDays(today, 1) ? "Demain, " : ""}{formatLongDate(d)}</h3>
          <DayList entries={entries} date={d} today={today} onOpen={onOpen} />
        </section>
      ))}
    </div>
  );
}

/** Agenda : une vue à la fois, choisie par `?vue=`. */
export function AgendaBoard({ view, anchor, today, entries }: { view: AgendaViewId; anchor: string; today: string; entries: AgendaEntry[] }) {
  const [open, setOpen] = useState<AgendaEntry | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const monday = mondayOf(anchor);
  return (
    <>
      {view === "semaine" ? (
        <>
          <WeekGrid entries={entries} days={daysBetween(monday, 7)} today={today} onOpen={setOpen} />
          <WeekMobile key={monday} entries={entries} days={daysBetween(monday, 7)} today={today} onOpen={setOpen} />
        </>
      ) : view === "mois" ? (
        <MonthGrid entries={entries} anchor={anchor} today={today} />
      ) : view === "annee" ? (
        <YearGrid entries={entries} year={Number(anchor.slice(0, 4))} today={today} />
      ) : view === "liste" ? (
        <ListView entries={entries} days={daysBetween(anchor, 30)} today={today} onOpen={setOpen} />
      ) : (
        <DayList entries={entries} date={anchor} today={today} />
      )}
      <EntryDialog entry={open} onClose={close} entries={entries} />
    </>
  );
}

/** Légende des seules couleurs présentes : les campus des cours, puis les autres catégories. */
export function Legend({ entries }: { entries?: AgendaEntry[] }) {
  const campuses = entries ? campusLegend(entries) : [];
  const shown = (Object.keys(CATEGORY_STYLE) as Array<AgendaEntry["category"]>).filter((k) => !entries || entries.some((e) => e.category === k && !e.color));
  const item = "inline-flex items-center gap-1.5";
  const dot = (color: string) => <span className="size-2.5 flex-none rounded-full" style={{ background: color }} aria-hidden />;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-fg2" aria-label="Légende des couleurs">
      {campuses.map((c) => <li key={c.name} className={item}>{dot(c.color)}{c.name}</li>)}
      {shown.map((k) => <li key={k} className={item}>{dot(CATEGORY_STYLE[k].color)}{k === "school" && (campuses.length || entries?.some((e) => e.source === "myges" && !e.campus)) ? "Cours, campus pas encore indiqué par MyGES" : CATEGORY_STYLE[k].label}</li>)}
    </ul>
  );
}
