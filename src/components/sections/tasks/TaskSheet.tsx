"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { Bell, Link2, Plus, Trash2, X } from "lucide-react";
import { PLANNER_CATEGORIES, type PlannerItem } from "@/lib/planner/schema";
import { addDays } from "@/lib/time";
import { isoToLocalInput, localInputToIso, parisDate, parisInstant } from "../agenda/shared";
import { CATEGORY_LABEL, KIND_DEFAULT_CATEGORY, KIND_LABEL, PERIOD_KINDS, PRIORITY_LABEL, STATUS_LABEL, WEEKDAY_OPTIONS, type EditableKind } from "./labels";

export type SaveResult = { ok: true } | { ok: false; message: string; details: string[] };

type Draft = {
  kind: EditableKind;
  title: string;
  description: string;
  category: PlannerItem["category"];
  subject: string;
  allDay: boolean;
  start: string;
  end: string;
  startDay: string;
  endDay: string;
  due: string;
  priority: PlannerItem["priority"];
  status: PlannerItem["status"];
  estimate: string;
  location: string;
  freq: "none" | "daily" | "weekly" | "monthly";
  interval: string;
  byWeekday: number[];
  until: string;
  subtasks: PlannerItem["subtasks"];
  links: PlannerItem["links"];
  reminders: number[];
};

function draftOf(item: PlannerItem | null, defaults?: Partial<Draft>): Draft {
  const kind = (item?.kind && item.kind !== "course-note" ? item.kind : "homework") as EditableKind;
  return {
    kind,
    title: item?.title ?? "",
    description: item?.description ?? "",
    category: item?.category ?? KIND_DEFAULT_CATEGORY[kind],
    subject: item?.subject ?? "",
    allDay: item?.allDay ?? false,
    start: isoToLocalInput(item?.startAt),
    end: isoToLocalInput(item?.endAt),
    startDay: item?.startAt ? parisDate(item.startAt) : "",
    endDay: item?.endAt ? parisDate(item.endAt) : "",
    due: isoToLocalInput(item?.dueAt),
    priority: item?.priority ?? "normal",
    status: item?.status ?? "todo",
    estimate: item?.estimateMinutes != null ? String(item.estimateMinutes) : "",
    location: item?.location ?? "",
    freq: item?.recurrence?.freq ?? "none",
    interval: String(item?.recurrence?.interval ?? 1),
    byWeekday: item?.recurrence?.byWeekday ?? [],
    until: item?.recurrence?.until ? parisDate(item.recurrence.until) : "",
    subtasks: item?.subtasks ?? [],
    links: item?.links ?? [],
    reminders: (item?.reminders ?? []).map((r) => r.minutesBefore),
    ...defaults,
  };
}

function payloadOf(d: Draft) {
  const startAt = d.allDay ? (d.startDay ? parisInstant(d.startDay).toISOString() : null) : localInputToIso(d.start);
  const endAt = d.allDay ? (d.endDay || d.startDay ? parisInstant(d.endDay || d.startDay, "23:59").toISOString() : null) : localInputToIso(d.end);
  const estimate = d.estimate.trim() === "" ? null : Number(d.estimate);
  return {
    kind: d.kind,
    title: d.title,
    description: d.description.trim() || null,
    category: d.category,
    subject: d.subject.trim() || null,
    startAt,
    endAt,
    allDay: d.allDay,
    dueAt: localInputToIso(d.due),
    priority: d.priority,
    status: d.status,
    estimateMinutes: estimate !== null && Number.isFinite(estimate) ? Math.round(estimate) : null,
    location: d.location.trim() || null,
    recurrence:
      d.freq === "none"
        ? null
        : { freq: d.freq, interval: Math.max(1, Math.round(Number(d.interval) || 1)), until: d.until ? parisInstant(d.until, "23:59").toISOString() : null, ...(d.freq === "weekly" && d.byWeekday.length ? { byWeekday: d.byWeekday } : {}) },
    subtasks: d.subtasks.filter((s) => s.title.trim()),
    links: d.links.filter((l) => l.url.trim()).map((l) => ({ label: l.label.trim() || l.url.trim(), url: l.url.trim() })),
    reminders: d.reminders.filter((m) => Number.isFinite(m) && m >= 0).map((m) => ({ minutesBefore: Math.round(m) })),
  };
}

const field = "well w-full px-3 py-2.5 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone)]";
const smallBtn = "pressable inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3 py-1.5 text-[13px] font-semibold";

