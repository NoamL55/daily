"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowUpDown, BookOpen, Check, Cpu, ExternalLink, FolderGit2, Lightbulb, RotateCcw, Search, SearchX, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { BlockView } from "@/components/blocks/BlockRenderer";
import { ChartEngine } from "@/components/charts/ChartEngine";
import { Chip, Empty } from "@/components/ui/Card";
import { FavoriteButton } from "@/components/ui/FavoriteButton";
import { SourceLink } from "@/components/ui/Meta";
import { Photo } from "@/components/ui/Photo";
import { COST_LABEL, DIFFICULTY_LABEL, HARDWARE_META, MATURITY_LABEL, PRIORITY_META, PROJECT_META, STATUS_META, TARGET_LABEL } from "@/lib/innovation-meta";
import type { Tone } from "@/lib/nav";
import type { Innovation, InnovationProject } from "@/lib/schema/innovation";
import { noveltyOf, type Machines } from "@/lib/compat";
import { innovationSearchText, matchesInnovation } from "./InnovationComparison";
import { FitPanel, PersonalPanel } from "./InnovationPersonal";

export { InnovationComparison } from "./InnovationComparison";

/* ---------- Libellés ---------- */

const USE_CASE_LABEL: Record<InnovationProject, string> = {
  dars: "Fonctionnalité potentielle pour DARS",
  "le-dernier-soleil": "Cas d'utilisation dans Le Dernier Soleil",
};
const FAVORITE_SECTION: Record<InnovationProject, string> = { dars: "Innovations DARS", "le-dernier-soleil": "Le Dernier Soleil" };
const INDEPENDENCE_NOTE: Record<InnovationProject, string> = {
  dars: "DAILY ne modifie jamais DARS. Intégrer cette technologie relève d'une décision distincte.",
  "le-dernier-soleil": "DAILY ne modifie ni le projet ni son scénario. Adopter cette technologie relève d'une décision distincte.",
};
const HARDWARE_SHORT: Record<Innovation["hardware"]["compatibility"], string> = {
  compatible: "Matériel compatible",
  limited: "Compatible avec des limites",
  incompatible: "Matériel incompatible",
  unknown: "Compatibilité inconnue",
};

function frDate(date: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}

function innovationHref(project: InnovationProject, id: string): string {
  return `${PROJECT_META[project].href}?fiche=${encodeURIComponent(id)}`;
}

function favoriteOf(item: Innovation, project: InnovationProject) {
  return { id: item.id, date: "innovations", title: item.name, section: FAVORITE_SECTION[project], href: innovationHref(project, item.id), summary: item.description, image: item.images?.[0]?.url };
}

/* ---------- Carte ---------- */

type CardProps = {
  item: Innovation;
  project: InnovationProject;
  /** Fiche référencée par le briefing du jour. */
  highlighted?: boolean;
  /** Carte large : illustration à côté du texte. */
  featured?: boolean;
  /** Ouvre le panneau de détail. Sans cette fonction, la carte est un lien vers la fiche dans sa bibliothèque. */
  onOpen?: (id: string) => void;
  /** Précise le projet sur la carte (tableau de bord commun). */
  showProject?: boolean;
  /** Raison du signalement, fournie par le briefing. */
  note?: string;
  index?: number;
  className?: string;
};

