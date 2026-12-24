"use client";

import { Brain, Check, Clock, Copy, Cpu, Pencil, Plus, Trash2, Undo2, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Card, CardHeader, Chip, Empty } from "@/components/ui/Card";
import { MEMORY_CATEGORIES, MEMORY_CATEGORY_KEYS, MEMORY_TEXT_MAX, memoryKey, mergeMemory, type Memory, type MemoryCategory, type MemoryEntry } from "@/lib/memory";
import { useRecords } from "@/lib/records-client";
import { SyncLine } from "./InnovationPersonal";

const BUTTON = "pressable inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-fill2 px-4 text-[14px] font-semibold disabled:opacity-50";
const FIELD = "w-full min-w-0 rounded-2xl bg-fill2 px-3 text-[16px] outline-none focus-visible:outline-2 focus-visible:outline-accent md:text-[14.5px]";
const SOURCE: Record<MemoryEntry["source"], string> = { moi: "Écrit par toi", chatgpt: "Proposé par ChatGPT", depart: "Repris de tes demandes" };

function CategorySelect({ value, onChange }: { value: MemoryCategory; onChange: (c: MemoryCategory) => void }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block px-1 text-[12.5px] text-fg3">Rubrique</span>
      <select className={`${FIELD} h-11`} value={value} onChange={(e) => onChange(e.target.value as MemoryCategory)}>
        {MEMORY_CATEGORY_KEYS.map((c) => <option key={c} value={c}>{MEMORY_CATEGORIES[c]}</option>)}
      </select>
    </label>
  );
}

function Line({ entry, save, remove }: { entry: MemoryEntry; save: (e: MemoryEntry) => void; remove: () => void }) {
  const [draft, setDraft] = useState<MemoryEntry | null>(null);
  const [confirming, setConfirming] = useState(false);
  if (draft) {
    const ready = draft.text.trim().length >= 2;
    return (
      <li className="well space-y-3 p-3.5">
        <label className="block"><span className="mb-1 block px-1 text-[12.5px] text-fg3">Information</span>
          <textarea className={`${FIELD} min-h-[84px] py-2.5`} value={draft.text} maxLength={MEMORY_TEXT_MAX} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
        </label>
        <CategorySelect value={draft.category} onChange={(category) => setDraft({ ...draft, category })} />
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!ready} className={`${BUTTON} !bg-accent !text-white`} onClick={() => { save({ ...draft, text: draft.text.trim(), status: "confirme", source: "moi" }); setDraft(null); }}><Check size={15} aria-hidden />Enregistrer</button>
          <button type="button" className={BUTTON} onClick={() => setDraft(null)}>Annuler</button>
        </div>
      </li>
    );
  }
  const pending = entry.status === "a-confirmer";
  return (
    <li className="well px-3.5 py-3">
      <p className={`text-[15px] [overflow-wrap:anywhere] ${entry.status === "perime" ? "text-fg2" : ""}`}>{entry.text}</p>
      {entry.reason ? <p className="mt-1 text-[13px] text-fg2 [overflow-wrap:anywhere]">Pourquoi : {entry.reason}</p> : null}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="mr-auto text-[12.5px] text-fg3">{pending ? `${MEMORY_CATEGORIES[entry.category]} · ` : ""}{SOURCE[entry.source]}</span>
        {pending ? <button type="button" className={`${BUTTON} !bg-accent !text-white`} onClick={() => save({ ...entry, status: "confirme" })}><Check size={15} aria-hidden />C&apos;est vrai</button> : null}
        {pending ? <button type="button" className={BUTTON} onClick={remove}><X size={15} aria-hidden />Non</button> : null}
        <button type="button" className={BUTTON} aria-label={`Modifier : ${entry.text}`} onClick={() => setDraft(entry)}><Pencil size={15} aria-hidden /></button>
        {entry.status === "confirme" ? <button type="button" className={BUTTON} aria-label={`Marquer comme dépassé : ${entry.text}`} title="Marquer comme dépassé" onClick={() => save({ ...entry, status: "perime" })}><Clock size={15} aria-hidden /></button> : null}
        {entry.status === "perime" ? <button type="button" className={BUTTON} onClick={() => save({ ...entry, status: "confirme" })}><Undo2 size={15} aria-hidden />Remettre</button> : null}
        {pending ? null : <button type="button" className={BUTTON} aria-label={confirming ? `Confirmer la suppression : ${entry.text}` : `Supprimer : ${entry.text}`} onBlur={() => setConfirming(false)} onClick={() => (confirming ? remove() : setConfirming(true))}><Trash2 size={15} aria-hidden />{confirming ? "Supprimer ?" : null}</button>}
      </div>
    </li>
  );
}

