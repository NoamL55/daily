"use client";

import { useId, useMemo, useState } from "react";
import { BarChart3, ChevronDown, Download, EyeOff, GripVertical, Layers, Pencil, Plus, Settings2, Target, Trash2 } from "lucide-react";
import { ChartEngine } from "@/components/charts/ChartEngine";
import { Card, CardHeader, Chip, Empty, Stat } from "@/components/ui/Card";
import { DEFAULT_WEIGHTING, ENTRY_KINDS, KIND_LABELS, WEIGHTING_PRESETS, buildGradeBook, datedEntries, describeWeighting, neededGrade, type BlockView, type EntryKind, type GradeBlock, type GradeEntry, type GradeSubject, type SubjectResult, type Weighting } from "@/lib/grades/compute";
import type { Chart } from "@/lib/schema/briefing";
import { formatDateTime } from "@/lib/time";
import { GradesTable } from "./GradesTable";
import { avgColor, fmtAvg } from "./shared";

export type GradeStateDto = { blocks: GradeBlock[]; subjects: GradeSubject[]; entries: GradeEntry[]; weighting: Weighting };

const field = "well w-full px-3 py-2 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone)]";
const smallBtn = "pressable inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3 py-1.5 text-[13px] font-semibold disabled:opacity-50";
const mainBtn = "pressable inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-white disabled:opacity-50";
const API = "/api/v1/school/grades";

type Feedback = { text: string; bad: boolean; details?: string[] } | null;
type Mutate = (method: "POST" | "PATCH" | "DELETE" | "PUT", path: string, body?: unknown, success?: string) => Promise<boolean>;

const numOrNull = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));

/* ---------- Pondération ---------- */

function presetId(w: Weighting | null): string {
  if (!w) return "inherit";
  if (w.mode === "custom") return "custom";
  return WEIGHTING_PRESETS.find((p) => JSON.stringify(p.weighting) === JSON.stringify(w))?.id ?? (w.mode === "cc-exam" ? "cc-free" : "equal");
}

function WeightingEditor({ value, inherit, onSave, busy }: { value: Weighting | null; inherit?: Weighting; onSave: (w: Weighting | null) => void; busy: boolean }) {
  const id = useId();
  const [choice, setChoice] = useState(presetId(value));
  const [cc, setCc] = useState(value?.mode === "cc-exam" ? String(value.ccPercent) : "50");
  const [percents, setPercents] = useState<Record<EntryKind, string>>(() => Object.fromEntries(ENTRY_KINDS.map((k) => [k, value?.mode === "custom" ? String(value.percents[k] ?? "") : ""])) as Record<EntryKind, string>);
  const sum = ENTRY_KINDS.reduce((s, k) => s + (Number(percents[k].replace(",", ".")) || 0), 0);
  const ccNum = Number(cc.replace(",", "."));
  const candidate: Weighting | null | undefined =
    choice === "inherit" ? null
    : choice === "custom" ? (Math.abs(sum - 100) < 0.01 ? { mode: "custom", percents: Object.fromEntries(ENTRY_KINDS.filter((k) => Number(percents[k].replace(",", ".")) > 0).map((k) => [k, Number(percents[k].replace(",", "."))])) } : undefined)
    : choice === "cc-free" ? (Number.isFinite(ccNum) && ccNum >= 0 && ccNum <= 100 ? { mode: "cc-exam", ccPercent: ccNum } : undefined)
    : WEIGHTING_PRESETS.find((p) => p.id === choice)?.weighting;
  return (
    <div className="space-y-2">
      <label htmlFor={`${id}-mode`} className="block text-[12.5px] text-fg3">Pondération</label>
      <select id={`${id}-mode`} className={field} value={choice} onChange={(e) => setChoice(e.target.value)}>
        {inherit ? <option value="inherit">Réglage global ({describeWeighting(inherit)})</option> : null}
        {WEIGHTING_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        <option value="cc-free">CC / partiel, pourcentage libre</option>
        <option value="custom">Pourcentages par type de note</option>
      </select>
      {choice === "cc-free" ? (
        <div className="flex items-center gap-2 text-[13.5px]">
          <label htmlFor={`${id}-cc`}>Contrôle continu</label>
          <input id={`${id}-cc`} inputMode="decimal" className={`${field} !w-20`} value={cc} onChange={(e) => setCc(e.target.value)} />
          <span className="text-fg3">% · partiel {Number.isFinite(ccNum) ? Math.max(0, 100 - ccNum) : "?"} %</span>
        </div>
      ) : null}
      {choice === "custom" ? (
        <div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ENTRY_KINDS.map((k) => (
              <label key={k} className="text-[12.5px] text-fg3">
                {KIND_LABELS[k]} (%)
                <input inputMode="decimal" className={field} value={percents[k]} onChange={(e) => setPercents((p) => ({ ...p, [k]: e.target.value }))} />
              </label>
            ))}
          </div>
          <p className={`mt-1 text-[12.5px] ${Math.abs(sum - 100) < 0.01 ? "text-fg3" : "text-warn"}`}>Total : {sum.toLocaleString("fr-FR")} % (doit faire 100 %). Un type sans note est exclu et les autres poids sont renormalisés.</p>
        </div>
      ) : null}
      <button type="button" className={mainBtn} style={{ background: "var(--tone)" }} disabled={busy || candidate === undefined} onClick={() => candidate !== undefined && onSave(candidate)}>Enregistrer la pondération</button>
    </div>
  );
}

