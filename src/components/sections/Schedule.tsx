"use client";

import { MapPin } from "lucide-react";
import { Chip } from "@/components/ui/Card";
import { Countdown, useNow } from "@/components/ui/Live";
import type { ScheduleEvent } from "@/lib/schema/briefing";
import { CATEGORY_META, STATUS_LABEL, eventDuration, nextEvent, phaseOf, sortEvents } from "@/lib/schedule";
import { formatDuration, parisParts, toMinutes } from "@/lib/time";

function parisIso(date: string, hhmm: string): string {
  // Convertit une heure de Paris en instant absolu, quel que soit le fuseau de l'appareil.
  const guess = new Date(`${date}T${hhmm}:00Z`);
  const shown = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hour12: false }).format(guess);
  const [h, m] = shown.split(":").map(Number);
  const [wh, wm] = hhmm.split(":").map(Number);
  return new Date(guess.getTime() - ((h % 24) * 60 + m - (wh * 60 + wm)) * 60000).toISOString();
}

/** Frise chronologique verticale du jour : événement en cours, prochain événement et compte à rebours. */
export function ScheduleTimeline({ events, date, isToday, compact }: { events: ScheduleEvent[]; date: string; isToday: boolean; compact?: boolean }) {
  const now = useNow(30_000);
  const nowMinutes = now ? parisParts(now).minutes : -1;
  const sorted = sortEvents(events);
  const upcoming = isToday && now ? nextEvent(sorted, nowMinutes) : null;
  const list = compact ? sorted.slice(0, 4) : sorted;

  return (
    <div>
      {upcoming?.start ? (
        <div className="well mb-4 flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <div className="text-[12.5px] text-fg3">Prochain événement</div>
            <div className="min-w-0 break-words font-medium">{upcoming.title}</div>
          </div>
          <div className="flex-none text-right">
            <div className="text-[12.5px] text-fg3">dans</div>
            <Countdown to={parisIso(date, upcoming.start)} compact className="text-[18px] font-semibold" />
          </div>
        </div>
      ) : null}
      <ol className="relative space-y-2.5">
        {list.map((event) => {
          const meta = CATEGORY_META[event.category];
          const phase = now ? phaseOf(event, nowMinutes, isToday, upcoming?.id ?? null) : toMinutes(event.start) === null ? "untimed" : "upcoming";
          const duration = eventDuration(event);
          const cancelled = event.status === "cancelled";
          const start = toMinutes(event.start);
          const end = toMinutes(event.end);
          const progress = phase === "current" && start !== null && end !== null ? Math.min(100, Math.max(0, ((nowMinutes - start) / (end - start)) * 100)) : null;
          return (
            <li key={event.id} className={`relative flex gap-3 ${phase === "past" ? "opacity-70" : ""}`}>
              <div className="num w-[46px] flex-none pt-3 text-right text-[13px] leading-tight">
                {event.start ? <><div className="font-semibold">{event.start}</div><div className="text-fg3">{event.end ?? ""}</div></> : <div className="text-fg3">Horaire inconnu</div>}
              </div>
              <div className="relative min-w-0 flex-1 overflow-hidden rounded-[var(--radius-sm)] px-4 py-3" style={{ background: `color-mix(in srgb, ${meta.color} ${phase === "current" ? 24 : 13}%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${meta.color} ${phase === "current" ? 55 : 26}%, transparent)` }}>
                <span className="absolute inset-y-2 left-0 w-[3px] rounded-full" style={{ background: meta.color }} aria-hidden />
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={`min-w-0 font-semibold ${cancelled ? "line-through" : ""}`}>{event.title}</span>
                  {phase === "current" ? <Chip color={meta.color} solid><span className="dot pulse-dot !size-[6px]" />En cours</Chip> : null}
                  {event.priority === "high" ? <Chip color="var(--bad)">Prioritaire</Chip> : null}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-fg2">
                  <span>{meta.label}</span>
                  {duration ? <span>{formatDuration(duration)}</span> : null}
                  {event.location ? <span className="inline-flex items-center gap-1"><MapPin size={12} aria-hidden />{event.location}</span> : null}
                </div>
                {event.status !== "confirmed" ? <div className="mt-1.5 text-[12.5px]" style={{ color: event.status === "cancelled" ? "var(--bad)" : "var(--warn)" }}>{STATUS_LABEL[event.status]}</div> : null}
                {!compact && event.description ? <p className="mt-1.5 text-[13.5px] text-fg2">{event.description}</p> : null}
                {progress !== null ? <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-fill2" aria-hidden><div className="h-full rounded-full" style={{ width: `${progress}%`, background: meta.color }} /></div> : null}
              </div>
            </li>
          );
        })}
      </ol>
      {compact && sorted.length > list.length ? <div className="mt-2 pl-[58px] text-[13px] text-fg3">+ {sorted.length - list.length} autre{sorted.length - list.length > 1 ? "s" : ""}</div> : null}
    </div>
  );
}
