"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Columns3, List, Plus, Repeat } from "lucide-react";
import { Chip, Empty } from "@/components/ui/Card";
import { useNow } from "@/components/ui/Live";
import { PLANNER_CATEGORIES, type PlannerItem } from "@/lib/planner/schema";
import { addDays, formatDateTime, formatDuration } from "@/lib/time";
import { MONTHS, WEEKDAYS_SHORT, daysBetween, mondayOf, parisDate } from "../agenda/shared";
import { apiErrorMessage } from "../agenda/MygesBanner";
import { CATEGORY_COLOR, CATEGORY_LABEL, KANBAN_COLUMNS, KIND_LABEL, PRIORITY_COLOR, PRIORITY_LABEL, STATUS_LABEL, sortKey, type EditableKind } from "./labels";
import { TaskSheet, type SaveResult, type TaskPayload } from "./TaskSheet";

export type TasksView = "liste" | "calendrier" | "kanban";

const VIEWS: Array<{ id: TasksView; label: string; icon: React.ReactNode }> = [
  { id: "liste", label: "Liste", icon: <List size={14} aria-hidden /> },
  { id: "calendrier", label: "Calendrier", icon: <CalendarDays size={14} aria-hidden /> },
  { id: "kanban", label: "Kanban", icon: <Columns3 size={14} aria-hidden /> },
];

const selectCls = "well h-9 px-3 text-[13.5px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone)]";

function whenOf(i: PlannerItem): string {
  if (i.dueAt) return `Échéance ${formatDateTime(i.dueAt)}`;
  if (i.startAt) return i.allDay ? `Le ${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" }).format(new Date(i.startAt))}` : formatDateTime(i.startAt);
  return "Sans date";
}

function TaskSummary({ item, today }: { item: PlannerItem; today: string }) {
  const now = useNow(60_000);
  const done = item.subtasks.filter((s) => s.done).length;
  const overdue = Boolean(now && item.dueAt && item.status !== "done" && item.status !== "cancelled" && Date.parse(item.dueAt) < now.getTime() && parisDate(item.dueAt) <= today);
  return (
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="size-2 flex-none rounded-full" style={{ background: CATEGORY_COLOR[item.category] }} aria-hidden />
        <span className={`min-w-0 font-semibold ${item.status === "done" || item.status === "cancelled" ? "text-fg3 line-through" : ""}`}>{item.title}</span>
        {item.recurrence ? <Repeat size={12} className="text-fg3" aria-label="Récurrent" /> : null}
      </span>
      <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12.5px] text-fg2">
        <span>{KIND_LABEL[item.kind as EditableKind] ?? item.kind}</span>
        <span className={overdue ? "font-semibold text-bad" : ""}>{overdue ? "En retard · " : ""}{whenOf(item)}</span>
        {item.subject ? <span>{item.subject}</span> : null}
        {item.estimateMinutes ? <span>{formatDuration(item.estimateMinutes)}</span> : null}
        {item.subtasks.length ? <span className="num">{done}/{item.subtasks.length} sous-tâches</span> : null}
      </span>
    </span>
  );
}