export function InnovationCard({ item, project, highlighted, featured, onOpen, showProject, note, index, className = "" }: CardProps) {
  const image = item.images?.[0];
  const wide = Boolean(featured && image);
  const important = (item.priority === "critical" || item.priority === "high") && item.status !== "rejected";
  const hardware = HARDWARE_META[item.hardware.compatibility];
  const stretch = "text-left after:absolute after:inset-0 after:rounded-[var(--radius)]";
  return (
    <article
      data-tone={PROJECT_META[project].tone}
      className={`glass lift materialize group relative flex min-w-0 flex-col overflow-hidden ${important ? "glass-tone" : ""} ${wide ? "sm:flex-row" : ""} ${className}`}
      style={index !== undefined ? ({ "--i": Math.min(index, 12) } as React.CSSProperties) : undefined}
    >
      {image ? <Photo image={image} className={wide ? "aspect-[16/9] w-full sm:aspect-auto sm:min-h-[250px] sm:w-[44%] sm:flex-none" : "aspect-[16/9] w-full"} /> : null}
      <div className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {showProject ? <Chip color="var(--fg-2)">{PROJECT_META[project].short}</Chip> : null}
          <Chip>{item.category}</Chip>
          <Chip color={STATUS_META[item.status].color}>{STATUS_META[item.status].label}</Chip>
          {highlighted ? <Chip color="var(--gold)"><Sparkles size={12} aria-hidden />Signalée aujourd&apos;hui</Chip> : null}
        </div>
        <h3 className={`title mt-3 ${wide ? "text-[22px] md:text-[25px]" : "text-[18.5px]"}`}>
          {onOpen ? (
            <button type="button" onClick={() => onOpen(item.id)} aria-haspopup="dialog" className={stretch}>{item.name}</button>
          ) : (
            <Link href={innovationHref(project, item.id)} className={stretch}>{item.name}</Link>
          )}
        </h3>
        {note ? <p className="mt-1.5 text-[13.5px] font-medium" style={{ color: "color-mix(in srgb, var(--tone) 70%, var(--fg))" }}>{note}</p> : null}
        <p className={`mt-1.5 text-[14px] text-fg2 ${wide ? "clamp-4" : "clamp-3"}`}>{item.description}</p>
        <ul className="mt-3.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-fg2">
          <li className="inline-flex items-center gap-1.5"><span className="dot !size-[7px]" style={{ color: PRIORITY_META[item.priority].color }} aria-hidden />Priorité {PRIORITY_META[item.priority].label.toLowerCase()}</li>
          <li className="inline-flex items-center gap-1.5" title={hardware.label}><Cpu size={13} style={{ color: hardware.color }} aria-hidden />{HARDWARE_SHORT[item.hardware.compatibility]}</li>
          <li>{COST_LABEL[item.cost.kind]}</li>
          {item.openSource === true ? <li className="inline-flex items-center gap-1"><Check size={13} className="text-ok" aria-hidden />Open source</li> : null}
        </ul>
        <div className="mt-auto flex items-center justify-between gap-3 pt-3.5">
          <span className="truncate text-[12.5px] text-fg3">Découverte le {frDate(item.discoveredAt)}</span>
          <span className="relative z-[1]"><FavoriteButton item={favoriteOf(item, project)} /></span>
        </div>
      </div>
    </article>
  );
}

/* ---------- Feuille animée (volet à droite sur ordinateur, feuille montante sur mobile) ---------- */

