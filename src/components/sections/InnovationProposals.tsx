"use client";

import { Archive, ArchiveRestore, Ban, BookOpen, Cpu, Database, Gauge, Inbox, Plus, Sparkles, Star, Undo2, Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { apiErrorMessage } from "@/components/sections/agenda/MygesBanner";
import { Chip, Empty } from "@/components/ui/Card";
import { SourceLink } from "@/components/ui/Meta";
import { fitOf, noveltyOf, VERDICT_META, type Machines } from "@/lib/compat";
import { COST_LABEL, DIFFICULTY_LABEL, HARDWARE_META, PRIORITY_META, PROJECT_META } from "@/lib/innovation-meta";
import { applyDecision, classifyProposals, type Decision, type DecisionKind, type EditionRefs, type Proposal, type ProposalView } from "@/lib/innovation-proposals";
import type { Innovation, InnovationProject } from "@/lib/schema/innovation";
import { formatLongDate } from "@/lib/time";
import { KeptLibrary } from "./InnovationPersonal";

const INTEREST_LABEL: Record<InnovationProject, string> = { dars: "Intérêt concret pour DARS", "le-dernier-soleil": "Intérêt pour Le Dernier Soleil" };

type Props = {
  project: InnovationProject;
  today: string;
  items: Innovation[];
  editions: EditionRefs[];
  decisions: Decision[];
  machines: Machines;
  dbError: string | null;
  storeError: string | null;
  initialView: ProposalView;
};

type Toast = { text: string; bad?: boolean; undo?: () => void };

/** Propositions du jour, gardées et archives d'un projet d'innovations (même code pour DARS et Le Dernier Soleil). */
export function InnovationProposals({ project, today, items, editions, decisions: initial, machines, dbError, storeError, initialView }: Props) {
  const [view, setView] = useState<ProposalView>(initialView);
  const [decisions, setDecisions] = useState<Decision[]>(initial);
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<Toast | null>(null);
  const board = useMemo(() => classifyProposals({ items, editions, decisions, today }), [items, editions, decisions, today]);
  const archivedCount = board.archives.reduce((n, g) => n + g.items.length, 0);
  const tone = PROJECT_META[project].tone;

  useEffect(() => {
    if (!toast || toast.undo) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // L'onglet est reflété dans l'adresse (?vue=) sans recharger la page ni perdre les filtres de la bibliothèque.
  function select(next: ProposalView) {
    setView(next);
    const url = new URL(window.location.href);
    if (next === "jour") url.searchParams.delete("vue");
    else url.searchParams.set("vue", next);
    window.history.replaceState(window.history.state, "", url.toString());
  }

  function openFiche(id: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("fiche", id);
    window.history.pushState(window.history.state, "", url.toString());
  }

  /** Mise à jour optimiste ; retour en arrière si la requête échoue. */
  async function change(proposal: Proposal, next: DecisionKind | null, message?: string, undoable = true, known?: Decision | null) {
    const id = proposal.item.id;
    const previous = known !== undefined ? known : (decisions.find((d) => d.itemId === id) ?? null);
    setDecisions((list) => applyDecision(list, id, next ? { decision: next, decidedAt: new Date().toISOString(), editionDate: proposal.proposedOn } : null));
    setPending((s) => new Set(s).add(id));
    try {
      const res = next
        ? await fetch(`/api/v1/innovations/${project}/decisions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, decision: next, editionDate: proposal.proposedOn }) })
        : await fetch(`/api/v1/innovations/${project}/decisions`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      if (!res.ok && !(res.status === 404 && !next)) throw new Error((await apiErrorMessage(res, "Enregistrement refusé")).message);
      const saved = next ? ((await res.json()) as Decision) : null;
      if (saved) setDecisions((list) => applyDecision(list, id, saved));
      if (message) setToast({ text: message, undo: undoable ? () => void change(proposal, previous?.decision ?? null, "Choix annulé", false, saved) : undefined });
    } catch (error) {
      setDecisions((list) => applyDecision(list, id, previous));
      setToast({ text: `Choix non enregistré : ${error instanceof Error ? error.message : "erreur réseau"}`, bad: true });
    } finally {
      setPending((s) => {
        const copy = new Set(s);
        copy.delete(id);
        return copy;
      });
    }
  }

  const disabled = Boolean(dbError);
  const tabs: Array<{ key: ProposalView; label: string; count: number; icon: React.ReactNode }> = [
    { key: "jour", label: "Propositions du jour", count: board.today.length, icon: <Sparkles size={15} aria-hidden /> },
    { key: "gardees", label: "Ma bibliothèque", count: board.kept.length, icon: <Star size={15} aria-hidden /> },
    { key: "archives", label: "Archives", count: archivedCount, icon: <Archive size={15} aria-hidden /> },
    { key: "rejetees", label: "Rejetées", count: board.rejected.length, icon: <Ban size={15} aria-hidden /> },
  ];

  const cardProps = { project, machines, onOpen: openFiche };

  return (
    <div data-tone={tone}>
      <div role="tablist" aria-label="Propositions" className="scroll-x no-scrollbar -mx-1 flex gap-2 px-1 py-1">
        {tabs.map((tab) => {
          const active = view === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`propositions-${tab.key}`}
              aria-selected={active}
              aria-controls="propositions-panneau"
              onClick={() => select(tab.key)}
              className="glass-clear pressable inline-flex h-11 flex-none items-center gap-2 !rounded-full px-4 text-[14.5px] font-semibold"
              style={active ? { background: "color-mix(in srgb, var(--tone) 34%, transparent)", color: "var(--fg)" } : { color: "var(--fg-2)" }}
            >
              <span style={{ color: active ? "var(--fg)" : "var(--tone)" }}>{tab.icon}</span>
              {tab.label}
              <span className="num rounded-full px-2 py-0.5 font-mono text-[12px]" style={{ background: "color-mix(in srgb, var(--tone) 22%, transparent)" }}>{tab.count}</span>
            </button>
          );
        })}
      </div>

      {dbError ? (
        <p role="status" className="glass mt-3 flex items-start gap-2.5 px-4 py-3 text-[13.5px] text-fg2">
          <Database size={16} className="mt-0.5 flex-none text-warn" aria-hidden />
          <span>{dbError}. Les propositions restent consultables, mais « Garder » et « Archiver » sont indisponibles tant que la base n&apos;est pas configurée.</span>
        </p>
      ) : null}
      {storeError ? <p role="status" className="mt-3 px-1 text-[13px] text-fg3">{storeError}</p> : null}

      <div id="propositions-panneau" role="tabpanel" aria-labelledby={`propositions-${view}`} className="mt-4">
        {view === "jour" ? (
          board.today.length ? (
            <>
              <p className="mb-3 px-1 text-[13.5px] text-fg2">
                <span className="num font-semibold text-fg">{board.today.length}</span> {board.today.length > 1 ? "propositions" : "proposition"} le {formatLongDate(today)}. Sans décision, elles partent demain dans les archives.
              </p>
              <ul className="grid gap-4 md:grid-cols-2 md:gap-5">
                {board.today.map((p) => (
                  <li key={p.item.id} className="min-w-0">
                    <ProposalCard {...cardProps} proposal={p}>
                      <ActionButton primary onClick={() => void change(p, "kept", `« ${p.item.name} » gardée`)} disabled={disabled || pending.has(p.item.id)} icon={<Plus size={16} aria-hidden />}>Garder</ActionButton>
                      <ActionButton onClick={() => void change(p, "dismissed", `« ${p.item.name} » archivée`)} disabled={disabled || pending.has(p.item.id)} icon={<Archive size={15} aria-hidden />}>Archiver</ActionButton>
                      <ActionButton onClick={() => void change(p, "rejected", `« ${p.item.name} » rejetée`)} disabled={disabled || pending.has(p.item.id)} icon={<Ban size={15} aria-hidden />}>Rejeter</ActionButton>
                    </ProposalCard>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="glass"><Empty icon={<Inbox size={26} />} title="Aucune nouvelle proposition aujourd'hui">Les propositions des jours précédents restées sans décision sont dans les archives.</Empty></div>
          )
        ) : null}

        {view === "gardees" ? (
          board.kept.length ? (
            <KeptLibrary
              kept={board.kept}
              project={project}
              machines={machines}
              onOpen={openFiche}
              renderActions={(p) => <ActionButton onClick={() => void change(p, null, `« ${p.item.name} » retirée de ta bibliothèque`)} disabled={disabled || pending.has(p.item.id)} icon={<Undo2 size={15} aria-hidden />}>Retirer</ActionButton>}
            />
          ) : (
            <div className="glass"><Empty icon={<Star size={26} />} title="Aucune proposition gardée">Appuie sur « Garder » dans les propositions du jour ou dans les archives.</Empty></div>
          )
        ) : null}

        {view === "rejetees" ? (
          board.rejected.length ? (
            <ul className="grid gap-3 md:grid-cols-2">
              {board.rejected.map((p) => (
                <li key={p.item.id} className="min-w-0">
                  <ProposalCard {...cardProps} proposal={p} compact>
                    <ActionButton onClick={() => void change(p, null, `« ${p.item.name} » n'est plus rejetée`)} disabled={disabled || pending.has(p.item.id)} icon={<Undo2 size={15} aria-hidden />}>Ne plus rejeter</ActionButton>
                  </ProposalCard>
                </li>
              ))}
            </ul>
          ) : (
            <div className="glass"><Empty icon={<Ban size={26} />} title="Aucune fiche rejetée">« Rejeter » écarte une technologie pour de bon. Elle ne revient que si une édition signale une vraie évolution.</Empty></div>
          )
        ) : null}

        {view === "archives" ? (
          board.archives.length ? (
            <div className="space-y-6">
              {board.archives.map((group) => (
                <section key={group.date} aria-labelledby={`archives-${group.date}`}>
                  <h3 id={`archives-${group.date}`} className="mb-2.5 px-1 text-[13.5px] font-semibold text-fg2">
                    Proposées le {formatLongDate(group.date)} <span className="num font-mono text-fg3">· {group.items.length}</span>
                  </h3>
                  <ul className="grid gap-3 md:grid-cols-2">
                    {group.items.map((p) => (
                      <li key={p.item.id} className="min-w-0">
                        <ProposalCard {...cardProps} proposal={p} compact>
                          <ActionButton primary onClick={() => void change(p, "kept", `« ${p.item.name} » repêchée et gardée`)} disabled={disabled || pending.has(p.item.id)} icon={<ArchiveRestore size={15} aria-hidden />}>Garder</ActionButton>
                          <ActionButton onClick={() => void change(p, "rejected", `« ${p.item.name} » rejetée`)} disabled={disabled || pending.has(p.item.id)} icon={<Ban size={15} aria-hidden />}>Rejeter</ActionButton>
                        </ProposalCard>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <div className="glass"><Empty icon={<Archive size={26} />} title="Archives vides">Les propositions non gardées arrivent ici le lendemain.</Empty></div>
          )
        ) : null}
      </div>

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+var(--safe-bottom,0px))] z-40 flex justify-center px-3 md:bottom-6">
        {toast ? (
          <div className="glass-thick pointer-events-auto flex max-w-full items-center gap-3 px-4 py-2.5 text-[14px]" role={toast.bad ? "alert" : "status"}>
            <span className={`min-w-0 [overflow-wrap:anywhere] ${toast.bad ? "text-bad" : ""}`}>{toast.text}</span>
            {toast.undo ? <button type="button" onClick={() => { const undo = toast.undo; setToast(null); undo?.(); }} className="pressable flex-none rounded-full bg-fill2 px-3 py-1 text-[13.5px] font-semibold">Annuler</button> : null}
            <button type="button" onClick={() => setToast(null)} aria-label="Fermer le message" className="pressable flex-none text-fg3">×</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ActionButton({ primary, onClick, disabled, icon, children }: { primary?: boolean; onClick: () => void; disabled?: boolean; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="pressable inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-[14.5px] font-semibold disabled:opacity-45 sm:flex-none"
      style={primary ? { background: "var(--tone)", color: "#fff" } : { background: "var(--fill-2)", color: "var(--fg)" }}
    >
      {icon}
      {children}
    </button>
  );
}

function ProposalCard({ proposal, project, machines, compact, onOpen, children }: { proposal: Proposal; project: InnovationProject; machines: Machines; compact?: boolean; onOpen: (id: string) => void; children: React.ReactNode }) {
  const { item, note, isNew, decision, auto, evolution } = proposal;
  const fit = fitOf(item, machines);
  const novelty = noveltyOf(item);
  const declared = HARDWARE_META[item.hardware.compatibility];
  const hardware = fit ? { color: VERDICT_META[fit.verdict].color, label: fit.best ? `${fit.best.label} : ${VERDICT_META[fit.verdict].label.toLowerCase()}` : VERDICT_META[fit.verdict].label } : declared;
  const priority = PRIORITY_META[item.priority];
  const sources = [
    item.officialSource,
    ...(item.documentationUrl ? [{ name: "Documentation", url: item.documentationUrl }] : []),
    ...(item.githubUrl ? [{ name: "Code source", url: item.githubUrl }] : []),
  ];
  return (
    <article className="glass materialize flex h-full min-w-0 flex-col p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip>{item.category}</Chip>
        <Chip color={priority.color}>Priorité {priority.label.toLowerCase()}</Chip>
        {novelty ? <Chip color={novelty.recent ? "var(--ok)" : "var(--fg-3)"}>{novelty.label}</Chip> : null}
        {evolution ? <Chip color="var(--info)">Déjà proposée, a évolué</Chip> : isNew === false ? <Chip color="var(--fg-2)">Fiche actualisée</Chip> : isNew ? <Chip color="var(--gold)"><Sparkles size={12} aria-hidden />Nouvelle</Chip> : null}
        {decision?.decision === "dismissed" ? <Chip color="var(--fg-3)">Archivée par toi</Chip> : auto ? <Chip color="var(--fg-3)">Sans décision</Chip> : null}
      </div>
      <h3 className={`title mt-3 [overflow-wrap:anywhere] ${compact ? "text-[17px]" : "text-[19px] md:text-[21px]"}`}>{item.name}</h3>
      {note ? <p className="mt-1.5 text-[13.5px] font-medium" style={{ color: "color-mix(in srgb, var(--tone) 70%, var(--fg))" }}>{note}</p> : null}

      <div className="well mt-3 px-3.5 py-3">
        <div className="text-[12px] font-semibold text-fg3">{INTEREST_LABEL[project]}</div>
        <p className={`mt-1 text-[14px] text-fg ${compact ? "clamp-3" : ""}`}>{item.useCase}</p>
      </div>

      {compact ? null : (
        <dl className="mt-3 grid grid-cols-1 gap-2 text-[13.5px] sm:grid-cols-2">
          <div className="well flex gap-2.5 px-3.5 py-2.5 sm:col-span-2">
            <Cpu size={16} className="mt-0.5 flex-none" style={{ color: hardware.color }} aria-hidden />
            <div className="min-w-0">
              <dt className="text-[12px] text-fg3">Compatibilité théorique</dt>
              <dd className="font-semibold">{hardware.label}</dd>
              {fit?.best ? <dd className="mt-0.5 text-fg2">{fit.best.reasons.join(" · ")}</dd> : item.hardware.detail ? <dd className="mt-0.5 text-fg2">{item.hardware.detail}</dd> : null}
            </div>
          </div>
          <div className="well flex gap-2.5 px-3.5 py-2.5">
            <Wallet size={16} className="mt-0.5 flex-none text-fg3" aria-hidden />
            <div className="min-w-0">
              <dt className="text-[12px] text-fg3">Coût</dt>
              <dd className="font-semibold">{COST_LABEL[item.cost.kind]}</dd>
              {item.cost.detail ? <dd className="mt-0.5 text-fg2">{item.cost.detail}</dd> : null}
            </div>
          </div>
          <div className="well flex gap-2.5 px-3.5 py-2.5">
            <Gauge size={16} className="mt-0.5 flex-none text-fg3" aria-hidden />
            <div className="min-w-0">
              <dt className="text-[12px] text-fg3">Difficulté</dt>
              <dd className="font-semibold">{DIFFICULTY_LABEL[item.difficulty]}</dd>
              {item.learningTime ? <dd className="mt-0.5 text-fg2">Apprentissage : {item.learningTime}</dd> : null}
            </div>
          </div>
        </dl>
      )}

      {compact ? (
        <p className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-fg2">
          <span className="inline-flex items-center gap-1"><Cpu size={13} style={{ color: hardware.color }} aria-hidden />{hardware.label}</span>
          <span>{COST_LABEL[item.cost.kind]}</span>
          <span>Difficulté {DIFFICULTY_LABEL[item.difficulty].toLowerCase()}</span>
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Sources">
          {sources.map((s) => <SourceLink key={`${s.name}-${s.url ?? ""}`} source={s} />)}
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        {children}
        <button type="button" onClick={() => onOpen(item.id)} className="pressable inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold text-fg2">
          <BookOpen size={15} aria-hidden />Fiche complète
        </button>
      </div>
    </article>
  );
}