/** Gestion des devoirs, rendez-vous, tâches et projets : liste, calendrier et kanban. */
export function TasksClient({ initial, view, today }: { initial: PlannerItem[]; view: TasksView; today: string }) {
  const [items, setItems] = useState<PlannerItem[]>(initial);
  const [sheet, setSheet] = useState<{ open: boolean; item: PlannerItem | null }>({ open: false, item: null });
  const [toast, setToast] = useState<{ text: string; undo?: () => void; bad?: boolean } | null>(null);
  const [kind, setKind] = useState<string>("");
  const [category, setCategory] = useState<string>("");
  const [priority, setPriority] = useState<string>("");
  const [showDone, setShowDone] = useState(false);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [dragOver, setDragOver] = useState<string | null>(null);

  const closeSheet = useCallback(() => setSheet({ open: false, item: null }), []);

  const filtered = useMemo(
    () =>
      items
        .filter((i) => i.kind !== "course-note")
        .filter((i) => (!kind || i.kind === kind) && (!category || i.category === category) && (!priority || i.priority === priority))
        .sort((a, b) => sortKey(a) - sortKey(b)),
    [items, kind, category, priority],
  );

  async function save(payload: TaskPayload, id: string | null): Promise<SaveResult> {
    try {
      const res = await fetch(id ? `/api/v1/planner/${id}` : "/api/v1/planner", { method: id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!res.ok) {
        const e = await apiErrorMessage(res, res.status === 503 ? "Base de données indisponible" : "Enregistrement impossible");
        return { ok: false, ...e };
      }
      const saved = (await res.json()) as PlannerItem;
      setItems((prev) => (id ? prev.map((x) => (x.id === id ? saved : x)) : [...prev, saved]));
      setToast({ text: id ? "Modifications enregistrées" : "Élément créé" });
      return { ok: true };
    } catch {
      return { ok: false, message: "Réseau indisponible : rien n'a été enregistré.", details: [] };
    }
  }

  /** Mise à jour optimiste ; retour en arrière si la requête échoue. */
  async function patch(id: string, change: Partial<PlannerItem>) {
    const before = items.find((x) => x.id === id);
    if (!before) return;
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...change } : x)));
    try {
      const res = await fetch(`/api/v1/planner/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) });
      if (!res.ok) throw new Error((await apiErrorMessage(res, "Modification refusée")).message);
      const saved = (await res.json()) as PlannerItem;
      setItems((prev) => prev.map((x) => (x.id === id ? saved : x)));
    } catch (error) {
      setItems((prev) => prev.map((x) => (x.id === id ? before : x)));
      setToast({ text: `Modification annulée : ${error instanceof Error ? error.message : "erreur"}`, bad: true });
    }
  }

  async function remove(item: PlannerItem) {
    closeSheet();
    setItems((prev) => prev.filter((x) => x.id !== item.id));
    try {
      const res = await fetch(`/api/v1/planner/${item.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await apiErrorMessage(res, "Suppression refusée")).message);
      setToast({
        text: `« ${item.title} » supprimé`,
        undo: async () => {
          setToast(null);
          const r = await fetch(`/api/v1/planner/${item.id}`, { method: "POST" }).catch(() => null);
          if (r?.ok) {
            setItems((prev) => [...prev, item]);
            setToast({ text: "Suppression annulée" });
          } else setToast({ text: "Impossible d'annuler la suppression", bad: true });
        },
      });
    } catch (error) {
      setItems((prev) => [...prev, item]);
      setToast({ text: `Suppression impossible : ${error instanceof Error ? error.message : "erreur"}`, bad: true });
    }
  }

  const open = (item: PlannerItem | null) => setSheet({ open: true, item });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Vues des tâches" className="flex gap-1.5">
          {VIEWS.map((v) => (
            <Link key={v.id} href={`/taches?vue=${v.id}`} aria-current={view === v.id ? "page" : undefined} className={`pressable inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold ${view === v.id ? "" : "bg-fill2 text-fg2"}`} style={view === v.id ? { background: "var(--tone)", color: "#fff" } : undefined}>
              {v.icon}{v.label}
            </Link>
          ))}
        </nav>
        <button type="button" onClick={() => open(null)} className="pressable inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold text-white" style={{ background: "var(--tone)" }}>
          <Plus size={16} aria-hidden />Nouveau
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Filtres">
        <select aria-label="Filtrer par type" className={selectCls} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Tous les types</option>
          {(Object.keys(KIND_LABEL) as EditableKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <select aria-label="Filtrer par catégorie" className={selectCls} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Toutes les catégories</option>
          {PLANNER_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </select>
        <select aria-label="Filtrer par priorité" className={selectCls} value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">Toutes les priorités</option>
          {(Object.keys(PRIORITY_LABEL) as Array<PlannerItem["priority"]>).map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
        </select>
        {view === "liste" ? (
          <label className="inline-flex items-center gap-2 text-[13.5px] text-fg2">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} className="size-4 accent-[var(--tone)]" />
            Afficher les terminés
          </label>
        ) : null}
        <span className="text-[12.5px] text-fg3">Tri par échéance</span>
      </div>

      <div className="mt-4">
        {view === "kanban" ? (
          <div className="grid gap-3 md:grid-cols-3">
            {KANBAN_COLUMNS.map((col) => {
              const list = filtered.filter((i) => i.status === col);
              return (
                <section
                  key={col}
                  aria-label={STATUS_LABEL[col]}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(col); }}
                  onDragLeave={() => setDragOver((c) => (c === col ? null : c))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(null);
                    const id = e.dataTransfer.getData("text/plain");
                    const it = items.find((x) => x.id === id);
                    if (it && it.status !== col) void patch(id, { status: col });
                  }}
                  className="well min-h-[160px] p-2.5"
                  style={dragOver === col ? { boxShadow: "inset 0 0 0 2px var(--tone)" } : undefined}
                >
                  <h3 className="title mb-2 flex items-center justify-between px-1 text-[14px]">{STATUS_LABEL[col]}<span className="num text-[12.5px] text-fg3">{list.length}</span></h3>
                  <ul className="space-y-2">
                    {list.map((item) => (
                      <li
                        key={item.id}
                        draggable
                        onDragStart={(e) => { e.dataTransfer.setData("text/plain", item.id); e.dataTransfer.effectAllowed = "move"; }}
                        className="glass-clear cursor-grab rounded-[var(--radius-sm)] p-2.5 active:cursor-grabbing"
                      >
                        <button type="button" onClick={() => open(item)} className="pressable flex w-full text-left"><TaskSummary item={item} today={today} /></button>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <Chip color={PRIORITY_COLOR[item.priority]}>{PRIORITY_LABEL[item.priority]}</Chip>
                          <select
                            aria-label={`Déplacer « ${item.title} » vers…`}
                            className="h-8 rounded-full bg-fill2 px-2.5 text-[12.5px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone)]"
                            value=""
                            onChange={(e) => e.target.value && void patch(item.id, { status: e.target.value as PlannerItem["status"] })}
                          >
                            <option value="">Déplacer vers…</option>
                            {KANBAN_COLUMNS.filter((c) => c !== col).map((c) => <option key={c} value={c}>{STATUS_LABEL[c]}</option>)}
                          </select>
                        </div>
                      </li>
                    ))}
                  </ul>
                  {!list.length ? <p className="px-1 py-4 text-center text-[12.5px] text-fg3">Dépose une carte ici</p> : null}
                </section>
              );
            })}
          </div>
        ) : view === "calendrier" ? (
          <MonthCalendar items={filtered} month={month} setMonth={setMonth} today={today} onOpen={open} />
        ) : (
          <TaskList items={filtered.filter((i) => showDone || (i.status !== "done" && i.status !== "cancelled"))} today={today} onOpen={open} onToggle={(i) => void patch(i.id, { status: i.status === "done" ? "todo" : "done" })} />
        )}
      </div>

      <TaskSheet open={sheet.open} item={sheet.item} onClose={closeSheet} onSave={save} onDelete={(i) => void remove(i)} />

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+var(--safe-bottom,0px))] z-40 flex justify-center px-3 md:bottom-6">
        {toast ? (
          <div className="glass-thick pointer-events-auto flex items-center gap-3 px-4 py-2.5 text-[14px]" role={toast.bad ? "alert" : "status"}>
            <span className={toast.bad ? "text-bad" : ""}>{toast.text}</span>
            {toast.undo ? <button type="button" onClick={toast.undo} className="pressable rounded-full bg-fill2 px-3 py-1 text-[13.5px] font-semibold">Annuler</button> : null}
            <button type="button" onClick={() => setToast(null)} aria-label="Fermer le message" className="pressable text-fg3">×</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function TaskList({ items, today, onOpen, onToggle }: { items: PlannerItem[]; today: string; onOpen: (i: PlannerItem) => void; onToggle: (i: PlannerItem) => void }) {
  if (!items.length) return <Empty icon={<ClipboardList size={26} />} title="Aucun élément">Crée un devoir, un rendez-vous ou une tâche avec le bouton « Nouveau ».</Empty>;
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item.id} className="well flex items-start gap-3 px-3.5 py-3">
          <input type="checkbox" checked={item.status === "done"} onChange={() => onToggle(item)} aria-label={`Marquer « ${item.title} » comme ${item.status === "done" ? "à faire" : "terminé"}`} className="mt-1 size-[18px] flex-none accent-[var(--tone)]" />
          <button type="button" onClick={() => onOpen(item)} className="pressable flex min-w-0 flex-1 text-left"><TaskSummary item={item} today={today} /></button>
          <Chip color={PRIORITY_COLOR[item.priority]}>{PRIORITY_LABEL[item.priority]}</Chip>
        </li>
      ))}
    </ul>
  );
}

