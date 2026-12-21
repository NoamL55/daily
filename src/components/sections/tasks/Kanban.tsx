"use client";

import { useEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import { Chip } from "@/components/ui/Card";
import type { PlannerItem } from "@/lib/planner/schema";
import { KANBAN_COLUMNS, PRIORITY_COLOR, PRIORITY_LABEL, STATUS_LABEL } from "./labels";

type Status = PlannerItem["status"];
type Drag = { id: string; from: Status; x0: number; y0: number; dx: number; dy: number; over: Status | null };

/** Colonne sous le doigt ou la souris (la carte déplacée est ignorée : elle est elle-même sous le pointeur). */
function columnAt(x: number, y: number): Status | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const col = (el as HTMLElement).closest?.<HTMLElement>("[data-kanban-col]");
    if (col) return col.dataset.kanbanCol as Status;
  }
  return null;
}

/**
 * Kanban par statut. Glisser-déposer aux événements de pointeur (souris, doigt sur iPhone, stylet) par la poignée,
 * et au clavier : poignée sélectionnée, flèches gauche/droite pour changer de colonne. Le menu « Déplacer vers… » reste disponible.
 */
export function KanbanBoard({
  items,
  onMove,
  renderSummary,
}: {
  items: PlannerItem[];
  onMove: (id: string, status: Status) => void;
  renderSummary: (item: PlannerItem) => React.ReactNode;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [announce, setAnnounce] = useState("");
  const focusAfterMove = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // Après un déplacement au clavier, la carte change de colonne : on lui rend le focus.
  useEffect(() => {
    const id = focusAfterMove.current;
    if (!id) return;
    focusAfterMove.current = null;
    root.current?.querySelector<HTMLElement>(`[data-grip="${CSS.escape(id)}"]`)?.focus();
  });

  function move(item: PlannerItem, to: Status) {
    if (to === item.status) return;
    onMove(item.id, to);
    setAnnounce(`« ${item.title} » déplacé vers ${STATUS_LABEL[to]}`);
  }

  function onKey(e: React.KeyboardEvent, item: PlannerItem) {
    const i = KANBAN_COLUMNS.indexOf(item.status);
    const target = e.key === "ArrowRight" ? KANBAN_COLUMNS[i + 1] : e.key === "ArrowLeft" ? KANBAN_COLUMNS[i - 1] : undefined;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") e.preventDefault();
    if (!target) return;
    focusAfterMove.current = item.id;
    move(item, target);
  }

  return (
    <div ref={root}>
      <p className="sr-only" aria-live="polite">{announce}</p>
      <div className="grid gap-3 md:grid-cols-3">
        {KANBAN_COLUMNS.map((col) => {
          const list = items.filter((i) => i.status === col);
          const isOver = drag?.over === col && drag.from !== col;
          return (
            <section key={col} data-kanban-col={col} aria-label={STATUS_LABEL[col]} className="well min-h-[160px] p-2.5" style={isOver ? { boxShadow: "inset 0 0 0 2px var(--tone)" } : undefined}>
              <h3 className="title mb-2 flex items-center justify-between px-1 text-[14px]">{STATUS_LABEL[col]}<span className="num text-[12.5px] text-fg3">{list.length}</span></h3>
              <ul className="space-y-2">
                {list.map((item) => {
                  const dragging = drag?.id === item.id;
                  return (
                    <li
                      key={item.id}
                      className="glass-clear relative rounded-[var(--radius-sm)] p-2.5"
                      style={dragging ? { transform: `translate(${drag.dx}px, ${drag.dy}px) scale(1.02)`, zIndex: 30, boxShadow: "0 12px 30px rgb(0 0 0 / 0.22)", opacity: 0.95 } : undefined}
                    >
                      <div className="flex items-start gap-1.5">
                        <button
                          type="button"
                          data-grip={item.id}
                          aria-label={`Déplacer « ${item.title} » (${STATUS_LABEL[item.status]}) : glisser, ou flèches gauche et droite`}
                          className="pressable -ml-1 grid size-8 flex-none cursor-grab touch-none place-items-center rounded-full text-fg3 active:cursor-grabbing"
                          onKeyDown={(e) => onKey(e, item)}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            e.currentTarget.setPointerCapture(e.pointerId);
                            setDrag({ id: item.id, from: item.status, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, over: item.status });
                          }}
                          onPointerMove={(e) => {
                            if (!drag || drag.id !== item.id) return;
                            setDrag({ ...drag, dx: e.clientX - drag.x0, dy: e.clientY - drag.y0, over: columnAt(e.clientX, e.clientY) });
                          }}
                          onPointerUp={(e) => {
                            if (!drag || drag.id !== item.id) return;
                            const to = columnAt(e.clientX, e.clientY);
                            setDrag(null);
                            if (to) move(item, to);
                          }}
                          onPointerCancel={() => setDrag(null)}
                        >
                          <GripVertical size={16} aria-hidden />
                        </button>
                        {renderSummary(item)}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <Chip color={PRIORITY_COLOR[item.priority]}>{PRIORITY_LABEL[item.priority]}</Chip>
                        <select
                          aria-label={`Déplacer « ${item.title} » vers…`}
                          className="h-8 rounded-full bg-fill2 px-2.5 text-[12.5px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone)]"
                          value=""
                          onChange={(e) => e.target.value && move(item, e.target.value as Status)}
                        >
                          <option value="">Déplacer vers…</option>
                          {KANBAN_COLUMNS.filter((c) => c !== col).map((c) => <option key={c} value={c}>{STATUS_LABEL[c]}</option>)}
                        </select>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {!list.length ? <p className="px-1 py-4 text-center text-[12.5px] text-fg3">Dépose une carte ici</p> : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
