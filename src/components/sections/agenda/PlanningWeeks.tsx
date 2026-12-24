"use client";

import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, CloudDownload } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import type { AgendaEntry } from "@/lib/planner/agenda";
import { keepOffline } from "@/lib/offline";
import { addDays, formatDateTime } from "@/lib/time";
import { type DayNote, Legend, WeekGrid, WeekMobile } from "./AgendaBoard";
import { EntryDialog } from "./EntryCard";
import { DATE_RE, MONTHS, daysBetween, entryOnDay, mondayOf } from "./shared";

/** Dernier planning dont la copie a été demandée : une seule demande par version des données. */
let kept = "";

const dayMonth = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;

/**
 * Planning semaine par semaine. Toutes les semaines connues sont dans la page : changer de semaine et ouvrir
 * un cours ne demandent rien au serveur, donc fonctionnent aussi hors connexion avec la copie de la page.
 */
export function PlanningWeeks({ entries, notes, first, last, date, today, syncedAt }: { entries: AgendaEntry[]; notes: Record<string, DayNote>; first: string; last: string; date: string; today: string; syncedAt: string | null }) {
  const [monday, setMonday] = useState(mondayOf(date));
  const [open, setOpen] = useState<AgendaEntry | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const days = useMemo(() => daysBetween(monday, 7), [monday]);
  const week = useMemo(() => entries.filter((e) => days.some((d) => entryOnDay(e, d))), [entries, days]);
  const courses = week.filter((e) => e.source === "myges" && e.status !== "cancelled").length;

  // Semaine demandée par un lien ouvert hors connexion : la copie servie est celle de la page sans paramètre.
  useEffect(() => {
    const asked = new URLSearchParams(location.search).get("semaine");
    if (!asked || !DATE_RE.test(asked)) return;
    const m = mondayOf(asked);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- l'adresse n'est lisible que dans le navigateur
    if (m >= first && m <= last) setMonday(m);
  }, [first, last]);

  // Planning actualisé : la copie hors connexion suit aussitôt.
  useEffect(() => {
    const version = `${syncedAt}|${entries.length}|${today}`;
    if (version === kept) return;
    kept = version;
    keepOffline(["/planning"]);
  }, [syncedAt, entries.length, today]);

  const step = "pressable grid size-11 place-items-center rounded-full bg-fill2 disabled:opacity-35";
  return (
    <Card tone="planning" className="pb-4 md:pb-5" label="Semaine">
      <CardHeader icon={<CalendarDays size={17} />} title="Semaine" href={`/agenda?vue=semaine&date=${monday}`} meta={<span className="num">{courses ? `${courses} cours` : "Aucun cours"}</span>} />
      <div className="px-3 pt-3 md:px-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button type="button" className={step} aria-label="Semaine précédente" disabled={monday <= first} onClick={() => setMonday(addDays(monday, -7))}><ChevronLeft size={19} /></button>
          <div className="min-w-0 text-center" aria-live="polite">
            <p className="title text-[17px]">Du {monday.slice(0, 7) === days[6].slice(0, 7) ? Number(monday.slice(8)) : dayMonth(monday)} au {dayMonth(days[6])}</p>
            {monday === mondayOf(today) ? <p className="text-[13px] text-fg2">Cette semaine</p> : <button type="button" onClick={() => setMonday(mondayOf(today))} className="min-h-8 px-2 text-[13px] font-semibold underline underline-offset-2">Revenir à cette semaine</button>}
          </div>
          <button type="button" className={step} aria-label="Semaine suivante" disabled={monday >= last} onClick={() => setMonday(addDays(monday, 7))}><ChevronRight size={19} /></button>
        </div>
        <WeekGrid entries={week} days={days} today={today} onOpen={setOpen} notes={notes} />
        <WeekMobile key={monday} entries={week} days={days} today={today} selectedDay={days.includes(date) ? date : undefined} onOpen={setOpen} notes={notes} />
        <div className="mt-4"><Legend entries={week} /></div>
        <p className="mt-3 flex items-start gap-1.5 text-[12.5px] text-fg3"><CloudDownload size={14} className="mt-px flex-none" aria-hidden /><span>Touche un cours pour voir le détail. Lisible sans réseau, toutes semaines comprises{syncedAt ? ` (MyGES du ${formatDateTime(syncedAt)})` : ""}. <Link href="/agenda" className="font-semibold underline underline-offset-2">Agenda complet</Link></span></p>
      </div>
      <EntryDialog entry={open} onClose={close} entries={entries} />
    </Card>
  );
}