function MonthCalendar({ items, month, setMonth, today, onOpen }: { items: PlannerItem[]; month: string; setMonth: (m: string) => void; today: string; onOpen: (i: PlannerItem) => void }) {
  const first = `${month}-01`;
  const days = daysBetween(mondayOf(first), 42).filter((d, i) => i < 35 || d.slice(0, 7) === month);
  const shift = (n: number) => {
    const [y, m] = month.split("-").map(Number);
    setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7));
  };
  const byDay = new Map<string, PlannerItem[]>();
  for (const i of items) {
    const when = i.dueAt ?? i.startAt;
    if (!when) continue;
    const d = parisDate(when);
    byDay.set(d, [...(byDay.get(d) ?? []), i]);
  }
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="title text-[16px] capitalize">{MONTHS[Number(month.slice(5)) - 1]} {month.slice(0, 4)}</h3>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => shift(-1)} aria-label="Mois précédent" className="pressable grid size-9 place-items-center rounded-full bg-fill2"><ChevronLeft size={17} /></button>
          <button type="button" onClick={() => setMonth(today.slice(0, 7))} className="pressable rounded-full bg-fill2 px-3.5 text-[13.5px] font-semibold">Aujourd&apos;hui</button>
          <button type="button" onClick={() => shift(1)} aria-label="Mois suivant" className="pressable grid size-9 place-items-center rounded-full bg-fill2"><ChevronRight size={17} /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[12px] text-fg3">{WEEKDAYS_SHORT.map((w) => <span key={w}>{w}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const list = byDay.get(d) ?? [];
          return (
            <div key={d} className={`well min-h-[70px] p-1 md:min-h-[104px] ${d.slice(0, 7) !== month ? "opacity-45" : ""}`} style={d === today ? { boxShadow: "inset 0 0 0 1.5px var(--tone)" } : undefined}>
              <span className="num px-0.5 text-[12.5px] font-semibold" style={d === today ? { color: "var(--tone)" } : undefined}>{Number(d.slice(8))}</span>
              <ul className="mt-0.5 space-y-0.5">
                {list.slice(0, 3).map((i) => (
                  <li key={i.id}>
                    <button type="button" onClick={() => onOpen(i)} className={`pressable block w-full truncate rounded px-1 text-left text-[11px] ${i.status === "done" ? "line-through opacity-60" : ""}`} style={{ background: `color-mix(in srgb, ${CATEGORY_COLOR[i.category]} 22%, transparent)` }} title={i.title}>
                      {i.title}
                    </button>
                  </li>
                ))}
                {list.length > 3 ? <li className="px-1 text-[11px] text-fg3">+ {list.length - 3}</li> : null}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[12.5px] text-fg3">Chaque élément est placé à son échéance, sinon à son début. Les répétitions sont visibles dans l&apos;<Link href={`/agenda?vue=mois&date=${addDays(first, 0)}`} className="underline underline-offset-2">agenda</Link>.</p>
    </div>
  );
}
