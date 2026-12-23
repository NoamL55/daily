"use client";

import { ArrowUpDown, Check, Cloud, CloudOff, Columns3, Cpu, Download, FileJson, FlaskConical, History, Search, Square, SquareCheckBig, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Chip, Empty } from "@/components/ui/Card";
import { fitOf, VERDICT_META, type Machines } from "@/lib/compat";
import { exportJson, exportMarkdown, personalOf, type ExportItem } from "@/lib/innovation-export";
import { COST_LABEL, DIFFICULTY_LABEL, PRIORITY_META } from "@/lib/innovation-meta";
import type { Proposal } from "@/lib/innovation-proposals";
import { STAGES, STAGE_META, type Stage } from "@/lib/records";
import { useRecords, type SyncStatus } from "@/lib/records-client";
import type { Innovation, InnovationProject } from "@/lib/schema/innovation";
import { formatDateTime } from "@/lib/time";
import { innovationSearchText, matchesInnovation } from "./InnovationComparison";

const PRIORITIES = ["critical", "high", "medium", "low"] as const;
const DECISION_LABEL: Record<string, string> = { kept: "Conservée", dismissed: "Archivée", rejected: "Rejetée" };
const FIELD = "h-11 rounded-full bg-fill px-4 text-[16px] text-fg shadow-[inset_0_0_0_1px_var(--line)] outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--tone)] md:text-[14.5px]";

export function SyncLine({ status, pending }: { status: SyncStatus; pending: number }) {
  const ok = status === "ok" && !pending;
  return (
    <span role="status" className="inline-flex items-center gap-1.5 text-[12.5px] text-fg3">
      {ok ? <Cloud size={14} aria-hidden /> : <CloudOff size={14} aria-hidden />}
      {ok ? "Enregistré sur tous tes appareils" : status === "local" ? "Enregistré sur cet appareil seulement" : pending ? "Enregistré ici, envoi dès que possible" : "Lecture…"}
    </span>
  );
}

/* ---------- Compatibilité avec les appareils déclarés ---------- */

const amount = (a: { min?: number; recommended?: number } | undefined, key: "min" | "recommended") => (a?.[key] === undefined ? null : `${a[key]} Go`);

