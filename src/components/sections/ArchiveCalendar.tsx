"use client";

import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";

export type ArchiveCalendarProps = {
  /** Uniquement des journées qui ont réellement un briefing dans le stockage. */
  editions: Array<{ date: string; updates: number }>;
  /** Date du jour à Paris, AAAA-MM-JJ. */
  today: string;
  /** Mois affiché à l'ouverture, AAAA-MM. */
  initialMonth: string;
  selected?: string | null;
};

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const ROUND = "pressable grid size-11 flex-none place-items-center rounded-full bg-fill2 outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] disabled:opacity-40";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysIn(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** 0 = lundi … 6 = dimanche. */
function weekdayOf(date: string): number {
  return (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
}

function monthLabel(month: string): string {
  return `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

function longDate(date: string): string {
  return `${WEEKDAYS[weekdayOf(date)]} ${Number(date.slice(8, 10))} ${monthLabel(date.slice(0, 7))}`;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

/** Six semaines complètes, du lundi au dimanche : la hauteur de la grille ne change jamais. */
function cellsOf(month: string): string[] {
  const first = `${month}-01`;
  const start = addDays(first, -weekdayOf(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function ArchiveCalendar({ editions, today, initialMonth, selected = null }: ArchiveCalendarProps) {
  const reduce = useReducedMotion();
  const thisMonth = today.slice(0, 7);

  const { byDate, byMonth, minMonth } = useMemo(() => {
    const dates = new Map<string, number>();
    const months = new Map<string, number>();
    let min = thisMonth;
    for (const e of editions) {
      dates.set(e.date, e.updates);
      const m = e.date.slice(0, 7);
      months.set(m, (months.get(m) ?? 0) + 1);
      if (m < min) min = m;
    }
    return { byDate: dates, byMonth: months, minMonth: min };
  }, [editions, thisMonth]);
  const maxMonth = thisMonth;

  const [month, setMonth] = useState(initialMonth);
  const [dir, setDir] = useState(0);
  const [view, setView] = useState<"month" | "year">("month");
  const [year, setYear] = useState(Number(initialMonth.slice(0, 4)));
  const [focusDate, setFocusDate] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [synced, setSynced] = useState({ selected, initialMonth });

  // Le serveur a changé la sélection (clic, édition précédente ou suivante) : le calendrier la suit.
  if (synced.selected !== selected || synced.initialMonth !== initialMonth) {
    setSynced({ selected, initialMonth });
    setPending(null);
    const target = selected ? selected.slice(0, 7) : initialMonth;
    if (target !== month) {
      setDir(target > month ? 1 : -1);
      setMonth(target);
    }
    setView("month");
  }

  const current = pending ?? selected;
  const gridRef = useRef<HTMLDivElement>(null);
  const wantFocus = useRef(false);
  const dragged = useRef(false);

  useEffect(() => {
    if (!wantFocus.current || !focusDate) return;
    wantFocus.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-in="1"][data-date="${focusDate}"]`)?.focus();
  }, [focusDate, month]);

  const go = (delta: number) => {
    const next = shiftMonth(month, delta);
    if (next < minMonth || next > maxMonth) return;
    setDir(delta);
    setMonth(next);
  };

  const show = (target: string) => {
    setDir(target === month ? 0 : target > month ? 1 : -1);
    setMonth(target);
    setView("month");
  };

  const moveTo = (date: string) => {
    const m = date.slice(0, 7);
    if (m < minMonth || m > maxMonth) return;
    if (m !== month) {
      setDir(m > month ? 1 : -1);
      setMonth(m);
    }
    wantFocus.current = true;
    setFocusDate(date);
  };

  const inMonth = (date: string | null) => Boolean(date && date.slice(0, 7) === month);
  const tabStop = inMonth(focusDate) ? focusDate : inMonth(current) ? current : inMonth(today) ? today : `${month}-01`;

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const from = (event.target as HTMLElement).closest<HTMLElement>("[data-date]")?.dataset.date ?? tabStop ?? `${month}-01`;
    const sameDay = (delta: number) => {
      const target = shiftMonth(from.slice(0, 7), delta);
      return `${target}-${pad(Math.min(Number(from.slice(8, 10)), daysIn(target)))}`;
    };
    let to: string | null = null;
    if (event.key === "ArrowLeft") to = event.shiftKey ? sameDay(-1) : addDays(from, -1);
    else if (event.key === "ArrowRight") to = event.shiftKey ? sameDay(1) : addDays(from, 1);
    else if (event.key === "ArrowUp") to = addDays(from, -7);
    else if (event.key === "ArrowDown") to = addDays(from, 7);
    else if (event.key === "PageUp") to = sameDay(-1);
    else if (event.key === "PageDown") to = sameDay(1);
    else if (event.key === "Home") to = addDays(from, -weekdayOf(from));
    else if (event.key === "End") to = addDays(from, 6 - weekdayOf(from));
    if (!to) return;
    event.preventDefault();
    moveTo(to);
  };

  const onDragEnd = (_event: unknown, info: PanInfo) => {
    window.setTimeout(() => {
      dragged.current = false;
    }, 0);
    if (Math.abs(info.offset.x) < Math.abs(info.offset.y)) return;
    if (info.offset.x <= -56 || info.velocity.x <= -420) go(1);
    else if (info.offset.x >= 56 || info.velocity.x >= 420) go(-1);
  };

  const monthCount = byMonth.get(month) ?? 0;
  const years = { min: Number(minMonth.slice(0, 4)), max: Number(maxMonth.slice(0, 4)) };
  const canPrev = view === "month" ? month > minMonth : year > years.min;
  const canNext = view === "month" ? month < maxMonth : year < years.max;
  const slide = {
    enter: (d: number) => ({ x: reduce ? 0 : d * 44, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (d: number) => ({ x: reduce ? 0 : d * -44, opacity: 0 }),
  };
  const transition = reduce ? { duration: 0.01 } : { x: { type: "spring" as const, stiffness: 420, damping: 38 }, opacity: { duration: 0.16 } };

  return (
    <section className="glass materialize min-w-0 p-3 xs:p-4 md:p-5" aria-label="Calendrier des archives">
      <div className="flex items-center gap-1.5 xs:gap-2">
        <button type="button" className={ROUND} disabled={!canPrev} onClick={() => (view === "month" ? go(-1) : setYear(year - 1))} aria-label={view === "month" ? `Mois précédent, ${monthLabel(shiftMonth(month, -1))}` : `Année précédente, ${year - 1}`}>
          <ChevronLeft size={19} aria-hidden />
        </button>
        <button
          type="button"
          className="pressable hover-fill flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-1.5 outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]"
          aria-expanded={view === "year"}
          aria-label={view === "year" ? `Année ${year}, revenir au mois de ${monthLabel(month)}` : `${monthLabel(month)}, choisir un autre mois ou une autre année`}
          onClick={() => {
            setYear(Number(month.slice(0, 4)));
            setView(view === "year" ? "month" : "year");
          }}
        >
          <span className="title num whitespace-nowrap text-[16px] first-letter:uppercase xs:text-[19px] md:text-[21px]" aria-live="polite">{view === "year" ? year : monthLabel(month)}</span>
          <ChevronDown size={16} className={`flex-none text-fg3 transition-transform duration-200 ${view === "year" ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <button type="button" className={ROUND} disabled={!canNext} onClick={() => (view === "month" ? go(1) : setYear(year + 1))} aria-label={view === "month" ? `Mois suivant, ${monthLabel(shiftMonth(month, 1))}` : `Année suivante, ${year + 1}`}>
          <ChevronRight size={19} aria-hidden />
        </button>
        <button
          type="button"
          className="pressable h-11 flex-none rounded-full bg-fill2 px-3 text-[14px] font-semibold xs:px-4 outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]"
          style={{ color: "var(--accent)" }}
          onClick={() => {
            show(thisMonth);
            setYear(Number(thisMonth.slice(0, 4)));
            setFocusDate(today);
          }}
        >
          Aujourd&apos;hui
        </button>
      </div>

      {view === "year" ? (
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-label={`Mois de l'année ${year}`}>
          {MONTHS.map((name, i) => {
            const m = `${year}-${pad(i + 1)}`;
            const count = byMonth.get(m) ?? 0;
            const offset = weekdayOf(`${m}-01`);
            const active = m === month;
            return (
              <button
                key={m}
                type="button"
                disabled={m < minMonth || m > maxMonth}
                onClick={() => show(m)}
                aria-current={active ? "true" : undefined}
                aria-label={`${name} ${year}, ${count ? plural(count, "édition", "éditions") : "aucune édition"}`}
                className={`pressable hover-fill well flex min-h-11 flex-col items-stretch px-2.5 py-2.5 text-left outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] disabled:opacity-35 ${active ? "shadow-[inset_0_0_0_2px_var(--accent)]" : ""}`}
              >
                <span className="truncate text-[13.5px] font-semibold first-letter:uppercase" style={m === thisMonth ? { color: "var(--accent)" } : undefined}>{name}</span>
                <span className="mt-2 grid grid-cols-7 gap-[3px]" aria-hidden>
                  {Array.from({ length: daysIn(m) }, (_, d) => {
                    const date = `${m}-${pad(d + 1)}`;
                    return <span key={date} className="aspect-square w-full max-w-[7px] justify-self-center rounded-full" style={{ gridColumnStart: d === 0 ? offset + 1 : undefined, background: byDate.has(date) ? "var(--info)" : "var(--fill-2)" }} />;
                  })}
                </span>
                <span className="num mt-2 truncate text-[12px] text-fg3">{count ? plural(count, "édition", "éditions") : "Aucune"}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div
          ref={gridRef}
          role="grid"
          aria-label={`Calendrier de ${monthLabel(month)}, ${monthCount ? plural(monthCount, "briefing disponible", "briefings disponibles") : "aucun briefing"}`}
          className="relative mt-3 overflow-hidden"
          onKeyDown={onKeyDown}
          onClickCapture={(event) => {
            if (!dragged.current) return;
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <div role="row" className="grid grid-cols-7 pb-1 text-center">
            {WEEKDAYS.map((name) => (
              <span key={name} role="columnheader" aria-label={name} className="text-[12.5px] font-semibold text-fg3">{name[0].toUpperCase()}</span>
            ))}
          </div>
          <AnimatePresence initial={false} custom={dir} mode="popLayout">
            <motion.div
              key={month}
              role="rowgroup"
              custom={dir}
              variants={slide}
              initial="enter"
              animate="center"
              exit="exit"
              transition={transition}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.32}
              dragDirectionLock
              onDragStart={() => {
                dragged.current = true;
              }}
              onDragEnd={onDragEnd}
              className="num w-full"
              style={{ touchAction: "pan-y" }}
            >
              {Array.from({ length: 6 }, (_, week) => (
                <div key={week} role="row" className="grid grid-cols-7">
                  {cellsOf(month).slice(week * 7, week * 7 + 7).map((date) => {
                    const inside = date.slice(0, 7) === month;
                    const has = byDate.has(date);
                    const updates = byDate.get(date) ?? 0;
                    const isToday = date === today;
                    const isSelected = date === current;
                    const label = `${longDate(date)}${isToday ? ", aujourd'hui" : ""}, ${has ? "briefing disponible" : "aucun briefing"}${has && updates > 0 ? `, ${plural(updates, "actualisation", "actualisations")}` : ""}`;
                    const bubble = isSelected
                      ? "bg-accent font-semibold text-white"
                      : isToday
                        ? "font-semibold shadow-[inset_0_0_0_2px_var(--accent)]"
                        : has
                          ? "font-semibold text-fg"
                          : "text-fg3";
                    const cell = `flex h-[52px] w-full select-none flex-col items-center justify-center rounded-[var(--radius-xs)] outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] ${inside ? "" : "opacity-30"} ${has ? "pressable hover-fill" : inside ? "opacity-70" : ""}`;
                    const body = (
                      <>
                        <span className={`grid size-[34px] place-items-center rounded-full text-[15.5px] ${bubble}`} style={isToday && !isSelected ? { color: "var(--accent)" } : isToday ? { outline: "2px solid var(--accent)", outlineOffset: 2 } : undefined}>
                          {Number(date.slice(8, 10))}
                        </span>
                        <span className="mt-[3px] flex h-[6px] items-center gap-[3px]" aria-hidden>
                          {has ? <span className="size-[6px] rounded-full" style={{ background: "var(--info)" }} /> : null}
                          {has && updates > 0 ? <span className="size-[6px] rounded-full" style={{ boxShadow: "inset 0 0 0 1.5px var(--accent-2)" }} /> : null}
                        </span>
                      </>
                    );
                    const shared = {
                      "data-date": date,
                      "data-in": inside ? "1" : "0",
                      tabIndex: inside && date === tabStop ? 0 : -1,
                      "aria-label": label,
                      "aria-current": isToday ? ("date" as const) : undefined,
                      className: cell,
                    };
                    return (
                      <div key={date} role="gridcell" aria-selected={isSelected} aria-disabled={has ? undefined : true}>
                        {has ? (
                          <Link
                            {...shared}
                            href={`/archives?j=${date}`}
                            scroll={false}
                            prefetch={false}
                            draggable={false}
                            onClick={() => {
                              setPending(date);
                              setFocusDate(date);
                            }}
                          >
                            {body}
                          </Link>
                        ) : (
                          <span {...shared} aria-disabled>{body}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      )}

      <p className="num mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1 text-[13.5px]" aria-live="polite">
        <span className="font-semibold text-fg">{editions.length ? plural(editions.length, "édition disponible", "éditions disponibles") : "Aucune édition disponible"}</span>
        <span className="text-fg3">{monthCount ? `${monthCount} en ${monthLabel(month)}` : `Aucune en ${monthLabel(month)}`}</span>
      </p>

      <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-1 pt-3 text-[12.5px] text-fg3">
        <li className="inline-flex items-center gap-1.5"><span className="size-[7px] rounded-full" style={{ background: "var(--info)" }} aria-hidden />Briefing disponible</li>
        <li className="inline-flex items-center gap-1.5"><span className="size-[7px] rounded-full" style={{ boxShadow: "inset 0 0 0 1.5px var(--accent-2)" }} aria-hidden />Actualisée dans la journée</li>
        <li className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full shadow-[inset_0_0_0_2px_var(--accent)]" aria-hidden />Aujourd&apos;hui</li>
        <li className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full bg-accent" aria-hidden />Journée sélectionnée</li>
      </ul>
    </section>
  );
}