function AddForm({ add }: { add: (e: MemoryEntry) => void }) {
  const [category, setCategory] = useState<MemoryCategory>("interets");
  const [text, setText] = useState("");
  const ready = text.trim().length >= 2;
  return (
    <form className="well grid gap-3 p-3.5 md:grid-cols-[220px_1fr_auto] md:items-end" onSubmit={(e) => { e.preventDefault(); if (!ready) return; add({ category, text: text.trim(), status: "confirme", source: "moi" }); setText(""); }}>
      <CategorySelect value={category} onChange={setCategory} />
      <label className="block min-w-0"><span className="mb-1 block px-1 text-[12.5px] text-fg3">Information</span>
        <input className={`${FIELD} h-11`} value={text} maxLength={MEMORY_TEXT_MAX} placeholder="Ce que ChatGPT doit savoir" onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit" disabled={!ready} className={`${BUTTON} !bg-accent !text-white`}><Plus size={16} aria-hidden />Ajouter</button>
    </form>
  );
}

/** Ce que ChatGPT reçoit, sa version à copier, et la copie facultative dans le dépôt privé. */
function Sharing({ copyOn, setCopy }: { copyOn: boolean; setCopy: (on: boolean) => void }) {
  const [text, setText] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  async function copy() {
    setMessage("Préparation…");
    const res = await fetch("/api/v1/memory", { cache: "no-store" }).catch(() => null);
    const body = (res?.ok ? await res.json().catch(() => null) : null) as { texte: string } | null;
    if (!body) return setMessage("La mémoire ne répond pas. Réessaie dans un instant.");
    setText(body.texte);
    const ok = await navigator.clipboard.writeText(body.texte).then(() => true, () => false);
    setMessage(ok ? "Copié. Colle-le dans les instructions de ta tâche ChatGPT." : "Copie impossible : sélectionne le texte ci-dessous.");
  }
  return (
    <Card tone="dars" className="mt-3 pb-5" label="Partage avec ChatGPT">
      <CardHeader icon={<Copy size={17} />} title="Partage avec ChatGPT" />
      <div className="space-y-3 px-4 pt-3 md:px-5">
        <p className="text-[14px] text-fg2">Le connecteur DAILY lit cette mémoire tout seul au début de chaque journal, si tu l&apos;as accepté à la connexion. Les deux options suivantes ne servent que s&apos;il n&apos;est pas disponible.</p>
        <div className="well p-3.5">
          <p className="text-[14.5px] font-semibold">Version courte à coller</p>
          <p className="mt-0.5 text-[13.5px] text-fg2">Seulement ce que tu as confirmé, et tes appareils.</p>
          <button type="button" onClick={() => void copy()} className={`${BUTTON} mt-2.5`}><Copy size={15} aria-hidden />Copier pour ChatGPT</button>
          {message ? <p role="status" className="mt-2 text-[13px] text-fg2">{message}</p> : null}
          {text ? <pre className="mt-2 max-h-72 select-text overflow-auto whitespace-pre-wrap rounded-2xl bg-fill p-3 text-[13px] [overflow-wrap:anywhere]" tabIndex={0}>{text}</pre> : null}
        </div>
        <label className="well flex min-h-11 items-start gap-3 p-3.5">
          <input type="checkbox" className="mt-1 size-5 flex-none accent-[var(--accent)]" checked={copyOn} onChange={(e) => setCopy(e.target.checked)} />
          <span><span className="block text-[14.5px] font-semibold">Déposer une copie dans mon dépôt privé</span>
            <span className="mt-0.5 block text-[13.5px] text-fg2">Pour un ChatGPT qui ne lit que GitHub. À savoir : GitHub garde l&apos;historique, donc une information supprimée ici reste dans les anciennes versions du dépôt.</span></span>
        </label>
      </div>
    </Card>
  );
}