export function FitPanel({ item, machines }: { item: Innovation; machines: Machines }) {
  const r = item.requirements;
  const fit = fitOf(item, machines);
  if (!r) return <p className="text-[14px] text-fg2">Configuration requise pas encore relevée : aucune compatibilité affichée plutôt qu&apos;une supposition.</p>;
  const rows: Array<[string, string | null, string | null]> = [
    ["Mémoire graphique", amount(r.vramGb, "min"), amount(r.vramGb, "recommended")],
    ["Mémoire vive", amount(r.ramGb, "min"), amount(r.ramGb, "recommended")],
  ];
  return (
    <div className="space-y-3">
      {fit ? (
        <ul className="space-y-2">
          {fit.machines.map((m) => (
            <li key={m.id} className="well px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <Cpu size={16} style={{ color: VERDICT_META[m.verdict].color }} aria-hidden />
                <span className="text-[14.5px] font-semibold">{m.label}</span>
                <span className="text-[13.5px] text-fg2">{VERDICT_META[m.verdict].label}</span>
                {fit.best?.id === m.id && fit.machines.length > 1 ? <Chip color="var(--ok)">Le plus adapté</Chip> : null}
              </div>
              {m.reasons.length ? <p className="mt-1 text-[13.5px] text-fg2 [overflow-wrap:anywhere]">{m.reasons.join(" · ")}</p> : null}
              {m.toCheck.length ? <p className="mt-1 text-[13px] text-fg3 [overflow-wrap:anywhere]">À vérifier : {m.toCheck.join(" · ")}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-fg2">Ajoute tes appareils dans Réglages pour voir lequel convient.</p>
      )}
      <p className="text-[12.5px] text-fg3">Compatibilité théorique, d&apos;après la configuration annoncée. Rien n&apos;a été mesuré sur tes appareils.</p>
      <dl className="grid grid-cols-2 gap-2 text-[13.5px]">
        {rows.filter(([, a, b]) => a || b).map(([name, min, best]) => (
          <div key={name} className="well px-3.5 py-2.5">
            <dt className="text-[12.5px] text-fg3">{name}</dt>
            <dd className="mt-0.5 font-medium">{[min && `${min} minimum`, best && `${best} conseillés`].filter(Boolean).join(", ")}</dd>
          </div>
        ))}
        {r.diskGb ? <div className="well px-3.5 py-2.5"><dt className="text-[12.5px] text-fg3">Espace disque</dt><dd className="mt-0.5 font-medium">{r.diskGb} Go</dd></div> : null}
        {r.software?.length ? <div className="well col-span-2 px-3.5 py-2.5"><dt className="text-[12.5px] text-fg3">Prérequis logiciels</dt><dd className="mt-0.5 [overflow-wrap:anywhere]">{r.software.join(" · ")}</dd></div> : null}
        {r.note ? <div className="well col-span-2 px-3.5 py-2.5"><dt className="text-[12.5px] text-fg3">À savoir</dt><dd className="mt-0.5 [overflow-wrap:anywhere]">{r.note}</dd></div> : null}
      </dl>
      {r.source.url ? <a href={r.source.url} target="_blank" rel="noopener noreferrer" className="inline-block text-[13px] text-fg2 underline underline-offset-2">Source : {r.source.name}</a> : null}
    </div>
  );
}

/* ---------- Suivi personnel d'une fiche ---------- */

type HistoryLine = { field: string; value: unknown; at: string; kept: boolean };
function historyText(l: HistoryLine): string {
  if (l.field === "decision") return l.value ? DECISION_LABEL[String(l.value)] ?? String(l.value) : "Choix retiré";
  if (l.field === "priority") return l.value ? `Priorité ${PRIORITY_META[l.value as Innovation["priority"]]?.label.toLowerCase()}` : "Priorité retirée";
  if (l.field === "stage") return l.value ? STAGE_META[l.value as Stage]?.label : "Suivi retiré";
  return l.value ? `Note : ${String(l.value).slice(0, 160)}` : "Note effacée";
}

export function PersonalPanel({ item, project }: { item: Innovation; project: InnovationProject }) {
  const { records, set, status, pending } = useRecords(project);
  const mine = personalOf(records, item.id);
  // Le texte en cours de frappe reste maître tant que le champ a le curseur.
  const [draft, setDraft] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryLine[] | "loading" | "error" | null>(null);
  const noteId = useId();

  async function openHistory() {
    if (history && history !== "error") return setHistory(null);
    setHistory("loading");
    const res = await fetch(`/api/v1/records/${project}?historique=${encodeURIComponent(item.id)}`).catch(() => null);
    setHistory(res?.ok ? (((await res.json()) as { history?: HistoryLine[] }).history ?? []) : "error");
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block px-1 text-[12.5px] text-fg3">Ma priorité</span>
          <select value={mine.priority ?? ""} onChange={(e) => set(`${item.id}|priority`, e.target.value || null)} className={`${FIELD} w-full`}>
            <option value="">Celle de la fiche ({PRIORITY_META[item.priority].label.toLowerCase()})</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block px-1 text-[12.5px] text-fg3">Tests et intégration</span>
          <select value={mine.stage ?? ""} onChange={(e) => set(`${item.id}|stage`, e.target.value || null)} className={`${FIELD} w-full`}>
            <option value="">Pas commencé</option>
            {STAGES.map((s) => <option key={s} value={s}>{STAGE_META[s].label}</option>)}
          </select>
        </label>
      </div>
      <div>
        <label htmlFor={noteId} className="mb-1 block px-1 text-[12.5px] text-fg3">Mes notes</label>
        <textarea
          id={noteId}
          rows={4}
          maxLength={8000}
          value={draft ?? mine.note}
          onChange={(e) => {
            setDraft(e.target.value);
            set(`${item.id}|note`, e.target.value || null, 1500);
          }}
          onBlur={() => setDraft(null)}
          placeholder="Ce que j'ai essayé, ce que ça donne…"
          className="block w-full resize-y rounded-[var(--radius-sm)] bg-fill p-3.5 text-[16px] leading-relaxed text-fg shadow-[inset_0_0_0_1px_var(--line)] outline-none placeholder:text-fg3 focus-visible:shadow-[inset_0_0_0_2px_var(--tone)] md:text-[15px]"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SyncLine status={status} pending={pending} />
        <button type="button" onClick={() => void openHistory()} aria-expanded={Array.isArray(history)} className="pressable hover-fill inline-flex h-10 items-center gap-1.5 rounded-full bg-fill px-3.5 text-[13px] font-medium text-fg2"><History size={14} aria-hidden />Historique de mes choix</button>
      </div>
      {history === "loading" ? <p role="status" className="text-[13.5px] text-fg3">Lecture de l&apos;historique…</p> : null}
      {history === "error" ? <p role="alert" className="text-[13.5px] text-bad">Historique indisponible. Vérifie ta connexion, puis réessaie.</p> : null}
      {Array.isArray(history) ? (
        history.length ? (
          <ol className="space-y-1.5 text-[13.5px]">
            {history.map((l, i) => (
              <li key={i} className="flex flex-wrap gap-x-2 text-fg2">
                <time dateTime={l.at} className="num text-fg3">{formatDateTime(l.at)}</time>
                <span className="min-w-0 [overflow-wrap:anywhere]">{historyText(l)}{l.kept ? "" : " (remplacé par un choix plus récent fait ailleurs)"}</span>
              </li>
            ))}
          </ol>
        ) : <p className="text-[13.5px] text-fg3">Aucun choix enregistré pour cette fiche.</p>
      ) : null}
    </div>
  );
}

/* ---------- Ma bibliothèque : fiches gardées ---------- */

const SORTS = { priorite: "Priorité", recent: "Dernière gardée", nom: "Nom" } as const;

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function KeptLibrary({ kept, project, machines, onOpen, renderActions }: { kept: Proposal[]; project: InnovationProject; machines: Machines; onOpen: (id: string) => void; renderActions: (p: Proposal) => React.ReactNode }) {
  const { records, status, pending } = useRecords(project);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("priorite");
  const [selected, setSelected] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const compareRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => kept.map((p) => ({ p, personal: personalOf(records, p.item.id), fit: fitOf(p.item, machines) })), [kept, records, machines]);
  const categories = [...new Set(kept.map((p) => p.item.category))].sort((a, b) => a.localeCompare(b, "fr"));
  const shown = useMemo(() => {
    const rank = (r: (typeof rows)[number]) => PRIORITY_META[r.personal.priority ?? r.p.item.priority].rank;
    const byName = (a: (typeof rows)[number], b: (typeof rows)[number]) => a.p.item.name.localeCompare(b.p.item.name, "fr");
    return rows
      .filter((r) => (!q.trim() || matchesInnovation(`${innovationSearchText(r.p.item)} ${r.personal.note.toLowerCase()}`, q)) && (!stage || (stage === "none" ? !r.personal.stage : r.personal.stage === stage)) && (!category || r.p.item.category === category))
      .sort(sort === "nom" ? byName : sort === "recent" ? (a, b) => (b.p.decision?.decidedAt ?? "").localeCompare(a.p.decision?.decidedAt ?? "") : (a, b) => rank(a) - rank(b) || byName(a, b));
  }, [rows, q, stage, category, sort]);
  const picked = rows.filter((r) => selected.includes(r.p.item.id));

  useEffect(() => {
    if (comparing) compareRef.current?.focus();
  }, [comparing]);

  function save(kind: "md" | "json") {
    const source = picked.length ? picked : shown;
    const entries: ExportItem[] = source.map(({ p, personal, fit }) => ({ item: p.item, personal, decision: p.decision, fit }));
    const now = new Date();
    const name = `${project === "dars" ? "dars" : "le-dernier-soleil"}-${entries.length === 1 ? entries[0].item.id : "bibliotheque"}-${now.toISOString().slice(0, 10)}.${kind}`;
    download(name, kind === "md" ? exportMarkdown(project, entries, machines, now) : exportJson(project, entries, machines, now), kind === "md" ? "text/markdown" : "application/json");
  }

  const action = "pressable inline-flex h-11 items-center gap-1.5 rounded-full bg-fill2 px-4 text-[14px] font-semibold disabled:opacity-45";
  const scope = picked.length ? `la sélection (${picked.length})` : shown.length === kept.length ? "toute la bibliothèque" : `les ${shown.length} fiches affichées`;
  return (
    <div className="space-y-4">
      <div className="glass space-y-3 p-3 md:p-4">
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-0 flex-1 basis-[220px]">
            <span className="sr-only">Rechercher dans ma bibliothèque</span>
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg3" aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value.slice(0, 120))} placeholder="Nom, usage ou mes notes" autoComplete="off" className={`${FIELD} w-full pl-10`} />
          </label>
          <label><span className="sr-only">Catégorie</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${FIELD} max-w-[240px]`}><option value="">Toutes les catégories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          <label><span className="sr-only">Suivi</span>
            <select value={stage} onChange={(e) => setStage(e.target.value)} className={`${FIELD} max-w-[240px]`}><option value="">Tous les suivis</option><option value="none">Pas commencé</option>{STAGES.map((s) => <option key={s} value={s}>{STAGE_META[s].label}</option>)}</select>
          </label>
          <label className="relative"><span className="sr-only">Trier par</span>
            <ArrowUpDown size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg3" aria-hidden />
            <select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} className={`${FIELD} pl-9`}>{Object.entries(SORTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={picked.length < 2} onClick={() => setComparing(true)} className={action}><Columns3 size={16} aria-hidden />Comparer{picked.length ? ` (${picked.length})` : ""}</button>
          <button type="button" disabled={!shown.length} onClick={() => save("md")} className={action}><Download size={16} aria-hidden />Exporter en Markdown</button>
          <button type="button" disabled={!shown.length} onClick={() => save("json")} className={action}><FileJson size={16} aria-hidden />Exporter en JSON</button>
          {picked.length ? <button type="button" onClick={() => { setSelected([]); setComparing(false); }} className="pressable h-11 px-2 text-[14px] font-medium text-fg2">Tout désélectionner</button> : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-[12.5px] text-fg3">L&apos;export contient {scope}, avec tes notes. DAILY ne modifie jamais les dépôts de tes projets.</p>
          <SyncLine status={status} pending={pending} />
        </div>
      </div>

      {comparing && picked.length > 1 ? (
        <div ref={compareRef} tabIndex={-1} role="region" aria-label="Comparaison des fiches choisies" className="glass overflow-hidden outline-none">
          <div className="flex items-center justify-between gap-3 px-4 pt-3"><h3 className="title text-[17px]">Comparaison</h3><button type="button" aria-label="Fermer la comparaison" onClick={() => setComparing(false)} className="pressable grid size-9 place-items-center rounded-full bg-fill2"><X size={16} aria-hidden /></button></div>
          <div className="scroll-x p-3">
            <table className="border-collapse text-left text-[13.5px]" style={{ minWidth: 130 + picked.length * 210 }}>
              <thead><tr><td className="w-[120px]" />{picked.map((r) => <th key={r.p.item.id} scope="col" className="px-3 py-2 align-top text-[14.5px] font-semibold">{r.p.item.name}</th>)}</tr></thead>
              <tbody>
                {([
                  ["Catégorie", (r) => r.p.item.category],
                  ["Ma priorité", (r) => PRIORITY_META[r.personal.priority ?? r.p.item.priority].label],
                  ["Mon suivi", (r) => (r.personal.stage ? STAGE_META[r.personal.stage].label : "Pas commencé")],
                  ["Coût", (r) => COST_LABEL[r.p.item.cost.kind]],
                  ["Licence", (r) => r.p.item.license ?? "Non renseignée"],
                  ["Difficulté", (r) => DIFFICULTY_LABEL[r.p.item.difficulty]],
                  ["Appareil adapté", (r) => (r.fit ? (r.fit.best ? `${r.fit.best.label} (${VERDICT_META[r.fit.verdict].short.toLowerCase()})` : VERDICT_META[r.fit.verdict].label) : "Configuration non relevée")],
                  ["Limites", (r) => r.p.item.risks.slice(0, 2).join(" ") || "Non renseignées"],
                  ["Mes notes", (r) => r.personal.note || "Aucune"],
                ] as Array<[string, (r: (typeof rows)[number]) => string]>).map(([label, get]) => (
                  <tr key={label} style={{ boxShadow: "inset 0 1px 0 var(--line)" }}><th scope="row" className="px-1 py-2.5 align-top text-[12.5px] font-medium text-fg3">{label}</th>{picked.map((r) => <td key={r.p.item.id} className="max-w-[280px] whitespace-pre-line px-3 py-2.5 align-top text-fg2 [overflow-wrap:anywhere]">{get(r)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {shown.length ? (
        <ul className="grid gap-3 md:grid-cols-2 md:gap-4">
          {shown.map(({ p, personal, fit }) => {
            const on = selected.includes(p.item.id);
            const priority = PRIORITY_META[personal.priority ?? p.item.priority];
            return (
              <li key={p.item.id} className="glass flex min-w-0 flex-col p-4">
                <div className="flex items-start gap-3">
                  <button type="button" role="checkbox" aria-checked={on} aria-label={`Sélectionner ${p.item.name}`} onClick={() => setSelected((s) => (on ? s.filter((x) => x !== p.item.id) : [...s, p.item.id]))} className="pressable -m-2 grid size-11 flex-none place-items-center" style={{ color: on ? "var(--tone)" : "var(--fg-3)" }}>{on ? <SquareCheckBig size={20} aria-hidden /> : <Square size={20} aria-hidden />}</button>
                  <div className="min-w-0 flex-1">
                    <h3 className="title text-[18px] [overflow-wrap:anywhere]"><button type="button" onClick={() => onOpen(p.item.id)} className="text-left">{p.item.name}</button></h3>
                    <p className="mt-0.5 text-[13px] text-fg3">{p.item.category}{p.item.module ? ` · ${p.item.module}` : ""}</p>
                  </div>
                </div>
                <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-fg2">
                  <li className="inline-flex items-center gap-1.5"><span className="dot !size-[7px]" style={{ color: priority.color }} aria-hidden />Priorité {priority.label.toLowerCase()}</li>
                  <li className="inline-flex items-center gap-1.5"><FlaskConical size={13} aria-hidden style={{ color: personal.stage ? STAGE_META[personal.stage].color : "var(--fg-3)" }} />{personal.stage ? STAGE_META[personal.stage].label : "Pas commencé"}</li>
                  {fit ? <li className="inline-flex items-center gap-1.5"><Cpu size={13} style={{ color: VERDICT_META[fit.verdict].color }} aria-hidden />{fit.best ? fit.best.label : VERDICT_META[fit.verdict].short}</li> : null}
                </ul>
                {personal.note ? <p className="clamp-3 well mt-3 whitespace-pre-line px-3.5 py-2.5 text-[13.5px] text-fg2">{personal.note}</p> : null}
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <button type="button" onClick={() => onOpen(p.item.id)} className={action}><Check size={15} aria-hidden />Notes et suivi</button>
                  {renderActions(p)}
                </div>
              </li>
            );
          })}
        </ul>
      ) : <div className="glass"><Empty icon={<Search size={26} />} title="Aucune fiche ne correspond">Change la recherche ou les filtres.</Empty></div>}
    </div>
  );
}