function Label({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return <label htmlFor={htmlFor} className="mb-1 block text-[13px] font-medium text-fg2">{children}</label>;
}

/** Formulaire de création ou de modification, en feuille (iPhone) ou en volet (ordinateur). */
export function TaskSheet({
  open,
  item,
  defaults,
  onClose,
  onSave,
  onDelete,
}: {
  open: boolean;
  item: PlannerItem | null;
  defaults?: Partial<Draft>;
  onClose: () => void;
  onSave: (payload: ReturnType<typeof payloadOf>, id: string | null) => Promise<SaveResult>;
  onDelete: (item: PlannerItem) => void;
}) {
  return <AnimatePresence>{open ? <SheetBody key={item?.id ?? "new"} item={item} defaults={defaults} onClose={onClose} onSave={onSave} onDelete={onDelete} /> : null}</AnimatePresence>;
}

function SheetBody({ item, defaults, onClose, onSave, onDelete }: { item: PlannerItem | null; defaults?: Partial<Draft>; onClose: () => void; onSave: (payload: ReturnType<typeof payloadOf>, id: string | null) => Promise<SaveResult>; onDelete: (item: PlannerItem) => void }) {
  const [d, setD] = useState<Draft>(() => draftOf(item, defaults));
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ message: string; details: string[] } | null>(null);
  const [newSub, setNewSub] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }));

  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab" && ref.current) {
        const focusable = Array.from(ref.current.querySelectorAll<HTMLElement>("button, input, select, textarea, a[href]")).filter((el) => !el.hasAttribute("disabled"));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!d.title.trim()) {
      setErrors({ message: "Le titre est obligatoire.", details: [] });
      titleRef.current?.focus();
      return;
    }
    setBusy(true);
    setErrors(null);
    const r = await onSave(payloadOf(d), item?.id ?? null);
    setBusy(false);
    if (r.ok) onClose();
    else setErrors({ message: r.message, details: r.details });
  }

  function addSubtask() {
    const title = newSub.trim();
    if (!title) return;
    set("subtasks", [...d.subtasks, { id: Math.random().toString(36).slice(2, 10), title: title.slice(0, 200), done: false }]);
    setNewSub("");
  }

  const timedKinds = d.kind !== "homework" && d.kind !== "work-task";

  return (
    <>
      <motion.div className="fixed inset-0 z-50 bg-black/25" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} aria-hidden />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id("heading")}
        className="glass-thick fixed inset-x-2 bottom-2 z-50 flex max-h-[90dvh] flex-col outline-none md:inset-x-auto md:bottom-3 md:right-3 md:top-3 md:max-h-none md:w-[480px]"
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }}
        transition={{ type: "spring", bounce: 0, duration: 0.4 }}
      >
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 id={id("heading")} className="display text-[22px]">{item ? "Modifier" : "Nouvel élément"}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="pressable grid size-9 place-items-center rounded-full bg-fill2"><X size={18} /></button>
        </div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-4 pt-2">
            {errors ? (
              <div role="alert" className="rounded-[var(--radius-sm)] px-4 py-3 text-[13.5px]" style={{ background: "color-mix(in srgb, var(--bad) 13%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--bad) 34%, transparent)" }}>
                <div className="font-semibold">{errors.message}</div>
                {errors.details.length ? <ul className="mt-1 list-disc pl-5 text-fg2">{errors.details.map((x, i) => <li key={i}>{x}</li>)}</ul> : null}
              </div>
            ) : null}

            <div>
              <Label htmlFor={id("title")}>Titre</Label>
              <input ref={titleRef} id={id("title")} className={field} value={d.title} maxLength={200} onChange={(e) => set("title", e.target.value)} required aria-invalid={errors && !d.title.trim() ? true : undefined} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor={id("kind")}>Type</Label>
                <select id={id("kind")} className={field} value={d.kind} onChange={(e) => { const k = e.target.value as EditableKind; setD((p) => ({ ...p, kind: k, category: KIND_DEFAULT_CATEGORY[k], allDay: PERIOD_KINDS.includes(k) ? true : p.allDay })); }}>
                  {(Object.keys(KIND_LABEL) as EditableKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor={id("category")}>Catégorie</Label>
                <select id={id("category")} className={field} value={d.category} onChange={(e) => set("category", e.target.value as PlannerItem["category"])}>
                  {PLANNER_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
                </select>
              </div>
            </div>

            <div>
              <Label htmlFor={id("description")}>Description</Label>
              <textarea id={id("description")} className={`${field} min-h-[80px]`} value={d.description} maxLength={5000} onChange={(e) => set("description", e.target.value)} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor={id("subject")}>Matière</Label>
                <input id={id("subject")} className={field} value={d.subject} maxLength={120} onChange={(e) => set("subject", e.target.value)} />
              </div>
              <div>
                <Label htmlFor={id("location")}>Lieu</Label>
                <input id={id("location")} className={field} value={d.location} maxLength={300} onChange={(e) => set("location", e.target.value)} />
              </div>
            </div>

            <fieldset className="space-y-3">
              <legend className="mb-1 text-[13px] font-medium text-fg2">Dates (heure de Paris)</legend>
              <label className="flex items-center gap-2 text-[14px]">
                <input type="checkbox" checked={d.allDay} onChange={(e) => set("allDay", e.target.checked)} className="size-4 accent-[var(--tone)]" />
                Journée entière
              </label>
              {d.allDay ? (
                <div className="grid grid-cols-2 gap-3">
                  <div><Label htmlFor={id("startDay")}>Du</Label><input type="date" id={id("startDay")} className={field} value={d.startDay} onChange={(e) => set("startDay", e.target.value)} /></div>
                  <div><Label htmlFor={id("endDay")}>Au</Label><input type="date" id={id("endDay")} className={field} value={d.endDay} min={d.startDay || undefined} onChange={(e) => set("endDay", e.target.value)} /></div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div><Label htmlFor={id("start")}>Début{timedKinds ? "" : " (facultatif)"}</Label><input type="datetime-local" id={id("start")} className={field} value={d.start} onChange={(e) => set("start", e.target.value)} /></div>
                  <div><Label htmlFor={id("end")}>Fin</Label><input type="datetime-local" id={id("end")} className={field} value={d.end} min={d.start || undefined} onChange={(e) => set("end", e.target.value)} /></div>
                </div>
              )}
              <div><Label htmlFor={id("due")}>Échéance</Label><input type="datetime-local" id={id("due")} className={field} value={d.due} onChange={(e) => set("due", e.target.value)} /></div>
            </fieldset>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label htmlFor={id("priority")}>Priorité</Label>
                <select id={id("priority")} className={field} value={d.priority} onChange={(e) => set("priority", e.target.value as PlannerItem["priority"])}>
                  {(Object.keys(PRIORITY_LABEL) as Array<PlannerItem["priority"]>).map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor={id("status")}>Statut</Label>
                <select id={id("status")} className={field} value={d.status} onChange={(e) => set("status", e.target.value as PlannerItem["status"])}>
                  {(Object.keys(STATUS_LABEL) as Array<PlannerItem["status"]>).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor={id("estimate")}>Durée (min)</Label>
                <input id={id("estimate")} inputMode="numeric" type="number" min={0} className={field} value={d.estimate} onChange={(e) => set("estimate", e.target.value)} />
              </div>
            </div>

            <fieldset className="space-y-2">
              <legend className="mb-1 text-[13px] font-medium text-fg2">Répétition</legend>
              <div className="grid grid-cols-2 gap-3">
                <select aria-label="Fréquence" className={field} value={d.freq} onChange={(e) => set("freq", e.target.value as Draft["freq"])}>
                  <option value="none">Aucune</option>
                  <option value="daily">Quotidienne</option>
                  <option value="weekly">Hebdomadaire</option>
                  <option value="monthly">Mensuelle</option>
                </select>
                {d.freq !== "none" ? (
                  <label className="flex items-center gap-2 text-[14px]">
                    Toutes les
                    <input type="number" min={1} max={52} aria-label="Intervalle" className={`${field} !w-16`} value={d.interval} onChange={(e) => set("interval", e.target.value)} />
                    {d.freq === "daily" ? "j" : d.freq === "weekly" ? "sem." : "mois"}
                  </label>
                ) : null}
              </div>
              {d.freq === "weekly" ? (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jours de la semaine">
                  {WEEKDAY_OPTIONS.map((w) => {
                    const on = d.byWeekday.includes(w.value);
                    return (
                      <button key={w.value} type="button" aria-pressed={on} onClick={() => set("byWeekday", on ? d.byWeekday.filter((x) => x !== w.value) : [...d.byWeekday, w.value])} className={`pressable rounded-full px-3 py-1.5 text-[13px] font-semibold ${on ? "" : "bg-fill2 text-fg2"}`} style={on ? { background: "var(--tone)", color: "#fff" } : undefined}>
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
              {d.freq !== "none" ? (
                <div><Label htmlFor={id("until")}>Jusqu&apos;au (facultatif)</Label><input type="date" id={id("until")} className={field} value={d.until} onChange={(e) => set("until", e.target.value)} /></div>
              ) : null}
              {d.freq !== "none" && !(d.allDay ? d.startDay : d.start) ? <p className="text-[12.5px] text-warn">Indique un début : la répétition part de cette date.</p> : null}
            </fieldset>

            <fieldset>
              <legend className="mb-1 text-[13px] font-medium text-fg2">Sous-tâches</legend>
              <ul className="space-y-1.5">
                {d.subtasks.map((s) => (
                  <li key={s.id} className="flex items-center gap-2">
                    <input type="checkbox" checked={s.done} aria-label={`Sous-tâche terminée : ${s.title}`} onChange={(e) => set("subtasks", d.subtasks.map((x) => (x.id === s.id ? { ...x, done: e.target.checked } : x)))} className="size-4 flex-none accent-[var(--tone)]" />
                    <span className={`min-w-0 flex-1 text-[14px] ${s.done ? "text-fg3 line-through" : ""}`}>{s.title}</span>
                    <button type="button" aria-label={`Retirer ${s.title}`} onClick={() => set("subtasks", d.subtasks.filter((x) => x.id !== s.id))} className="pressable grid size-8 place-items-center rounded-full text-fg3"><Trash2 size={14} /></button>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex gap-2">
                <input aria-label="Nouvelle sous-tâche" placeholder="Nouvelle sous-tâche" className={field} value={newSub} onChange={(e) => setNewSub(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSubtask(); } }} />
                <button type="button" onClick={addSubtask} className={smallBtn} aria-label="Ajouter la sous-tâche"><Plus size={14} aria-hidden />Ajouter</button>
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-1 flex items-center gap-1.5 text-[13px] font-medium text-fg2"><Link2 size={13} aria-hidden />Liens et pièces jointes (adresses https)</legend>
              <ul className="space-y-2">
                {d.links.map((l, i) => (
                  <li key={i} className="grid grid-cols-[1fr_1.4fr_auto] gap-2">
                    <input aria-label="Libellé du lien" placeholder="Libellé" className={field} value={l.label} onChange={(e) => set("links", d.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                    <input aria-label="Adresse du lien" placeholder="https://" type="url" inputMode="url" className={field} value={l.url} onChange={(e) => set("links", d.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
                    <button type="button" aria-label="Retirer le lien" onClick={() => set("links", d.links.filter((_, j) => j !== i))} className="pressable grid size-10 place-items-center rounded-full text-fg3"><Trash2 size={14} /></button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => set("links", [...d.links, { label: "", url: "" }])} className={`${smallBtn} mt-2`}><Plus size={14} aria-hidden />Ajouter un lien</button>
              <p className="mt-1 text-[12px] text-fg3">Pas de téléversement : colle le lien d&apos;un fichier déjà en ligne.</p>
            </fieldset>

            <fieldset>
              <legend className="mb-1 flex items-center gap-1.5 text-[13px] font-medium text-fg2"><Bell size={13} aria-hidden />Rappels (minutes avant)</legend>
              <div className="flex flex-wrap items-center gap-2">
                {d.reminders.map((m, i) => (
                  <span key={i} className="inline-flex items-center gap-1">
                    <input type="number" min={0} aria-label="Minutes avant" className={`${field} !w-24`} value={Number.isFinite(m) ? m : ""} onChange={(e) => set("reminders", d.reminders.map((x, j) => (j === i ? Number(e.target.value) : x)))} />
                    <button type="button" aria-label="Retirer le rappel" onClick={() => set("reminders", d.reminders.filter((_, j) => j !== i))} className="pressable grid size-8 place-items-center rounded-full text-fg3"><X size={14} /></button>
                  </span>
                ))}
                <button type="button" onClick={() => set("reminders", [...d.reminders, 30])} className={smallBtn}><Plus size={14} aria-hidden />Rappel</button>
              </div>
              {/* Aucun mécanisme ne délivre encore les rappels (ni Web Push, ni tâche planifiée) : on le dit clairement. */}
              <p className="mt-1 text-[12px] text-fg3" role="note">
                {d.reminders.length
                  ? `Rappel${d.reminders.length > 1 ? "s" : ""} enregistré${d.reminders.length > 1 ? "s" : ""}, notification non active : aucune alerte ne sera envoyée pour l'instant.`
                  : "Notifications non actives : un rappel est enregistré mais ne déclenche encore aucune alerte."}
              </p>
            </fieldset>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-line px-5 pb-[calc(14px+var(--safe-bottom,0px))] pt-3">
            {item ? (
              <button type="button" onClick={() => onDelete(item)} className="pressable inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold text-bad"><Trash2 size={15} aria-hidden />Supprimer</button>
            ) : <span />}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="pressable h-11 rounded-full bg-fill2 px-4 text-[14px] font-semibold">Annuler</button>
              <button type="submit" disabled={busy} className="pressable h-11 rounded-full px-5 text-[14px] font-semibold text-white disabled:opacity-60" style={{ background: "var(--tone)" }}>{busy ? "Enregistrement" : "Enregistrer"}</button>
            </div>
          </div>
        </form>
      </motion.div>
    </>
  );
}

export type TaskPayload = ReturnType<typeof payloadOf>;
/** Champs du formulaire (valeurs préremplies : saisie rapide, devoir depuis un cours). */
export type TaskDraft = Draft;
export const tomorrowDraft = (today: string): Partial<Draft> => ({ due: `${addDays(today, 1)}T18:00` });