/* ---------- Notes ---------- */

type EntryDraft = { label: string; kind: EntryKind; value: string; outOf: string; weight: string; date: string };
const emptyDraft: EntryDraft = { label: "", kind: "cc", value: "", outOf: "20", weight: "", date: "" };

function EntryForm({ initial, mygesLocked, onSubmit, onCancel, busy }: { initial: EntryDraft; mygesLocked?: boolean; onSubmit: (d: EntryDraft) => void; onCancel?: () => void; busy: boolean }) {
  const id = useId();
  const [d, setD] = useState(initial);
  const set = <K extends keyof EntryDraft>(k: K, v: EntryDraft[K]) => setD((p) => ({ ...p, [k]: v }));
  return (
    <form
      className="grid grid-cols-2 gap-2 sm:grid-cols-6"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(d);
      }}
    >
      <label className="col-span-2 text-[12px] text-fg3" htmlFor={`${id}-l`}>Intitulé<input id={`${id}-l`} className={field} value={d.label} maxLength={120} required onChange={(e) => set("label", e.target.value)} /></label>
      <label className="text-[12px] text-fg3" htmlFor={`${id}-k`}>Type<select id={`${id}-k`} className={field} value={d.kind} onChange={(e) => set("kind", e.target.value as EntryKind)}>{ENTRY_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}</select></label>
      <label className="text-[12px] text-fg3" htmlFor={`${id}-v`}>Note<input id={`${id}-v`} inputMode="decimal" className={field} value={d.value} required disabled={mygesLocked} onChange={(e) => set("value", e.target.value)} /></label>
      <label className="text-[12px] text-fg3" htmlFor={`${id}-o`}>Sur<input id={`${id}-o`} inputMode="decimal" className={field} value={d.outOf} disabled={mygesLocked} onChange={(e) => set("outOf", e.target.value)} /></label>
      <label className="text-[12px] text-fg3" htmlFor={`${id}-w`}>Poids<input id={`${id}-w`} inputMode="decimal" placeholder="1" className={field} value={d.weight} onChange={(e) => set("weight", e.target.value)} /></label>
      <label className="col-span-2 text-[12px] text-fg3 sm:col-span-2" htmlFor={`${id}-d`}>Date<input id={`${id}-d`} type="date" className={field} value={d.date} onChange={(e) => set("date", e.target.value)} /></label>
      <div className="col-span-2 flex items-end gap-2 sm:col-span-4">
        <button type="submit" className={mainBtn} style={{ background: "var(--tone)" }} disabled={busy}>Enregistrer</button>
        {onCancel ? <button type="button" className={smallBtn} onClick={onCancel}>Annuler</button> : null}
        {mygesLocked ? <span className="text-[12px] text-fg3">Note MyGES : valeur non modifiable.</span> : null}
      </div>
    </form>
  );
}

function draftBody(d: EntryDraft, withValue: boolean) {
  return {
    label: d.label.trim(),
    kind: d.kind,
    ...(withValue ? { value: numOrNull(d.value), outOf: numOrNull(d.outOf) ?? 20 } : {}),
    weight: numOrNull(d.weight),
    date: d.date || null,
  };
}

