"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Building2, ClipboardPlus, MapPin, StickyNote, User, X } from "lucide-react";
import { Chip } from "@/components/ui/Card";
import { CATEGORY_STYLE, colorOf, type AgendaEntry } from "@/lib/planner/agenda";
import { formatDateTime, formatDuration } from "@/lib/time";
import { SOURCE_LABEL, describeChange, durationMinutes, homeworkHref, parisDate, parisHHMM } from "./shared";

export function entryTime(e: AgendaEntry): string {
  if (e.allDay) return "Journée entière";
  if (e.start) return `${parisHHMM(e.start)}${e.end ? ` – ${parisHHMM(e.end)}` : ""}`;
  if (e.due) return `Échéance ${formatDateTime(e.due)}`;
  return "Horaire inconnu";
}

export function StatusChips({ entry }: { entry: AgendaEntry }) {
  return (
    <>
      {entry.status === "cancelled" ? <Chip color="var(--bad)">Annulé</Chip> : null}
      {entry.status === "changed" ? <Chip color="var(--warn)">Modifié</Chip> : null}
      {entry.source === "manual" && entry.status === "done" ? <Chip color="var(--ok)">Terminé</Chip> : null}
      {entry.confirmation === "assumed" ? <Chip color="var(--warn)">Non confirmé</Chip> : entry.confirmation === "tentative" ? <Chip color="var(--warn)">À confirmer</Chip> : null}
      {entry.priority === "urgent" ? <Chip color="var(--bad)">Urgent</Chip> : entry.priority === "high" ? <Chip color="var(--warn)">Prioritaire</Chip> : null}
    </>
  );
}

/** Carte complète d'une entrée : matière, horaires, salle, campus, intervenant, modifications, notes. */
/** Bouton « Ajouter un devoir » (cours MyGES) : ouvre Tâches avec matière, intervenant et échéance préremplis. */
export function HomeworkLink({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <Link href={href} className="pressable mt-2 inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3.5 py-1.5 text-[13px] font-semibold">
      <ClipboardPlus size={14} aria-hidden />Ajouter un devoir
    </Link>
  );
}