const noopSubscribe = () => () => {};
function useMounted(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}
function subscribeDesktop(callback: () => void) {
  const query = window.matchMedia("(min-width: 768px)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribeDesktop, () => window.matchMedia("(min-width: 768px)").matches, () => false);
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

function Sheet({ open, onClose, labelledBy, tone, children }: { open: boolean; onClose: () => void; labelledBy: string; tone: Tone; children: React.ReactNode }) {
  const mounted = useMounted();
  const desktop = useIsDesktop();
  const reduce = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => (panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current)?.focus({ preventScroll: true }));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!panel.current.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  if (!mounted) return null;
  const hidden = reduce ? { opacity: 0 } : desktop ? { x: "104%" } : { y: "104%" };
  const shown = reduce ? { opacity: 1 } : desktop ? { x: 0 } : { y: 0 };
  return createPortal(
    <div data-tone={tone}>
      <AnimatePresence>
        {open ? (
          <motion.div key="voile" className="fixed inset-0 z-[60] bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.2 }} onClick={onClose} aria-hidden />
        ) : null}
        {open ? (
          <motion.div
            key="feuille"
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            tabIndex={-1}
            initial={hidden}
            animate={shown}
            exit={hidden}
            transition={reduce ? { duration: 0.12 } : { type: "spring", duration: 0.46, bounce: 0.1 }}
            className="glass-thick fixed inset-x-2 bottom-2 z-[61] flex max-h-[90dvh] flex-col overflow-hidden text-fg outline-none md:inset-x-auto md:bottom-3 md:right-3 md:top-3 md:max-h-none md:w-[min(620px,calc(100vw-24px))]"
          >
            {children}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

/* ---------- Panneau de détail : tous les champs de la fiche ---------- */

function Missing({ children = "Non renseigné" }: { children?: React.ReactNode }) {
  return <span className="text-fg3">{children}</span>;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="well min-w-0 px-3.5 py-2.5">
      <dt className="text-[12.5px] text-fg3">{label}</dt>
      <dd className="mt-0.5 text-[14.5px] font-medium [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="title mb-2 text-[15.5px]">{title}</h3>
      {children}
    </section>
  );
}

function Lines({ title, items, color, icon }: { title: string; items: string[]; color?: string; icon?: React.ReactNode }) {
  return (
    <DetailSection title={title}>
      {items.length ? (
        <ul className="space-y-1.5">
          {items.map((line, i) => (
            <li key={i} className="flex gap-2.5 text-[14.5px] text-fg2">
              <span className="mt-[3px] flex-none" style={{ color: color ?? "var(--tone)" }} aria-hidden>{icon ?? <span className="dot mt-[5px] block !size-[6px]" />}</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{line}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px]"><Missing /></p>
      )}
    </DetailSection>
  );
}

function OutLink({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="pressable hover-fill inline-flex h-10 max-w-full items-center gap-2 rounded-full bg-fill px-4 text-[13.5px] font-medium text-fg">
      <span className="flex-none" style={{ color: "var(--tone)" }} aria-hidden>{icon}</span>
      <span className="truncate">{children}</span>
      <ExternalLink size={12} className="flex-none text-fg3" aria-hidden />
    </a>
  );
}

function InnovationDetail({ item, project, machines, highlighted, titleId, onClose }: { item: Innovation; project: InnovationProject; machines: Machines; highlighted: boolean; titleId: string; onClose: () => void }) {
  const images = item.images ?? [];
  const hardware = HARDWARE_META[item.hardware.compatibility];
  const history = [...item.history].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <header className="flex flex-none items-start gap-3 px-5 pb-3.5 pt-5" style={{ boxShadow: "inset 0 -1px 0 var(--line)" }}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip>{item.category}</Chip>
            <Chip color={STATUS_META[item.status].color}>{STATUS_META[item.status].label}</Chip>
            {highlighted ? <Chip color="var(--gold)"><Sparkles size={12} aria-hidden />Signalée aujourd&apos;hui</Chip> : null}
          </div>
          <h2 id={titleId} className="display mt-2.5 text-[26px] [overflow-wrap:anywhere] md:text-[30px]">{item.name}</h2>
          <p className="mt-1 text-[12.5px] text-fg3">
            Découverte le {frDate(item.discoveredAt)}
            {item.updatedAt ? ` · actualisée le ${frDate(item.updatedAt)}` : ""}
            {item.publishedAt ? ` · publiée le ${frDate(item.publishedAt)}` : ""}
            {noveltyOf(item)?.recent === false ? " (technologie déjà ancienne)" : ""}
          </p>
        </div>
        <div className="flex flex-none items-center gap-2">
          <FavoriteButton item={favoriteOf(item, project)} />
          <button type="button" data-autofocus onClick={onClose} aria-label="Fermer la fiche" className="pressable grid size-9 place-items-center rounded-full bg-fill2 text-fg">
            <X size={17} aria-hidden />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pb-[calc(24px+var(--safe-bottom))] pt-5">
        {images.length === 1 ? (
          <figure>
            <Photo image={images[0]} className="aspect-[16/9] rounded-[var(--radius-sm)]" priority />
            {images[0].caption ? <figcaption className="mt-2 text-[12.5px] text-fg3">{images[0].caption}</figcaption> : null}
          </figure>
        ) : images.length > 1 ? (
          <div className="scroll-x no-scrollbar -mx-5 flex gap-3 px-5" role="group" aria-label="Galerie d'illustrations">
            {images.map((image, i) => (
              <figure key={`${image.url}-${i}`} className="w-[84%] flex-none sm:w-[72%]">
                <Photo image={image} className="aspect-[16/10] rounded-[var(--radius-sm)]" priority={i === 0} />
                {image.caption ? <figcaption className="mt-2 text-[12.5px] text-fg3">{image.caption}</figcaption> : null}
              </figure>
            ))}
          </div>
        ) : null}

        <DetailSection title="Mon suivi"><PersonalPanel item={item} project={project} /></DetailSection>

        <DetailSection title="Description">
          <p className="whitespace-pre-line text-[15.5px] leading-relaxed text-fg [overflow-wrap:anywhere]">{item.description}</p>
        </DetailSection>

        <section className="rounded-[var(--radius-sm)] px-4 py-3.5" style={{ background: "color-mix(in srgb, var(--tone) 14%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--tone) 34%, transparent)" }}>
          <h3 className="title flex items-center gap-2 text-[15.5px]"><Lightbulb size={16} style={{ color: "var(--tone)" }} aria-hidden />{USE_CASE_LABEL[project]}</h3>
          <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed [overflow-wrap:anywhere]">{item.useCase}</p>
        </section>

        <DetailSection title="En bref">
          <dl className="grid grid-cols-2 gap-2">
            <Fact label="Priorité"><span className="inline-flex items-center gap-1.5"><span className="dot !size-[7px]" style={{ color: PRIORITY_META[item.priority].color }} aria-hidden />{PRIORITY_META[item.priority].label}</span></Fact>
            <Fact label="État de validation"><span className="inline-flex items-center gap-1.5"><span className="dot !size-[7px]" style={{ color: STATUS_META[item.status].color }} aria-hidden />{STATUS_META[item.status].label}</span></Fact>
            <Fact label="Maturité">{MATURITY_LABEL[item.maturity]}</Fact>
            <Fact label="Difficulté d'intégration">{DIFFICULTY_LABEL[item.difficulty]}</Fact>
            {item.version ? <Fact label="Version">{item.version}</Fact> : null}
            {item.module ? <Fact label="Module concerné">{item.module}</Fact> : null}
            <Fact label="Temps d'apprentissage">{item.learningTime ?? <Missing />}</Fact>
            <Fact label="Coût">
              {COST_LABEL[item.cost.kind]}
              {item.cost.detail ? <span className="mt-0.5 block text-[13px] font-normal text-fg2">{item.cost.detail}</span> : null}
            </Fact>
            <Fact label="Licence">{item.license ?? <Missing>Non renseignée</Missing>}</Fact>
            <Fact label="Open source">{item.openSource === true ? "Oui" : item.openSource === false ? "Non" : <Missing />}</Fact>
            {project === "dars" ? <Fact label="Projet visé">{item.target ? TARGET_LABEL[item.target] : <Missing />}</Fact> : null}
            {project === "le-dernier-soleil" ? <Fact label="Moteurs compatibles">{item.engines?.length ? item.engines.join(", ") : <Missing>Non renseignés</Missing>}</Fact> : null}
          </dl>
        </DetailSection>

        <DetailSection title="Compatibilité avec mes appareils">
          {item.requirements ? <FitPanel item={item} machines={machines} /> : (
            <div className="well px-4 py-3.5">
              <div className="flex items-center gap-2 text-[15px] font-semibold"><Cpu size={17} style={{ color: hardware.color }} aria-hidden />{hardware.label}</div>
              <p className="mt-1.5 text-[14px] text-fg2 [overflow-wrap:anywhere]">{item.hardware.detail ?? <Missing>Configuration nécessaire non renseignée</Missing>}</p>
            </div>
          )}
        </DetailSection>

        {item.testMethod ? <DetailSection title="Comment l'essayer"><p className="text-[14.5px] text-fg2 [overflow-wrap:anywhere]">{item.testMethod}</p></DetailSection> : null}

        <Lines title="Bénéfices" items={item.benefits} color="var(--ok)" icon={<Check size={15} />} />
        <Lines title="Risques et limitations" items={item.risks} color="var(--warn)" icon={<AlertTriangle size={15} />} />
        <Lines title="Dépendances" items={item.dependencies} />
        <Lines title="Alternatives" items={item.alternatives} />

        <DetailSection title="Sources et liens">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-[13.5px]"><span className="text-fg3">Source officielle</span><SourceLink source={item.officialSource} /></div>
            <div className="flex flex-wrap items-center gap-2">
              {item.documentationUrl ? <OutLink href={item.documentationUrl} icon={<BookOpen size={15} />}>Documentation officielle</OutLink> : <span className="text-[13.5px]"><Missing>Documentation non renseignée</Missing></span>}
              {item.githubUrl ? <OutLink href={item.githubUrl} icon={<FolderGit2 size={15} />}>Dépôt GitHub</OutLink> : <span className="text-[13.5px]"><Missing>Aucun dépôt GitHub renseigné</Missing></span>}
            </div>
          </div>
        </DetailSection>

        {item.video ? (
          <DetailSection title="Vidéo de démonstration">
            <BlockView block={{ type: "video", url: item.video.url, title: item.video.title }} />
          </DetailSection>
        ) : null}

        {item.charts?.length ? (
          <DetailSection title="Graphiques">
            <div className="space-y-3">
              {item.charts.map((chart) => <ChartEngine key={chart.id} chart={chart} height={220} />)}
            </div>
          </DetailSection>
        ) : null}

        {item.tags?.length ? (
          <DetailSection title="Étiquettes">
            <div className="flex flex-wrap gap-1.5">{item.tags.map((tag) => <Chip key={tag} color="var(--fg-3)">{tag}</Chip>)}</div>
          </DetailSection>
        ) : null}

        <DetailSection title="Historique des états">
          {history.length ? (
            <ol className="relative space-y-4 pl-5 before:absolute before:bottom-1.5 before:left-[3.5px] before:top-1.5 before:w-px before:bg-[var(--line)]">
              {history.map((entry, i) => (
                <li key={`${entry.date}-${i}`} className="relative">
                  <span className="dot absolute -left-5 top-[6px]" style={{ color: STATUS_META[entry.status].color }} aria-hidden />
                  <div className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
                    <span className="font-semibold">{STATUS_META[entry.status].label}</span>
                    <time dateTime={entry.date} className="text-[12.5px] text-fg3">{frDate(entry.date)}</time>
                  </div>
                  {entry.note ? <p className="mt-0.5 text-[14px] text-fg2 [overflow-wrap:anywhere]">{entry.note}</p> : null}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[14px]"><Missing>Aucun changement d&apos;état enregistré.</Missing></p>
          )}
        </DetailSection>

        <p className="text-[12.5px] text-fg3">{INDEPENDENCE_NOTE[project]}</p>
      </div>
    </>
  );
}

/* ---------- Filtres ---------- */

const SORTS = { priorite: "Priorité", date: "Date de découverte", nom: "Nom" } as const;
type SortKey = keyof typeof SORTS;
type ListKey = "prio" | "cat" | "hw" | "mat" | "etat";
type Filters = { q: string; prio: string[]; cat: string[]; hw: string[]; mat: string[]; etat: string[]; gratuit: boolean; libre: boolean; tri: SortKey; fiche: string | null };

const LIST_KEYS: ListKey[] = ["prio", "cat", "hw", "mat", "etat"];
const URL_KEYS = ["q", ...LIST_KEYS, "gratuit", "libre", "tri", "fiche"];
const ALLOWED: Record<Exclude<ListKey, "cat">, readonly string[]> = {
  prio: Object.keys(PRIORITY_META),
  hw: Object.keys(HARDWARE_META),
  mat: Object.keys(MATURITY_LABEL),
  etat: Object.keys(STATUS_META),
};

function readFilters(params: URLSearchParams): Filters {
  const list = (key: Exclude<ListKey, "cat">) => [...new Set(params.getAll(key).filter((v) => ALLOWED[key].includes(v)))];
  const tri = params.get("tri");
  return {
    q: (params.get("q") ?? "").slice(0, 120),
    prio: list("prio"),
    cat: [...new Set(params.getAll("cat").filter(Boolean))].slice(0, 30),
    hw: list("hw"),
    mat: list("mat"),
    etat: list("etat"),
    gratuit: params.get("gratuit") === "1",
    libre: params.get("libre") === "1",
    tri: tri && tri in SORTS ? (tri as SortKey) : "priorite",
    fiche: params.get("fiche") || null,
  };
}

/** Les paramètres étrangers à la bibliothèque (édition consultée, par exemple) sont conservés. */
function writeFilters(filters: Filters, current: string): string {
  const params = new URLSearchParams(current);
  for (const key of URL_KEYS) params.delete(key);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  for (const key of LIST_KEYS) for (const value of filters[key]) params.append(key, value);
  if (filters.gratuit) params.set("gratuit", "1");
  if (filters.libre) params.set("libre", "1");
  if (filters.tri !== "priorite") params.set("tri", filters.tri);
  if (filters.fiche) params.set("fiche", filters.fiche);
  return params.toString();
}

type Option = { value: string; label: string; count: number; color?: string };
type Group = { key: ListKey; label: string; options: Option[] };

function countBy(items: Innovation[], pick: (item: Innovation) => string): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of items) map.set(pick(item), (map.get(pick(item)) ?? 0) + 1);
  return map;
}

/** Seules les valeurs réellement présentes dans la base sont proposées : aucun filtre sans résultat possible. */
function buildGroups(items: Innovation[]): Group[] {
  const from = <K extends string>(key: ListKey, label: string, pick: (item: Innovation) => K, order: K[], meta: (value: K) => { label: string; color?: string }): Group => {
    const counts = countBy(items, pick);
    return { key, label, options: order.filter((v) => counts.has(v)).map((v) => ({ value: v, count: counts.get(v) ?? 0, ...meta(v) })) };
  };
  const categories = [...countBy(items, (i) => i.category)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
  return [
    from("prio", "Priorité", (i) => i.priority, ["critical", "high", "medium", "low"], (v) => PRIORITY_META[v]),
    { key: "cat" as const, label: "Catégorie", options: categories.map(([value, count]) => ({ value, label: value, count })) },
    from("hw", "Matériel", (i) => i.hardware.compatibility, ["compatible", "limited", "incompatible", "unknown"], (v) => ({ label: HARDWARE_SHORT[v], color: HARDWARE_META[v].color })),
    from("mat", "Maturité", (i) => i.maturity, ["mature", "stable", "beta", "experimental", "research", "unknown"], (v) => ({ label: MATURITY_LABEL[v] })),
    from("etat", "État", (i) => i.status, ["validated", "to-test", "promising", "to-study", "integrated", "rejected"], (v) => STATUS_META[v]),
  ].filter((group) => group.options.length > 0);
}

function FilterChip({ active, onClick, children, color, count }: { active: boolean; onClick: () => void; children: React.ReactNode; color?: string; count?: number }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="pressable inline-flex h-10 flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium md:h-[34px] md:px-3 md:text-[13px]"
      style={active ? { background: "color-mix(in srgb, var(--tone) 30%, transparent)", color: "var(--fg)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--tone) 55%, transparent)" } : { background: "var(--fill)", color: "var(--fg-2)", boxShadow: "inset 0 0 0 1px var(--line)" }}
    >
      {color ? <span className="dot !size-[7px]" style={{ color }} aria-hidden /> : null}
      {children}
      {count !== undefined ? <span className="num font-mono text-[11.5px] text-fg3">{count}</span> : null}
    </button>
  );
}

function FilterGroups({ groups, filters, toggle, setFlag, hasFree, hasOpen, stacked }: { groups: Group[]; filters: Filters; toggle: (key: ListKey, value: string) => void; setFlag: (key: "gratuit" | "libre") => void; hasFree: boolean; hasOpen: boolean; stacked?: boolean }) {
  const row = stacked ? "space-y-2" : "grid grid-cols-[104px_minmax(0,1fr)] items-start gap-3";
  const label = `text-[12.5px] font-medium text-fg3 ${stacked ? "" : "pt-2"}`;
  return (
    <div className={stacked ? "space-y-5" : "space-y-2.5"}>
      {groups.map((group) => (
        <div key={group.key} className={row} role="group" aria-label={group.label}>
          <div className={label}>{group.label}</div>
          <div className="flex flex-wrap gap-1.5">
            {group.options.map((option) => (
              <FilterChip key={option.value} active={filters[group.key].includes(option.value)} onClick={() => toggle(group.key, option.value)} color={option.color} count={option.count}>{option.label}</FilterChip>
            ))}
          </div>
        </div>
      ))}
      {hasFree || hasOpen ? (
        <div className={row} role="group" aria-label="Coût et licence">
          <div className={label}>Coût et licence</div>
          <div className="flex flex-wrap gap-1.5">
            {hasFree ? <FilterChip active={filters.gratuit} onClick={() => setFlag("gratuit")}>Gratuit</FilterChip> : null}
            {hasOpen ? <FilterChip active={filters.libre} onClick={() => setFlag("libre")}>Open source</FilterChip> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Bibliothèque ---------- */

export function InnovationLibrary({ items, project, machines, highlightIds }: { items: Innovation[]; project: InnovationProject; machines: Machines; highlightIds?: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = searchParams.toString();
  const tone = PROJECT_META[project].tone;
  const detailTitle = useId();
  const filtersTitle = useId();

  // L'état local répond instantanément ; l'URL le reflète avec un léger différé.
  const [filters, setFilters] = useState<Filters>(() => readFilters(new URLSearchParams(current)));
  const [sync, setSync] = useState<{ seen: string; pending: string[] }>({ seen: current, pending: [] });
  const [sheetOpen, setSheetOpen] = useState(false);

  // Une URL qui change sans que la bibliothèque l'ait écrite (lien, retour arrière) redevient la référence.
  if (current !== sync.seen) {
    const at = sync.pending.indexOf(current);
    setSync({ seen: current, pending: at >= 0 ? sync.pending.slice(at + 1) : [] });
    if (at < 0) setFilters(readFilters(new URLSearchParams(current)));
  }

  const target = useMemo(() => writeFilters(filters, current), [filters, current]);
  useEffect(() => {
    if (target === current) return;
    const timer = window.setTimeout(() => {
      setSync((s) => ({ ...s, pending: [...s.pending.slice(-8), target] }));
      router.replace(target ? `${pathname}?${target}` : pathname, { scroll: false });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [target, current, pathname, router]);

  const groups = useMemo(() => buildGroups(items), [items]);
  const haystacks = useMemo(() => new Map(items.map((item) => [item.id, innovationSearchText(item)])), [items]);
  const highlights = useMemo(() => new Set(highlightIds ?? []), [highlightIds]);
  const hasFree = useMemo(() => items.some((i) => i.cost.kind === "free"), [items]);
  const hasOpen = useMemo(() => items.some((i) => i.openSource === true), [items]);

  const results = useMemo(() => {
    const kept = items.filter((item) => {
      if (filters.q.trim() && !matchesInnovation(haystacks.get(item.id) ?? "", filters.q)) return false;
      if (filters.prio.length && !filters.prio.includes(item.priority)) return false;
      if (filters.cat.length && !filters.cat.includes(item.category)) return false;
      if (filters.hw.length && !filters.hw.includes(item.hardware.compatibility)) return false;
      if (filters.mat.length && !filters.mat.includes(item.maturity)) return false;
      if (filters.etat.length && !filters.etat.includes(item.status)) return false;
      if (filters.gratuit && item.cost.kind !== "free") return false;
      if (filters.libre && item.openSource !== true) return false;
      return true;
    });
    const byName = (a: Innovation, b: Innovation) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" });
    const byDate = (a: Innovation, b: Innovation) => b.discoveredAt.localeCompare(a.discoveredAt) || byName(a, b);
    return kept.sort(filters.tri === "nom" ? byName : filters.tri === "date" ? byDate : (a, b) => PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank || byDate(a, b));
  }, [items, haystacks, filters]);

  const toggle = useCallback((key: ListKey, value: string) => setFilters((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value] })), []);
  const setFlag = useCallback((key: "gratuit" | "libre") => setFilters((f) => ({ ...f, [key]: !f[key] })), []);
  const open = useCallback((id: string) => setFilters((f) => ({ ...f, fiche: id })), []);
  const closeDetail = useCallback(() => setFilters((f) => ({ ...f, fiche: null })), []);
  const closeSheet = useCallback(() => setSheetOpen(false), []);
  const reset = () => setFilters((f) => ({ q: "", prio: [], cat: [], hw: [], mat: [], etat: [], gratuit: false, libre: false, tri: f.tri, fiche: f.fiche }));

  const activeCount = LIST_KEYS.reduce((n, key) => n + filters[key].length, 0) + Number(filters.gratuit) + Number(filters.libre);
  const filtered = activeCount > 0 || filters.q.trim().length > 0;
  const opened = filters.fiche ? (items.find((item) => item.id === filters.fiche) ?? null) : null;
  const categories = groups.find((g) => g.key === "cat")?.options ?? [];

  if (!items.length) {
    return (
      <div data-tone={tone} className="glass">
        <Empty icon={<Lightbulb size={26} />} title="Aucune innovation enregistrée.">Elles sont ajoutées au fil de la veille.</Empty>
      </div>
    );
  }

  const field = "h-11 rounded-full bg-fill text-[16px] text-fg shadow-[inset_0_0_0_1px_var(--line)] outline-none placeholder:text-fg3 focus-visible:shadow-[inset_0_0_0_2px_var(--tone)] md:text-[14.5px]";
  const groupProps = { groups, filters, toggle, setFlag, hasFree, hasOpen };

  return (
    <div data-tone={tone} className="space-y-4 md:space-y-5">
      <div className="glass p-3 md:p-4" role="search" aria-label="Rechercher et filtrer les fiches">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 basis-[220px]">
            <span className="sr-only">Rechercher une technologie</span>
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg3" aria-hidden />
            <input
              type="search"
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value.slice(0, 120) }))}
              placeholder="Nom, description, catégorie, usage, étiquette"
              autoComplete="off"
              enterKeyHint="search"
              className={`${field} w-full pl-10 pr-4`}
            />
          </label>
          <label className="relative flex-none">
            <span className="sr-only">Trier par</span>
            <ArrowUpDown size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg3" aria-hidden />
            <select value={filters.tri} onChange={(e) => setFilters((f) => ({ ...f, tri: e.target.value as SortKey }))} className={`${field} max-w-[190px] appearance-none pl-9 pr-4 font-medium`}>
              {(Object.keys(SORTS) as SortKey[]).map((key) => <option key={key} value={key}>{SORTS[key]}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => setSheetOpen(true)} aria-haspopup="dialog" className="pressable inline-flex h-11 flex-none items-center gap-2 rounded-full bg-fill2 px-4 text-[14px] font-semibold md:hidden">
            <SlidersHorizontal size={16} aria-hidden />
            Filtres
            {activeCount ? <span className="num grid min-w-5 place-items-center rounded-full px-1.5 text-[12px]" style={{ background: "color-mix(in srgb, var(--tone) 45%, transparent)" }}>{activeCount}</span> : null}
          </button>
        </div>

        {/* Mobile : raccourcis dans un bandeau défilant, le détail des filtres dans une feuille. */}
        <div className="scroll-x no-scrollbar -mx-3 mt-2.5 flex gap-1.5 px-3 md:hidden" role="group" aria-label="Filtres rapides">
          {hasFree ? <FilterChip active={filters.gratuit} onClick={() => setFlag("gratuit")}>Gratuit</FilterChip> : null}
          {hasOpen ? <FilterChip active={filters.libre} onClick={() => setFlag("libre")}>Open source</FilterChip> : null}
          {categories.map((option) => (
            <FilterChip key={option.value} active={filters.cat.includes(option.value)} onClick={() => toggle("cat", option.value)} count={option.count}>{option.label}</FilterChip>
          ))}
        </div>

        {/* Ordinateur : tous les filtres visibles d'un coup d'œil. */}
        <div className="mt-3.5 hidden md:block">
          <FilterGroups {...groupProps} />
        </div>

        <div className="mt-3 flex min-h-9 items-center justify-between gap-3 px-1">
          <p className="text-[13.5px] text-fg2" role="status" aria-live="polite">
            <span className="num font-semibold text-fg">{results.length}</span> {results.length > 1 ? "fiches" : "fiche"}
            {filtered ? <span className="text-fg3"> sur {items.length}</span> : null}
          </p>
          {filtered ? (
            <button type="button" onClick={reset} className="pressable hover-fill inline-flex h-9 items-center gap-1.5 rounded-full bg-fill px-3.5 text-[13px] font-medium text-fg2">
              <RotateCcw size={14} aria-hidden />Réinitialiser
            </button>
          ) : null}
        </div>
      </div>

      {results.length ? (
        <div className="grid grid-flow-row-dense gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
          {results.map((item, i) => {
            const featured = Boolean(item.images?.length) && (item.priority === "critical" || item.priority === "high");
            return <InnovationCard key={item.id} item={item} project={project} highlighted={highlights.has(item.id)} featured={featured} onOpen={open} index={i} className={featured ? "sm:col-span-2" : ""} />;
          })}
        </div>
      ) : (
        <div className="glass">
          <Empty icon={<SearchX size={26} />} title="Aucune fiche ne correspond">
            Aucune des {items.length} fiches ne répond à cette recherche et à ces filtres.
            <button type="button" onClick={reset} className="pressable mx-auto mt-3 flex h-10 items-center gap-1.5 rounded-full bg-fill2 px-4 text-[13.5px] font-semibold text-fg"><RotateCcw size={14} aria-hidden />Réinitialiser</button>
          </Empty>
        </div>
      )}

      <Sheet open={opened !== null} onClose={closeDetail} labelledBy={detailTitle} tone={tone}>
        {opened ? <InnovationDetail key={opened.id} item={opened} project={project} machines={machines} highlighted={highlights.has(opened.id)} titleId={detailTitle} onClose={closeDetail} /> : null}
      </Sheet>

      <Sheet open={sheetOpen && opened === null} onClose={closeSheet} labelledBy={filtersTitle} tone={tone}>
        <header className="flex flex-none items-center justify-between gap-3 px-5 pb-3 pt-5">
          <h2 id={filtersTitle} className="title text-[19px]">Filtres</h2>
          <button type="button" data-autofocus onClick={closeSheet} aria-label="Fermer les filtres" className="pressable grid size-9 place-items-center rounded-full bg-fill2"><X size={17} aria-hidden /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
          <FilterGroups {...groupProps} stacked />
        </div>
        <footer className="flex flex-none items-center gap-2 px-5 pb-[calc(16px+var(--safe-bottom))] pt-3" style={{ boxShadow: "inset 0 1px 0 var(--line)" }}>
          <button type="button" onClick={reset} disabled={!filtered} className="pressable h-12 flex-none rounded-full bg-fill2 px-5 text-[14.5px] font-semibold disabled:opacity-45">Réinitialiser</button>
          <button type="button" onClick={closeSheet} className="pressable h-12 flex-1 rounded-full text-[14.5px] font-semibold" style={{ background: "color-mix(in srgb, var(--tone) 38%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--tone) 60%, transparent)" }}>
            Voir {results.length} {results.length > 1 ? "fiches" : "fiche"}
          </button>
        </footer>
      </Sheet>
    </div>
  );
}