function EntryRow({ e, mutate, busy }: { e: GradeEntry; mutate: Mutate; busy: boolean }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <li className="py-2">
        <EntryForm
          busy={busy}
          mygesLocked={e.source === "myges"}
          initial={{ label: e.label, kind: e.kind, value: String(e.value), outOf: String(e.outOf), weight: e.weight === null ? "" : String(e.weight), date: e.date ?? "" }}
          onCancel={() => setEditing(false)}
          onSubmit={async (d) => {
            if (await mutate("PATCH", `${API}/notes/${e.id}`, draftBody(d, e.source !== "myges"), "Note modifiée")) setEditing(false);
          }}
        />
      </li>
    );
  }
  return (
    <li className="flex items-center gap-2 py-1.5 text-[13.5px]">
      <span className="min-w-0 flex-1">
        <span className="block min-w-0 break-words">{e.label}</span>
        <span className="block text-[12px] text-fg3">{KIND_LABELS[e.kind]}{e.weight !== null ? ` · poids ${e.weight}` : ""}{e.date ? ` · ${new Date(`${e.date}T12:00:00Z`).toLocaleDateString("fr-FR")}` : ""}</span>
      </span>
      <Chip color={e.source === "myges" ? "#4c8dff" : "#94a3b8"}>{e.source === "myges" ? "MyGES" : "Manuelle"}</Chip>
      <span className="num w-[68px] flex-none text-right font-semibold" style={{ color: avgColor((e.value / e.outOf) * 20) }}>{fmtAvg(e.value)}<span className="text-[11.5px] font-normal text-fg3">/{e.outOf}</span></span>
      <button type="button" aria-label={`Modifier ${e.label}`} className="pressable grid size-8 flex-none place-items-center rounded-full bg-fill2" onClick={() => setEditing(true)}><Pencil size={13} /></button>
      {e.source === "manual" ? (
        <button type="button" aria-label={`Supprimer ${e.label}`} className="pressable grid size-8 flex-none place-items-center rounded-full bg-fill2 text-bad" disabled={busy} onClick={() => confirm(`Supprimer la note « ${e.label} » ?`) && mutate("DELETE", `${API}/notes/${e.id}`, undefined, "Note supprimée")}><Trash2 size={13} /></button>
      ) : <span className="size-8 flex-none" aria-hidden />}
    </li>
  );
}

/* ---------- Matière ---------- */

function Simulator({ subject, entries, global }: { subject: GradeSubject; entries: GradeEntry[]; global: Weighting }) {
  const id = useId();
  const [target, setTarget] = useState("10");
  const [kind, setKind] = useState<EntryKind>("partiel");
  const t = Number(target.replace(",", "."));
  const sim = Number.isFinite(t) && t >= 0 && t <= 20 ? neededGrade(subject, entries, global, t, kind) : null;
  return (
    <div className="well px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[13px] font-semibold"><Target size={14} style={{ color: "var(--tone)" }} aria-hidden />Simulateur</div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px]">
        <label htmlFor={`${id}-k`}>Note nécessaire en</label>
        <select id={`${id}-k`} className={`${field} !w-auto !py-1.5`} value={kind} onChange={(e) => setKind(e.target.value as EntryKind)}>{ENTRY_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k].toLowerCase()}</option>)}</select>
        <label htmlFor={`${id}-t`}>pour atteindre</label>
        <input id={`${id}-t`} inputMode="decimal" className={`${field} !w-20 !py-1.5`} value={target} onChange={(e) => setTarget(e.target.value)} />
        <span>/20</span>
      </div>
      <p role="status" className="mt-1.5 text-[13.5px]">
        {!sim ? "Cible entre 0 et 20."
          : sim.status === "already" ? "Cible déjà assurée, même avec 0."
          : sim.status === "no-effect" ? "Ce type de note ne compte pas dans la pondération actuelle."
          : sim.status === "impossible" ? <span className="text-bad">Impossible : il faudrait {fmtAvg(sim.needed)}/20.</span>
          : <span>Il faut au moins <strong className="num">{fmtAvg(sim.needed)}/20</strong> à une nouvelle note de ce type.</span>}
      </p>
    </div>
  );
}