export function MemoryBoard({ start, machines, writable }: { start: Memory; machines: string[]; writable: boolean }) {
  const { records, set, status, pending } = useRecords("memoire");
  const options = useRecords("options");
  const memory = useMemo(() => mergeMemory(start, Object.fromEntries(Object.entries(records).map(([k, r]) => [k, r.value]))), [start, records]);
  const all = Object.entries(memory);
  const waiting = all.filter(([, e]) => e.status === "a-confirmer");
  const past = all.filter(([, e]) => e.status === "perime");
  const line = ([key, entry]: [string, MemoryEntry]) => <Line key={key} entry={entry} save={(e) => set(key, e)} remove={() => set(key, null)} />;
  return (
    <>
      {waiting.length ? (
        <Card tone="motivation" className="mb-3 pb-5" label="À confirmer">
          <CardHeader icon={<Brain size={17} />} title="À confirmer" />
          <p className="px-5 pt-2 text-[14px] text-fg2">ChatGPT pense avoir compris ceci. Rien ne compte tant que tu n&apos;as pas dit oui.</p>
          <ul className="space-y-2 px-4 pt-3 md:px-5">{waiting.map(line)}</ul>
        </Card>
      ) : null}
      <Card tone="dars" className="pb-5" label="Ce que ChatGPT sait">
        <CardHeader icon={<Brain size={17} />} title="Ce que ChatGPT sait" />
        <div className="space-y-5 px-4 pt-3 md:px-5">
          {writable ? <AddForm add={(e) => set(memoryKey(e.category, e.text), e)} /> : <p role="alert" className="text-[14px] text-fg2">Base de données absente : les changements restent sur cet appareil.</p>}
          {MEMORY_CATEGORY_KEYS.map((c) => {
            const list = all.filter(([, e]) => e.category === c && e.status === "confirme");
            return list.length ? (
              <section key={c} aria-labelledby={`memoire-${c}`}>
                <h3 id={`memoire-${c}`} className="mb-2 flex items-center gap-2 text-[15px] font-semibold">{MEMORY_CATEGORIES[c]}<Chip>{list.length}</Chip></h3>
                <ul className="grid gap-2 lg:grid-cols-2">{list.map(line)}</ul>
              </section>
            ) : null;
          })}
          {all.length ? null : <Empty icon={<Brain size={26} />} title="Rien pour l'instant">Ajoute un goût, un projet ou un sujet que tu ne veux plus voir.</Empty>}
          <p className="flex flex-wrap items-center gap-2 text-[14px] text-fg2"><Cpu size={16} aria-hidden />{machines.length ? `Appareils : ${machines.join(", ")}.` : "Aucun appareil déclaré."} <Link href="/reglages#materiel" className="underline underline-offset-2">Modifier dans Réglages</Link></p>
          {past.length ? (
            <details>
              <summary className="min-h-11 cursor-pointer py-2.5 text-[14.5px] font-semibold">Informations dépassées ({past.length})</summary>
              <ul className="space-y-2 pt-1">{past.map(line)}</ul>
            </details>
          ) : null}
          <SyncLine status={status} pending={pending} />
        </div>
      </Card>
      <Sharing copyOn={(options.records.memoire?.value as { copy?: boolean } | null | undefined)?.copy === true} setCopy={(copy) => options.set("memoire", { copy })} />
    </>
  );
}
