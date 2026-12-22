"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Check, ChevronDown, Mic, NotebookPen, Search, Square, Trash2 } from "lucide-react";
import { Card, CardHeader, Chip, Empty } from "@/components/ui/Card";
import type { CourseBlock } from "@/lib/school/blocks";
import type { CourseNote } from "@/lib/school/notes";
import { formatDateTime, formatLongDate, formatTime, todayParis } from "@/lib/time";
import { useDictation } from "./useDictation";

type Block = CourseBlock & { note: CourseNote | null };
const field = "w-full min-w-0 rounded-[var(--radius-xs)] bg-fill px-3.5 text-[16px] text-fg shadow-[inset_0_0_0_1px_var(--line)] outline-none placeholder:text-fg3 focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]";
const button = "pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-[14.5px] font-semibold disabled:opacity-60";

/** Brouillon gardé sur l'appareil : quitter l'app au milieu d'une phrase ne fait rien perdre. */
const draftKey = (id: string) => `daily-resume-${id}`;
function readDraft(id: string): { title: string; text: string } | null {
  try {
    return JSON.parse(localStorage.getItem(draftKey(id)) ?? "null");
  } catch {
    return null;
  }
}
function writeDraft(id: string, v: { title: string; text: string } | null) {
  try {
    if (v && (v.title || v.text)) localStorage.setItem(draftKey(id), JSON.stringify(v));
    else localStorage.removeItem(draftKey(id));
  } catch {
    /* stockage indisponible : le texte reste dans la page */
  }
}

function Editor({ block, onDone }: { block: Block; onDone: () => void }) {
  const router = useRouter();
  const [value, setValue] = useState(() => readDraft(block.id) ?? { title: block.note?.title ?? "", text: block.note?.text ?? "" });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const change = (v: typeof value) => {
    setValue(v);
    writeDraft(block.id, v);
  };
  const mic = useDictation(value.text, (text) => setValue((v) => {
    writeDraft(block.id, { ...v, text });
    return { ...v, text };
  }));

  async function send(method: "PUT" | "DELETE") {
    mic.stop();
    setState({ busy: true, error: null });
    try {
      const res = await fetch(method === "PUT" ? "/api/v1/school/notes" : `/api/v1/school/notes?id=${encodeURIComponent(block.note!.id)}`, method === "PUT" ? { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ courseId: block.id, ...value }) } : { method });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Enregistrement impossible");
      writeDraft(block.id, null);
      onDone();
      router.refresh();
    } catch (e) {
      setState({ busy: false, error: e instanceof Error && e.name !== "TypeError" ? e.message : "Pas de connexion. Ton texte est gardé sur cet appareil." });
    }
  }

  return (
    <form className="space-y-3 border-t border-line px-3.5 pb-4 pt-3" onSubmit={(e) => { e.preventDefault(); void send("PUT"); }}>
      <label className="block">
        <span className="label mb-1.5 block">Titre</span>
        <input className={`${field} h-11`} value={value.title} maxLength={160} placeholder="Facultatif" onChange={(e) => change({ ...value, title: e.target.value })} />
      </label>
      <label className="block">
        <span className="label mb-1.5 block">Ce que tu as vu</span>
        <textarea className={`${field} min-h-[150px] resize-y py-3 leading-relaxed`} value={value.text} maxLength={8000} required placeholder="Deux phrases suffisent." readOnly={mic.listening} onChange={(e) => change({ ...value, text: e.target.value })} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {mic.supported ? (
          <button type="button" onClick={mic.listening ? mic.stop : mic.start} aria-pressed={mic.listening} className={`${button} ${mic.listening ? "text-white" : "bg-fill2"}`} style={mic.listening ? { background: "var(--bad)" } : undefined}>
            {mic.listening ? <><Square size={15} aria-hidden />Arrêter la dictée</> : <><Mic size={17} aria-hidden />Dicter</>}
          </button>
        ) : null}
        <button type="submit" disabled={state.busy || !value.text.trim()} className={`${button} text-white`} style={{ background: "var(--accent)" }}><Check size={17} aria-hidden />{state.busy ? "Enregistrement…" : "Enregistrer"}</button>
        {block.note ? <button type="button" disabled={state.busy} onClick={() => { if (window.confirm("Supprimer ce résumé ? Il ne pourra pas être récupéré.")) void send("DELETE"); }} className={`${button} ml-auto text-bad`}><Trash2 size={16} aria-hidden />Supprimer</button> : null}
      </div>
      <p role="status" className="text-[12.5px] text-fg3">
        {state.error ?? mic.error ?? (mic.listening ? "Je t'écoute…" : mic.supported ? "La voix est transcrite par ton navigateur (Apple ou Google). DAILY ne garde que le texte." : "Pour dicter, touche le champ puis le micro de ton clavier.")}
      </p>
    </form>
  );
}