function SubjectRow({ subject, result, entries, blocks, global, mutate, busy }: { subject: GradeSubject; result: SubjectResult; entries: GradeEntry[]; blocks: GradeBlock[]; global: Weighting; mutate: Mutate; busy: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState(subject.name);
  const [coef, setCoef] = useState(subject.coef === null ? "" : String(subject.coef));
  const [ects, setEcts] = useState(subject.ects === null ? "" : String(subject.ects));
  const own = entries.filter((e) => e.subjectId === subject.id);
  return (
    <li
      draggable={!open}
      onDragStart={(e) => e.dataTransfer.setData("text/x-daily-subject", subject.id)}
      className="well overflow-hidden"
    >
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="pressable flex w-full items-center gap-2 px-3 py-2.5 text-left">
        <GripVertical size={15} className="hidden flex-none cursor-grab text-fg3 md:block" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block min-w-0 break-words font-semibold">{subject.name}</span>
          <span className="block min-w-0 break-words text-[12px] text-fg3">
            coef {result.coef ?? "N.C."}{result.ects !== null ? ` · ${result.ects} ECTS` : ""} · {result.count} note{result.count > 1 ? "s" : ""}{result.weightingSource === "matière" ? ` · ${describeWeighting(result.weighting)}` : ""}
          </span>
        </span>
        {result.average !== null && result.ects !== null ? <Chip color={result.ectsStatus === "validated" ? "var(--ok)" : "var(--bad)"}>{result.ectsStatus === "validated" ? "acquis" : "en danger"}</Chip> : null}
        <span className="num w-14 flex-none text-right text-[19px] font-semibold" style={{ color: avgColor(result.average) }}>{fmtAvg(result.average)}</span>
        <ChevronDown size={16} className={`flex-none text-fg3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open ? (
        <div className="space-y-3 border-t border-line px-3 pb-3 pt-2">
          {result.parts.length > 1 || result.notes.length ? (
            <div className="text-[12.5px] text-fg2">
              <div className="flex flex-wrap gap-1.5">
                {result.parts.map((p) => <Chip key={p.key} color={p.average === null ? "#94a3b8" : undefined}>{p.label} : {fmtAvg(p.average)} · {p.average === null ? `${p.percent} % (exclu)` : `${fmtAvg(p.effectivePercent)} %`}</Chip>)}
              </div>
              {result.notes.map((n) => <p key={n} className="mt-1 text-fg3">{n}</p>)}
            </div>
          ) : null}
          {subject.mygesAverage !== null ? <p className="text-[12.5px] text-fg3">Moyenne affichée par MyGES : {fmtAvg(subject.mygesAverage)}</p> : null}

          {own.length ? <ul className="divide-y divide-line">{own.map((e) => <EntryRow key={e.id} e={e} mutate={mutate} busy={busy} />)}</ul> : <p className="text-[13px] text-fg3">Aucune note pour l&apos;instant.</p>}
          {adding ? (
            <EntryForm busy={busy} initial={{ ...emptyDraft, label: `Note ${own.length + 1}` }} onCancel={() => setAdding(false)} onSubmit={async (d) => { if (await mutate("POST", `${API}/notes`, { subjectId: subject.id, ...draftBody(d, true) }, "Note ajoutée")) setAdding(false); }} />
          ) : (
            <button type="button" className={smallBtn} onClick={() => setAdding(true)}><Plus size={13} aria-hidden />Ajouter une note</button>
          )}

          <Simulator subject={subject} entries={entries} global={global} />

          <details className="well px-3 py-2.5">
            <summary className="cursor-pointer text-[13px] font-semibold"><Settings2 size={13} className="mr-1 inline" aria-hidden />Réglages de la matière</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="text-[12px] text-fg3" htmlFor={`${id}-n`}>Nom<input id={`${id}-n`} className={field} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== subject.name && mutate("PATCH", `${API}/matieres/${subject.id}`, { name: name.trim() }, "Matière renommée")} /></label>
              <label className="text-[12px] text-fg3" htmlFor={`${id}-b`}>Bloc
                <select id={`${id}-b`} className={field} value={subject.blockId ?? ""} onChange={(e) => mutate("PATCH", `${API}/matieres/${subject.id}`, { blockId: e.target.value || null }, "Bloc changé")}>
                  <option value="">Sans bloc</option>
                  {blocks.map((b) => <option key={b.id} value={b.id}>{b.name}{b.trimester ? ` (T${b.trimester})` : ""}</option>)}
                </select>
              </label>
              <label className="text-[12px] text-fg3" htmlFor={`${id}-t`}>Trimestre
                <select id={`${id}-t`} className={field} value={subject.trimester ?? ""} onChange={(e) => mutate("PATCH", `${API}/matieres/${subject.id}`, { trimester: e.target.value ? Number(e.target.value) : null }, "Trimestre changé")}>
                  <option value="">À classer</option><option value="1">Trimestre 1</option><option value="2">Trimestre 2</option><option value="3">Trimestre 3</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[12px] text-fg3" htmlFor={`${id}-c`}>Coefficient{subject.mygesCoef !== null ? ` (MyGES ${subject.mygesCoef})` : " (MyGES N.C.)"}<input id={`${id}-c`} inputMode="decimal" placeholder={subject.mygesCoef === null ? "à saisir" : String(subject.mygesCoef)} className={field} value={coef} onChange={(e) => setCoef(e.target.value)} onBlur={() => numOrNull(coef) !== subject.coef && mutate("PATCH", `${API}/matieres/${subject.id}`, { coef: numOrNull(coef) }, "Coefficient enregistré")} /></label>
                <label className="text-[12px] text-fg3" htmlFor={`${id}-e`}>ECTS{subject.mygesEcts !== null ? ` (MyGES ${subject.mygesEcts})` : ""}<input id={`${id}-e`} inputMode="decimal" placeholder={subject.mygesEcts === null ? "à saisir" : String(subject.mygesEcts)} className={field} value={ects} onChange={(e) => setEcts(e.target.value)} onBlur={() => numOrNull(ects) !== subject.ects && mutate("PATCH", `${API}/matieres/${subject.id}`, { ects: numOrNull(ects) }, "ECTS enregistrés")} /></label>
              </div>
            </div>
            <div className="mt-3"><WeightingEditor value={subject.weighting} inherit={global} busy={busy} onSave={(w) => mutate("PATCH", `${API}/matieres/${subject.id}`, { weighting: w }, "Pondération de la matière enregistrée")} /></div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={smallBtn} disabled={busy} onClick={() => mutate("PATCH", `${API}/matieres/${subject.id}`, { hidden: !subject.hidden }, subject.hidden ? "Matière affichée" : "Matière masquée")}><EyeOff size={13} aria-hidden />{subject.hidden ? "Réafficher" : "Masquer des calculs"}</button>
              {!subject.mygesCourse ? <button type="button" className={`${smallBtn} text-bad`} disabled={busy} onClick={() => confirm(`Supprimer la matière « ${subject.name} » et ses notes ?`) && mutate("DELETE", `${API}/matieres/${subject.id}`, undefined, "Matière supprimée")}><Trash2 size={13} aria-hidden />Supprimer</button> : <span className="self-center text-[12px] text-fg3">Matière MyGES : {subject.mygesCourse}</span>}
            </div>
          </details>
        </div>
      ) : null}
    </li>
  );
}

/* ---------- Bloc ---------- */

function BlockSection({ view, trimester, ...rest }: { view: BlockView; trimester: number | null; book: ReturnType<typeof buildGradeBook>; entries: GradeEntry[]; blocks: GradeBlock[]; global: Weighting; mutate: Mutate; busy: boolean }) {
  const [over, setOver] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(view.block?.name ?? "");
  const b = view.block;
  const agg = view.aggregate;
  return (
    <section
      onDragOver={(e) => { if (e.dataTransfer.types.includes("text/x-daily-subject")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const sid = e.dataTransfer.getData("text/x-daily-subject"); if (sid) rest.mutate("PATCH", `${API}/matieres/${sid}`, { blockId: b?.id ?? null }, b ? `Matière placée dans « ${b.name} »` : "Matière retirée du bloc"); }}
      className={`rounded-2xl p-2 transition-colors ${over ? "bg-fill2 ring-2 ring-[var(--tone)]" : ""}`}
      aria-label={b ? `Bloc ${b.name}` : "Matières sans bloc"}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1.5">
        {renaming && b ? (
          <form className="flex flex-1 gap-2" onSubmit={async (e) => { e.preventDefault(); if (await rest.mutate("PATCH", `${API}/blocs/${b.id}`, { name: name.trim() }, "Bloc renommé")) setRenaming(false); }}>
            <input aria-label="Nom du bloc" className={field} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <button type="submit" className={smallBtn}>OK</button>
          </form>
        ) : (
          <h4 className="flex min-w-0 items-center gap-1.5 text-[14px] font-semibold">
            <Layers size={14} style={{ color: "var(--tone)" }} aria-hidden />
            <span className="min-w-0 break-words">{b ? b.name : "Sans bloc"}</span>
            {b ? <>
              <button type="button" aria-label={`Renommer le bloc ${b.name}`} className="pressable grid size-7 place-items-center rounded-full bg-fill2" onClick={() => setRenaming(true)}><Pencil size={12} /></button>
              <button type="button" aria-label={`Supprimer le bloc ${b.name}`} className="pressable grid size-7 place-items-center rounded-full bg-fill2 text-bad" onClick={() => confirm(`Supprimer le bloc « ${b.name} » ? Ses matières restent, sans bloc.`) && rest.mutate("DELETE", `${API}/blocs/${b.id}`, undefined, "Bloc supprimé")}><Trash2 size={12} /></button>
            </> : null}
          </h4>
        )}
        <span className="flex items-center gap-2 text-[12.5px] text-fg2">
          {view.ects.total || b?.ectsTarget ? <span className="num">{view.ects.validated}/{b?.ectsTarget ?? view.ects.total} ECTS</span> : null}
          <span className="num text-[16px] font-semibold" style={{ color: avgColor(agg.average) }}>{fmtAvg(agg.average)}</span>
        </span>
      </header>
      {agg.missingCoef.length ? <p className="px-1 pb-1.5 text-[12px] text-warn">Sans coefficient, exclue{agg.missingCoef.length > 1 ? "s" : ""} de la moyenne : {agg.missingCoef.join(", ")}.</p> : null}
      {view.subjects.length ? (
        <ul className="space-y-1.5">
          {view.subjects.map((s) => <SubjectRow key={s.id} subject={s} result={rest.book.results[s.id]} entries={rest.entries} blocks={rest.blocks} global={rest.global} mutate={rest.mutate} busy={rest.busy} />)}
        </ul>
      ) : (
        <p className="well px-3 py-3 text-[12.5px] text-fg3">Aucune matière{trimester ? ` du trimestre ${trimester}` : ""} dans ce bloc. Glisse une matière ici ou choisis son bloc dans ses réglages.</p>
      )}
    </section>
  );
}

/* ---------- Tableau ---------- */

export function GradesBoard({ initial, mygesFetchedAt, mygesSubjects }: { initial: GradeStateDto; mygesFetchedAt: string | null; mygesSubjects: number }) {
  const id = useId();
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [filter, setFilter] = useState<string>("tout");
  const [view, setView] = useState<"releve" | "outils">("releve");
  const [blockName, setBlockName] = useState("");
  const [blockTrimester, setBlockTrimester] = useState("");
  const [blockEcts, setBlockEcts] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const book = useMemo(() => buildGradeBook(state.blocks, state.subjects, state.entries, state.weighting), [state]);
  const series = useMemo(() => datedEntries(state.entries, state.subjects), [state]);

  const mutate: Mutate = async (method, path, body, success) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
      if (!res.ok) {
        const b = (await res.json().catch(() => ({}))) as { error?: string; details?: string[] };
        setFeedback({ text: res.status === 401 ? "Session DAILY expirée : reconnecte-toi." : b.error ?? `Erreur ${res.status}`, bad: true, details: b.details });
        return false;
      }
      const reload = await fetch(API, { cache: "no-store" });
      if (reload.ok) {
        const next = (await reload.json()) as GradeStateDto;
        setState({ blocks: next.blocks, subjects: next.subjects, entries: next.entries, weighting: next.weighting });
      }
      if (success) setFeedback({ text: success, bad: false });
      return true;
    } catch {
      setFeedback({ text: "Réseau indisponible : réessaie plus tard.", bad: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  async function importNow() {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API}/import`, { method: "POST", headers: { "Content-Type": "application/json" } });
      const b = (await res.json().catch(() => ({}))) as { error?: string; createdSubjects?: number; added?: number; updated?: number; removed?: number };
      if (!res.ok) setFeedback({ text: b.error ?? `Erreur ${res.status}`, bad: true });
      else {
        setFeedback({ text: `Import MyGES : ${b.createdSubjects} matière(s) créée(s), ${b.added} note(s) ajoutée(s), ${b.updated} mise(s) à jour, ${b.removed} retirée(s). Tes notes et réglages manuels n'ont pas été touchés.`, bad: false });
        const reload = await fetch(API, { cache: "no-store" });
        if (reload.ok) {
          const next = (await reload.json()) as GradeStateDto;
          setState({ blocks: next.blocks, subjects: next.subjects, entries: next.entries, weighting: next.weighting });
        }
      }
    } catch {
      setFeedback({ text: "Réseau indisponible : réessaie plus tard.", bad: true });
    } finally {
      setBusy(false);
    }
  }

  const chart: Chart | null = series.length >= 2
    ? { id: "notes-daily", type: "line", title: "Évolution des notes", description: "Notes datées, ramenées sur 20, dans l'ordre chronologique.", unit: "/20", series: [{ key: "value", label: "Note" }], data: series.map((x) => ({ label: new Date(`${x.date}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }), value: x.value, matiere: x.subject })), source: { name: "Carnet de notes DAILY" }, asOf: series[series.length - 1].date } as Chart
    : null;

  const shared = { book, entries: state.entries, blocks: state.blocks, global: state.weighting, mutate, busy };
  const filters = [
    { id: "tout", label: "Tout" },
    ...book.trimesters.map((t) => ({ id: `t${t.trimester}`, label: `Trimestre ${t.trimester}` })),
    ...(book.unclassified.length ? [{ id: "a-classer", label: `À classer (${book.unclassified.length})` }] : []),
    ...(book.hidden.length ? [{ id: "masquees", label: `Masquées (${book.hidden.length})` }] : []),
  ];

  return (
    <div className="space-y-3">
      <nav aria-label="Affichage des notes" className="flex gap-1.5">
        {([["releve", "Relevé"], ["outils", "Calculs et réglages"]] as const).map(([v, label]) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`pressable rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold ${view === v ? "bg-fill2" : "text-fg2"}`}>{label}</button>
        ))}
      </nav>
      {view === "releve" && state.subjects.length ? <GradesTable subjects={state.subjects} entries={state.entries} book={book} fetchedAt={mygesFetchedAt} /> : null}
      <Card tone="planning" tinted className="pb-4" index={0}>
        <CardHeader icon={<BarChart3 size={17} />} title="Moyennes" meta={<span>{describeWeighting(state.weighting)}</span>} />
        <div className="grid grid-cols-2 gap-2 px-4 pt-3 md:grid-cols-5">
          <Stat label="Générale" value={<span style={{ color: avgColor(book.general.average) }}>{fmtAvg(book.general.average)}</span>} hint={`${book.general.counted} matière${book.general.counted > 1 ? "s" : ""} comptée${book.general.counted > 1 ? "s" : ""}`} />
          {book.trimesters.map((t) => <Stat key={t.trimester} label={`Trimestre ${t.trimester}`} value={<span style={{ color: avgColor(t.aggregate.average) }}>{fmtAvg(t.aggregate.average)}</span>} hint={t.ects.total ? `${t.ects.validated}/${t.ects.total} ECTS` : "ECTS inconnus"} />)}
          <Stat label="ECTS estimés acquis" value={book.ects.total ? `${book.ects.validated}/${book.ects.total}` : "—"} hint={book.ects.unknown ? `${book.ects.unknown} matière(s) sans ECTS` : book.ects.failed ? `${book.ects.failed} en danger` : undefined} />
        </div>
        {book.general.missingCoef.length ? <p className="px-5 pt-2 text-[12.5px] text-warn">Coefficient non communiqué, matière(s) exclue(s) des moyennes : {book.general.missingCoef.join(", ")}. Saisis le coefficient dans les réglages de la matière.</p> : null}
        <p className="px-5 pt-2 text-[12px] text-fg3">Calculs DAILY : moyenne de matière selon la pondération, puis moyennes pondérées par les coefficients. ECTS estimés : acquis si la moyenne de la matière atteint 10, sans compensation. MyGES ne fournit ni les blocs ni la pondération : ce sont tes réglages.</p>
      </Card>

      <div role="status" aria-live="polite" className={feedback ? `well px-4 py-2.5 text-[13.5px] ${feedback.bad ? "text-bad" : ""}` : "sr-only"}>
        {feedback?.text}
        {feedback?.details?.length ? <ul className="mt-1 list-disc pl-5 text-[12.5px]">{feedback.details.map((d) => <li key={d}>{d}</li>)}</ul> : null}
      </div>

      {view === "outils" || !state.subjects.length ? (
      <div className="grid gap-3 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-8">
          <nav aria-label="Filtrer par trimestre" className="scroll-x no-scrollbar -mx-1 flex gap-1.5 px-1">
            {filters.map((f) => (
              <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`pressable flex-none rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${filter === f.id ? "" : "bg-fill2 text-fg2"}`} style={filter === f.id ? { background: "var(--tone)", color: "#fff" } : undefined}>{f.label}</button>
            ))}
          </nav>

          {!state.subjects.length ? (
            <Card tone="planning">
              <Empty icon={<BarChart3 size={28} />} title="Carnet vide">
                {mygesSubjects ? "Des notes MyGES sont synchronisées : importe-les pour créer tes matières." : "Aucune note publiée sur MyGES pour l'instant. Tu peux créer une matière à la main."}
              </Empty>
            </Card>
          ) : null}

          {book.trimesters.filter((t) => filter === "tout" || filter === `t${t.trimester}`).map((t) => (
            <Card key={t.trimester} tone="planning" className="pb-3">
              <CardHeader title={`Trimestre ${t.trimester}`} meta={<><span className="num">{t.ects.total ? `${t.ects.validated}/${t.ects.total} ECTS` : ""}</span><span className="num text-[17px] font-semibold" style={{ color: avgColor(t.aggregate.average) }}>{fmtAvg(t.aggregate.average)}</span></>} />
              <div className="space-y-2 px-2 pt-2 md:px-3">
                {t.blocks.map((v) => <BlockSection key={v.block?.id ?? "sans-bloc"} view={v} trimester={t.trimester} {...shared} />)}
              </div>
            </Card>
          ))}

          {(filter === "tout" || filter === "a-classer") && book.unclassified.length ? (
            <Card tone="planning" className="pb-3">
              <CardHeader title="À classer" meta={<span>trimestre inconnu (préfixe « E… » ou absent)</span>} />
              <p className="px-5 pt-1 text-[12.5px] text-fg3">Ces matières comptent dans la moyenne générale mais dans aucun trimestre : choisis leur trimestre dans leurs réglages.</p>
              <ul className="space-y-1.5 px-3 pt-2">
                {book.unclassified.map((s) => <SubjectRow key={s.id} subject={s} result={book.results[s.id]} entries={state.entries} blocks={state.blocks} global={state.weighting} mutate={mutate} busy={busy} />)}
              </ul>
            </Card>
          ) : null}

          {filter === "masquees" && book.hidden.length ? (
            <Card tone="planning" className="pb-3">
              <CardHeader title="Matières masquées" meta={<span>exclues de tous les calculs</span>} />
              <ul className="space-y-1.5 px-3 pt-2">
                {book.hidden.map((s) => <SubjectRow key={s.id} subject={s} result={book.results[s.id]} entries={state.entries} blocks={state.blocks} global={state.weighting} mutate={mutate} busy={busy} />)}
              </ul>
            </Card>
          ) : null}
        </div>

        <div className="space-y-3 xl:col-span-4">
          <Card tone="planning" className="pb-4">
            <CardHeader icon={<Download size={17} />} title="Import MyGES" />
            <p className="px-5 pt-2 text-[13px] text-fg2">{mygesSubjects ? `${mygesSubjects} matière(s) dans la dernière synchro${mygesFetchedAt ? ` du ${formatDateTime(mygesFetchedAt)}` : ""}.` : "Aucune note MyGES synchronisée."} L&apos;import est aussi fait à chaque synchro ; il ne modifie jamais tes notes manuelles ni tes réglages.</p>
            <div className="px-5 pt-2"><button type="button" className={mainBtn} style={{ background: "var(--tone)" }} disabled={busy || !mygesSubjects} onClick={importNow}>Importer maintenant</button></div>
          </Card>

          <Card tone="planning" className="pb-4">
            <CardHeader icon={<Settings2 size={17} />} title="Pondération par défaut" />
            <div className="px-5 pt-2">
              <p className="mb-2 text-[12.5px] text-fg3">S&apos;applique aux matières sans pondération propre. En mode CC / partiel, projet, oral, TP et autres comptent dans le contrôle continu.</p>
              <WeightingEditor key={JSON.stringify(state.weighting)} value={state.weighting ?? DEFAULT_WEIGHTING} busy={busy} onSave={(w) => w && mutate("PUT", `${API}/settings`, { weighting: w }, "Pondération par défaut enregistrée")} />
            </div>
          </Card>

          <Card tone="planning" className="pb-4">
            <CardHeader icon={<Layers size={17} />} title="Blocs" meta={<span className="num">{state.blocks.length}</span>} />
            {book.blocks.length ? (
              <ul className="space-y-1 px-4 pt-2 text-[13.5px]">
                {book.blocks.map((v) => (
                  <li key={v.block!.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-words">{v.block!.name}{v.block!.trimester ? <span className="text-fg3"> · T{v.block!.trimester}</span> : null}</span>
                    <span className="num flex-none text-fg2">{v.ects.validated}/{v.block!.ectsTarget ?? v.ects.total} ECTS · <span className="font-semibold" style={{ color: avgColor(v.aggregate.average) }}>{fmtAvg(v.aggregate.average)}</span></span>
                  </li>
                ))}
              </ul>
            ) : <p className="px-5 pt-2 text-[12.5px] text-fg3">Aucun bloc. MyGES ne fournit pas les blocs (UE) : crée-les ici puis range tes matières dedans.</p>}
            <form className="mt-3 grid grid-cols-2 gap-2 px-4" onSubmit={async (e) => { e.preventDefault(); if (await mutate("POST", `${API}/blocs`, { name: blockName.trim(), trimester: blockTrimester ? Number(blockTrimester) : null, ectsTarget: numOrNull(blockEcts), position: state.blocks.length }, "Bloc créé")) { setBlockName(""); setBlockEcts(""); } }}>
              <label className="col-span-2 text-[12px] text-fg3" htmlFor={`${id}-bn`}>Nouveau bloc<input id={`${id}-bn`} className={field} value={blockName} required maxLength={160} placeholder="ex. Systèmes et réseaux" onChange={(e) => setBlockName(e.target.value)} /></label>
              <label className="text-[12px] text-fg3" htmlFor={`${id}-bt`}>Trimestre<select id={`${id}-bt`} className={field} value={blockTrimester} onChange={(e) => setBlockTrimester(e.target.value)}><option value="">Année</option><option value="1">T1</option><option value="2">T2</option><option value="3">T3</option></select></label>
              <label className="text-[12px] text-fg3" htmlFor={`${id}-be`}>ECTS visés<input id={`${id}-be`} inputMode="decimal" className={field} value={blockEcts} onChange={(e) => setBlockEcts(e.target.value)} /></label>
              <div className="col-span-2"><button type="submit" className={smallBtn} disabled={busy}><Plus size={13} aria-hidden />Créer le bloc</button></div>
            </form>
          </Card>

          <Card tone="planning" className="pb-4">
            <CardHeader icon={<Plus size={17} />} title="Matière manuelle" />
            <form className="flex gap-2 px-4 pt-2" onSubmit={async (e) => { e.preventDefault(); if (await mutate("POST", `${API}/matieres`, { name: subjectName.trim(), trimester: filter.startsWith("t") ? Number(filter.slice(1)) : null }, "Matière créée")) setSubjectName(""); }}>
              <label className="sr-only" htmlFor={`${id}-sn`}>Nom de la matière</label>
              <input id={`${id}-sn`} className={field} value={subjectName} required maxLength={160} placeholder="ex. Certification anglais" onChange={(e) => setSubjectName(e.target.value)} />
              <button type="submit" className={smallBtn} disabled={busy}>Créer</button>
            </form>
          </Card>

          <Card tone="planning" className="pb-4">
            <CardHeader icon={<BarChart3 size={17} />} title="Évolution" />
            <div className="px-4 pt-3">
              {chart ? <ChartEngine chart={chart} height={220} /> : <Empty icon={<BarChart3 size={24} />} title="Pas assez de notes datées" className="!py-6">Le graphique s&apos;affiche dès deux notes datées. MyGES ne transmet pas la date des notes : ajoute-la en modifiant la note.</Empty>}
            </div>
          </Card>
        </div>
      </div>
      ) : null}
    </div>
  );
}