/** `homework` : lien « Ajouter un devoir » à afficher dans la carte (seulement si la carte n'est pas elle-même un bouton). */
export function EntryCard({ entry, progress, showDate, homework, compact }: { /** L'essentiel seulement : la carte ouvre la fiche complète. */ compact?: boolean; entry: AgendaEntry; progress?: number | null; showDate?: boolean; homework?: string | null }) {
  const style = { label: CATEGORY_STYLE[entry.category].label, color: colorOf(entry) };
  const cancelled = entry.status === "cancelled";
  const minutes = durationMinutes(entry);
  return (
    <article className="relative overflow-hidden rounded-[var(--radius-sm)] px-4 py-3" style={{ background: `color-mix(in srgb, ${style.color} ${progress != null ? 22 : 12}%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${style.color} ${progress != null ? 50 : 26}%, transparent)` }}>
      <span className="absolute inset-y-2 left-0 w-[3px] rounded-full" style={{ background: style.color }} aria-hidden />
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={`min-w-0 break-words text-[16px] font-semibold leading-snug ${cancelled ? "text-fg2 line-through" : ""}`}>{entry.title}</span>
        {progress != null ? <Chip color={style.color} solid><span className="dot pulse-dot !size-[6px]" />En cours</Chip> : null}
        <StatusChips entry={entry} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-fg2">
        <span className="num">{showDate && (entry.start ?? entry.due) ? `${new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Paris" }).format(new Date((entry.start ?? entry.due)!))} · ` : ""}{entryTime(entry)}</span>
        {minutes && !entry.allDay && !compact ? <span>{formatDuration(minutes)}</span> : null}
        {compact && (entry.location || entry.campus) ? null : <span>{style.label}{entry.source !== "manual" ? ` · ${SOURCE_LABEL[entry.source]}` : ""}</span>}
        {entry.location ? <span className="inline-flex items-center gap-1"><MapPin size={12} aria-hidden />{entry.location}</span> : null}
        {entry.campus ? <span className="inline-flex items-center gap-1"><Building2 size={12} aria-hidden style={{ color: style.color }} />{entry.campus}</span> : null}
        {entry.modality && !compact ? <span>{entry.modality}</span> : null}
        {entry.teacher && !compact ? <span className="inline-flex items-center gap-1"><User size={12} aria-hidden />{entry.teacher}</span> : null}
      </div>
      {!compact && entry.changes?.length && (entry.status === "changed" || entry.status === "cancelled") ? (
        <ul className="mt-1.5 space-y-0.5 text-[12.5px]" style={{ color: cancelled ? "var(--bad)" : "var(--warn)" }}>
          {entry.changes.slice(-4).map((c, i) => <li key={`${c.at}-${i}`}>{describeChange(c)} <span className="text-fg3">(constaté le {formatDateTime(c.at)})</span></li>)}
        </ul>
      ) : null}
      {!compact && entry.notes?.length ? (
        <ul className="mt-1.5 space-y-0.5 text-[13px] text-fg2">
          {entry.notes.map((n, i) => <li key={i} className="flex items-start gap-1.5"><StickyNote size={12} className="mt-[3px] flex-none text-fg3" aria-hidden />{n}</li>)}
        </ul>
      ) : null}
      {compact ? null : entry.summary ? (
        <details className="mt-2 rounded-[var(--radius-xs)] bg-fill px-3 py-2 text-[13px]" open={Boolean(showDate)}>
          <summary className="cursor-pointer font-semibold">{entry.summary.title || "Résumé du cours"}</summary>
          <p className="mt-1.5 whitespace-pre-line text-fg2">{entry.summary.summary}</p>
          {entry.summary.keyPoints.length ? (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-fg2">{entry.summary.keyPoints.map((k, i) => <li key={i}>{k}</li>)}</ul>
          ) : null}
          {entry.summary.homework.length ? (
            <p className="mt-1.5"><span className="font-semibold">À faire : </span>{entry.summary.homework.map((h) => `${h.title}${h.due ? ` (pour le ${h.due})` : ""}`).join(" ; ")}</p>
          ) : null}
          {entry.summary.questions.length ? <p className="mt-1 text-warn"><span className="font-semibold">À revoir : </span>{entry.summary.questions.join(" ; ")}</p> : null}
          <p className="mt-1 text-[11.5px] text-fg3">Résumé rédigé le {formatDateTime(entry.summary.writtenAt)} d&apos;après ce que tu as raconté.</p>
        </details>
      ) : entry.awaitingSummary ? (
        <p className="mt-1.5 text-[12px] text-fg3">Pas encore de résumé. <Link href={`/ecole?vue=resumes&cours=${encodeURIComponent(entry.id)}`} className="relative z-10 font-semibold underline underline-offset-2">L&apos;écrire ou le dicter</Link></p>
      ) : null}
      {homework ? <HomeworkLink href={homework} /> : null}
      {progress != null ? (
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-fill2" role="progressbar" aria-label="Avancement du cours" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
          <div className="h-full rounded-full" style={{ width: `${progress}%`, background: style.color }} />
        </div>
      ) : null}
    </article>
  );
}

/** Feuille de détail d'une entrée (vues semaine, mois) : Échap ferme, le focus revient au déclencheur. */
export function EntryDialog({ entry, onClose, entries = [] }: { entry: AgendaEntry | null; onClose: () => void; entries?: AgendaEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!entry) return;
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [entry, onClose]);
  if (typeof document === "undefined") return null;
  // Hors de la carte : une surface de verre deviendrait le repère de « fixed » et la fiche s'ouvrirait au milieu de la page.
  return createPortal(
    <AnimatePresence>
      {entry ? (
        <>
          <motion.div key="scrim" className="fixed inset-0 z-50 bg-black/25" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} aria-hidden />
          <motion.div
            key="sheet"
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={entry.title}
            tabIndex={-1}
            className="glass-thick glass-opaque fixed inset-x-2 bottom-[max(8px,var(--safe-bottom))] z-50 max-h-[80dvh] overflow-y-auto p-4 outline-none md:inset-x-auto md:bottom-auto md:left-1/2 md:top-[18vh] md:w-[460px] md:-translate-x-1/2"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            transition={{ type: "spring", bounce: 0, duration: 0.35 }}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="title text-[17px] first-letter:uppercase">{entry.start ?? entry.due ? new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(new Date((entry.start ?? entry.due)!)) : "Sans date"}</h2>
              <button type="button" onClick={onClose} aria-label="Fermer" className="pressable grid size-9 flex-none place-items-center rounded-full bg-fill2"><X size={18} /></button>
            </div>
            <EntryCard entry={entry} />
            <HomeworkLink href={homeworkHref(entry, entries)} />
            {entry.source === "manual" ? <Link href="/taches" className="pressable mt-3 inline-block rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold">Modifier dans Tâches</Link> : null}
            {entry.start && entry.end && parisDate(entry.start) !== parisDate(entry.end) ? <p className="mt-2 text-[12.5px] text-fg3">Jusqu&apos;au {formatDateTime(entry.end)}</p> : null}
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