function Row({ block, open, toggle }: { block: Block; open: boolean; toggle: () => void }) {
  const n = block.note;
  // Le brouillon vit dans le navigateur : l'éditeur n'est jamais rendu par le serveur.
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  return (
    <li id={`cours-${block.id}`} className="well scroll-mt-24 overflow-hidden">
      <button type="button" aria-expanded={open} onClick={toggle} className="pressable flex w-full items-start gap-3 px-3.5 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold [overflow-wrap:anywhere]">{n?.title || block.name}</span>
          <span className="num block text-[13px] text-fg2">{n?.title ? `${block.name} · ` : ""}{formatTime(block.startAt)}–{formatTime(block.endAt)}{block.teacher ? ` · ${block.teacher}` : ""}</span>
          {n && !open ? <span className="clamp-3 mt-1 block whitespace-pre-line text-[14px] text-fg2">{n.text}</span> : null}
        </span>
        {n ? <Chip color="var(--ok)">Résumé</Chip> : <Chip color="var(--warn)">À écrire</Chip>}
        <ChevronDown size={16} className={`mt-1 flex-none text-fg3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && mounted ? <Editor block={block} onDone={toggle} /> : null}
    </li>
  );
}

export function CourseNotes({ blocks, older, focus }: { blocks: Block[]; older: CourseNote[]; focus: string | null }) {
  const [open, setOpen] = useState<string | null>(() => blocks.find((b) => focus && b.ids.includes(focus))?.id ?? null);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const all: Block[] = [...blocks, ...older.map((n) => ({ id: n.courseIds[0], ids: n.courseIds, name: n.course, startAt: n.startAt, endAt: n.endAt, teacher: null, room: null, note: n }))];
  const shown = q ? all.filter((b) => `${b.name} ${b.note?.title ?? ""} ${b.note?.text ?? ""}`.toLowerCase().includes(q)) : all;
  const days = new Map<string, Block[]>();
  for (const b of shown) {
    const d = todayParis(new Date(b.startAt));
    days.set(d, [...(days.get(d) ?? []), b]);
  }
  if (!all.length) {
    return <Card tone="planning"><Empty icon={<NotebookPen size={28} />} title="Aucun cours terminé">À la fin de chaque cours, DAILY t&apos;envoie une notification pour écrire ou dicter un petit résumé. Tes résumés seront rangés ici.</Empty></Card>;
  }
  const last = all.find((b) => b.note)?.note;
  return (
    <Card tone="planning" className="pb-5">
      <CardHeader icon={<NotebookPen size={17} />} title="Résumés de cours" meta={<span className="num">{all.filter((b) => b.note).length} écrit{all.filter((b) => b.note).length > 1 ? "s" : ""}</span>} />
      <div className="px-4 pt-3">
        <label className="well flex min-w-0 items-center gap-2 px-3 py-2">
          <Search size={15} className="flex-none text-fg3" aria-hidden />
          <span className="sr-only">Chercher dans les résumés</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher un cours ou un mot" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none md:text-[15px]" />
        </label>
        {shown.length ? null : <p className="px-1 pt-4 text-[14px] text-fg3">Aucun résumé ne contient ces mots.</p>}
        {[...days].map(([d, list]) => (
          <section key={d} className="pt-4" aria-label={formatLongDate(d)}>
            <h3 className="px-1 text-[13px] font-semibold text-fg2 first-letter:uppercase">{formatLongDate(d)}</h3>
            <ul className="mt-2 space-y-2">{list.map((b) => <Row key={b.id} block={b} open={open === b.id} toggle={() => setOpen((v) => (v === b.id ? null : b.id))} />)}</ul>
          </section>
        ))}
      </div>
      <p className="px-5 pt-3 text-[12px] text-fg3">Gardés dans ta base privée.{last ? ` Dernier résumé le ${formatDateTime(last.updatedAt)}.` : ""}</p>
    </Card>
  );
}
