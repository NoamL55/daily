"use client";

import { useId, useState } from "react";
import { Sparkles } from "lucide-react";
import { parseQuickTask, type QuickTask } from "@/lib/planner/quick";
import { formatLongDate } from "@/lib/time";
import { CATEGORY_LABEL, KIND_LABEL } from "./labels";
import { DEFAULT_DUE_TIME, quickToDraft } from "./prefill";
import type { TaskDraft } from "./TaskSheet";

/**
 * Saisie rapide : « Rendre mon projet vendredi à 18h ». DAILY propose titre, date, heure et type ;
 * rien n'est enregistré avant que l'utilisateur vérifie le formulaire et le valide.
 */
export function QuickAdd({ today, onPropose }: { today: string; onPropose: (draft: Partial<TaskDraft>) => void }) {
  const [text, setText] = useState("");
  const uid = useId();
  const proposal: QuickTask | null = text.trim().length >= 2 ? parseQuickTask(text, today) : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!proposal) return;
    onPropose(quickToDraft(proposal));
    setText("");
  }

  return (
    <form onSubmit={submit} className="mt-3" aria-label="Ajout rapide">
      <label htmlFor={`${uid}-q`} className="mb-1 block text-[13px] font-medium text-fg2">Ajout rapide</label>
      <div className="flex gap-2">
        <input
          id={`${uid}-q`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ex. : Rendre mon projet vendredi à 18h"
          maxLength={200}
          enterKeyHint="done"
          autoComplete="off"
          aria-describedby={`${uid}-p`}
          className="well h-11 min-w-0 flex-1 px-3 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone)]"
        />
        <button type="submit" disabled={!proposal} className="pressable inline-flex h-11 flex-none items-center gap-1.5 rounded-full bg-fill2 px-4 text-[14px] font-semibold disabled:opacity-50">
          <Sparkles size={15} aria-hidden />Vérifier
        </button>
      </div>
      <p id={`${uid}-p`} aria-live="polite" className="mt-1.5 min-h-[18px] text-[12.5px] text-fg2">
        {proposal ? (
          <>
            Proposition : <strong className="font-semibold">{proposal.title}</strong>
            {" · "}{KIND_LABEL[proposal.kind]} ({CATEGORY_LABEL[proposal.category]})
            {" · "}{proposal.date ? `${proposal.kind === "appointment" ? "le" : "pour le"} ${formatLongDate(proposal.date)}` : "sans date"}
            {proposal.date ? (proposal.time ? ` à ${proposal.time.replace(":", " h ")}` : proposal.kind === "appointment" ? " (journée entière)" : ` (heure non précisée : ${DEFAULT_DUE_TIME} par défaut)`) : ""}
            . Tu pourras tout corriger avant d&apos;enregistrer.
          </>
        ) : (
          "Jours relatifs (demain, vendredi, dans 3 jours), dates (12/01, 12 janvier) et heures (18h, 18h30, 9:15) sont reconnus."
        )}
      </p>
    </form>
  );
}
