"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { memoryKey, opinionText } from "@/lib/memory";
import { useRecords } from "@/lib/records-client";

/** « Plus » ou « moins » de sujets comme celui-ci : noté dans la mémoire, lu par ChatGPT le lendemain. Un second appui retire l'avis. */
export function OpinionButtons({ title, section }: { title: string; section: string }) {
  const { records, set } = useRecords("memoire");
  const key = (more: boolean) => memoryKey("avis", opinionText(more, title, section));
  const given = (more: boolean) => Boolean(records[key(more)]?.value);
  function choose(more: boolean) {
    const again = given(more);
    if (given(!more)) set(key(!more), null);
    set(key(more), again ? null : { category: "avis", text: opinionText(more, title, section), status: "confirme", source: "moi" });
  }
  return (
    <span role="group" aria-label="Ton avis sur ce sujet" className="inline-flex flex-wrap gap-2">
      {([[true, "Plus comme ça", ThumbsUp], [false, "Moins comme ça", ThumbsDown]] as const).map(([more, label, Icon]) => (
        <button key={label} type="button" aria-pressed={given(more)} onClick={() => choose(more)} className={`pressable inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium ${given(more) ? "bg-accent text-white" : "bg-fill2 text-fg"}`}>
          <Icon size={15} aria-hidden />{label}
        </button>
      ))}
    </span>
  );
}
