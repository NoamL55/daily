"use client";

import { ChevronLeft, ChevronRight, Ellipsis, History, Palette, Plus, RefreshCw, Search, X } from "lucide-react";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, use, useEffect, useState, useTransition } from "react";
import { AppearanceSheet } from "@/components/glass/AppearanceSheet";
import { Logo, LogoMark } from "@/components/glass/Logo";
import { DeepLinkFocus } from "@/components/ui/DeepLinkFocus";
import { activeNavItem, MOBILE_TABS, QUICK_TASK_HREF, withEdition } from "@/lib/nav";
import { NAV_ICONS } from "./icons";
import { SheetNav, SidebarNav } from "./NavGroups";
import { NotificationBell } from "./NotificationBell";
import { OfflineNotice } from "./OfflineNotice";

export type ShellStatus = {
  today: string;
  todayLabel: string;
  /** Lu dans le stockage des briefings : arrive après l'affichage de la coque, sans la retenir. */
  live: Promise<LiveStatus>;
};
export type LiveStatus = {
  updatedLabel: string | null;
  state: "fresh" | "waiting" | "empty" | "error";
  demo: boolean;
  /** Dates des éditions réellement disponibles, de la plus récente à la plus ancienne. */
  editions: string[];
};

function onPath(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function Clock() {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).format(new Date()));
    tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, []);
  return <span className="num" suppressHydrationWarning>{now ?? "--:--"}</span>;
}

const STATE_COPY: Record<LiveStatus["state"], { color: string; text: string }> = {
  fresh: { color: "var(--ok)", text: "Briefing du jour publié" },
  waiting: { color: "var(--warn)", text: "Briefing du jour pas encore publié" },
  empty: { color: "var(--fg-3)", text: "Aucun briefing publié" },
  error: { color: "var(--bad)", text: "Briefings indisponibles" },
};

/** Point d'état ; gris tant que le stockage n'a pas répondu. */
function Dot({ live, className, pulse }: { live: Promise<LiveStatus>; className: string; pulse?: boolean }) {
  const { state } = use(live);
  return <span className={`dot ${className} ${pulse && state === "fresh" ? "pulse-dot" : ""}`} style={{ color: STATE_COPY[state].color }} aria-hidden />;
}
const IdleDot = ({ className }: { className: string }) => <span className={`dot ${className}`} style={{ color: "var(--fg-3)" }} aria-hidden />;

function SideState({ live }: { live: Promise<LiveStatus> }) {
  const { state, updatedLabel } = use(live);
  return (
    <>
      <div className="flex items-center gap-2 text-[13px] text-fg2"><Dot live={live} className="" pulse />{STATE_COPY[state].text}</div>
      {updatedLabel ? <div className="mt-0.5 pl-4 text-[12.5px] text-fg3">Actualisé {updatedLabel}</div> : null}
    </>
  );
}

function SheetState({ live }: { live: Promise<LiveStatus> }) {
  const { state, updatedLabel } = use(live);
  return <><Dot live={live} className="!size-[7px]" />{STATE_COPY[state].text}{updatedLabel ? `, actualisé ${updatedLabel}` : ""}</>;
}

function DemoNotice({ live }: { live: Promise<LiveStatus> }) {
  return use(live).demo ? <div className="glass-clear mt-2 px-4 py-2 text-[13.5px] text-warn" role="status">Données de démonstration fictives : ce briefing n&apos;est pas réel.</div> : null;
}

/** Flèche vers l'édition existante voisine (la liste est triée de la plus récente à la plus ancienne). */
function EditionArrow({ live, edition, today, pathname, side }: { live: Promise<LiveStatus>; edition: string; today: string; pathname: string; side: "older" | "newer" }) {
  const { editions } = use(live);
  const target = side === "older" ? editions.find((d) => d < edition) : editions.findLast((d) => d > edition);
  const Icon = side === "older" ? ChevronLeft : ChevronRight;
  if (!target) return side === "older" ? <NoArrow /> : null;
  const label = side === "older" ? "Édition précédente" : "Édition suivante";
  return <Link href={target === today ? pathname : `${pathname}?d=${target}`} aria-label={label} title={label} className="pressable grid size-8 flex-none place-items-center rounded-full bg-fill2"><Icon size={17} aria-hidden /></Link>;
}
const LOGO_DOT = "absolute -bottom-0.5 -right-0.5 !size-[10px] ring-2 ring-[var(--edge)]";
const NoArrow = () => <span className="grid size-8 flex-none place-items-center rounded-full bg-fill opacity-40" aria-hidden><ChevronLeft size={17} /></span>;

export function Shell({ status, notifications = false, children }: { status: ShellStatus; notifications?: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const requested = params.get("d");
  const edition = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && requested !== status.today ? requested : null;
  const editionLabel = edition ? new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${edition}T12:00:00Z`)) : null;
  const link = (href: string) => withEdition(href, edition);
  const activeItem = activeNavItem(pathname, params);
  const activeTab = MOBILE_TABS.find((t) => t.paths.some((p) => onPath(pathname, p)) || (activeItem !== null && t.groups.includes(activeItem.group)))?.href ?? null;
  // eslint-disable-next-line react-hooks/set-state-in-effect -- referme le menu au changement de page
  useEffect(() => setMoreOpen(false), [pathname]);

  // Feuille « Plus » : fermeture au clavier (Échap).
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMoreOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [moreOpen]);
  // Le glisser vers le bas ne part que de la poignée et de l'en-tête : le reste de la feuille défile normalement.
  const sheetDrag = useDragControls();

  const refresh = () => startRefresh(() => router.refresh());

  // Recherche toujours visible en haut (ordinateur et iPhone) ; sur la page Recherche, le champ reprend la requête en cours.
  const currentQuery = pathname === "/recherche" ? (params.get("q") ?? "") : "";
  const search = (mobile: boolean) => (
    <form action="/recherche" role="search" className={`glass-clear glass-liquid flex min-w-0 flex-1 items-center gap-2.5 px-4 ${mobile ? "h-10" : "h-11 md:max-w-md"}`}>
      <Search size={17} className="flex-none text-fg3" aria-hidden />
      {/* 16 px minimum sur iPhone : en dessous, Safari zoome la page au focus. */}
      <input key={currentQuery} name="q" type="search" enterKeyHint="search" defaultValue={currentQuery} placeholder={mobile ? "Rechercher" : "Rechercher dans tous les briefings"} aria-label="Rechercher dans tous les briefings" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-fg3 md:text-[15px]" />
    </form>
  );

  return (
    <div className="min-h-dvh md:pl-[268px]">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>

      {/* Barre latérale — ordinateur */}
      <aside className="glass-thick fixed bottom-3 left-3 top-3 z-30 hidden w-[244px] flex-col overflow-hidden md:flex">
        <div className="px-5 pb-3 pt-5"><Link href="/" aria-label="DAILY, briefing du jour"><Logo /></Link></div>
        <SidebarNav activeHref={activeItem?.href ?? null} activeGroup={activeItem?.group ?? null} link={link} />
        <div className="border-t border-line px-4 py-3.5">
          <Suspense fallback={<div className="flex items-center gap-2 text-[13px] text-fg3"><IdleDot className="" />Lecture du briefing…</div>}><SideState live={status.live} /></Suspense>
        </div>
      </aside>

      {/* Barre supérieure */}
      <header className="sticky top-0 z-20 px-3 pb-1.5 pt-[calc(6px+var(--safe-top))] md:px-5 md:pt-3">
        <div className="flex items-center gap-2 md:gap-2.5">
          <Link href="/" className="relative flex-none md:hidden" aria-label="DAILY, briefing du jour">
            <LogoMark size={38} />
            <Suspense fallback={<IdleDot className={LOGO_DOT} />}><Dot live={status.live} className={LOGO_DOT} /></Suspense>
          </Link>
          <div className="glass-clear glass-liquid hidden h-11 items-center gap-2.5 px-4 text-[14px] lg:flex">
            <span className="inline-block first-letter:uppercase text-fg2">{status.todayLabel}</span>
            <span className="text-fg3" aria-hidden>|</span>
            <span className="font-semibold"><Clock /></span>
          </div>
          <div className="hidden min-w-0 flex-1 md:flex">{search(false)}</div>
          {/* iPhone : une seule ligne (logo, recherche, actions) ; date, état et apparence sont dans « Plus ». */}
          <div className="flex min-w-0 flex-1 md:hidden">{search(true)}</div>
          {notifications ? <NotificationBell /> : null}
          <button type="button" onClick={refresh} aria-label="Actualiser" title="Actualiser" className="glass-clear glass-liquid pressable grid size-11 flex-none place-items-center">
            <RefreshCw size={18} className={refreshing ? "animate-spin" : ""} aria-hidden />
          </button>
          <button type="button" onClick={() => setAppearanceOpen(true)} aria-label="Apparence : thèmes, couleurs et fond d'écran" title="Apparence" className="glass-clear glass-liquid pressable hidden size-11 flex-none place-items-center md:grid">
            <Palette size={18} aria-hidden />
          </button>
        </div>
        {edition ? (
          <div className="glass-clear mt-2 flex items-center gap-1.5 py-1.5 pl-1.5 pr-1.5 text-[13.5px]">
            <Suspense fallback={<NoArrow />}><EditionArrow live={status.live} edition={edition} today={status.today} pathname={pathname} side="older" /></Suspense>
            <History size={16} className="ml-1 hidden flex-none text-info xs:block" aria-hidden />
            <span className="min-w-0 flex-1 truncate px-1">Édition du <strong className="font-semibold">{editionLabel}</strong></span>
            <Suspense fallback={null}><EditionArrow live={status.live} edition={edition} today={status.today} pathname={pathname} side="newer" /></Suspense>
            <Link href={pathname} className="pressable flex-none rounded-full bg-fill2 px-3 py-1.5 font-medium">Aujourd'hui</Link>
          </div>
        ) : null}
        <OfflineNotice />
        <Suspense fallback={null}><DemoNotice live={status.live} /></Suspense>
      </header>

      <main id="contenu" className="px-3 pb-[calc(84px+var(--safe-bottom))] md:px-5 md:pb-10">{children}</main>

      {/* Barre d'onglets flottante — iPhone : quatre rubriques, « Plus », et l'ajout rapide de tâche à part. */}
      <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(8px,calc(var(--safe-bottom)-8px))] md:hidden">
        <div className="mx-auto flex max-w-md items-center gap-2">
          <div className="glass-thick glass-liquid flex min-w-0 flex-1 items-stretch justify-between !rounded-full p-1">
            {MOBILE_TABS.map((tab) => {
              const Icon = NAV_ICONS[tab.icon];
              const active = activeTab === tab.href && !moreOpen;
              return (
                <Link key={tab.href} href={link(tab.href)} aria-current={active ? "page" : undefined} className="pressable relative flex min-h-11 min-w-0 flex-1 select-none flex-col items-center justify-center gap-0.5 rounded-full py-1 text-[10.5px] font-semibold">
                  {active ? <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-fill2 shadow-[inset_0_1px_0_var(--glass-shine)]" transition={{ type: "spring", bounce: 0.15, duration: 0.45 }} /> : null}
                  <Icon size={21} strokeWidth={active ? 2.3 : 1.9} className="relative" style={{ color: active ? "var(--accent)" : "var(--fg-2)" }} aria-hidden />
                  <span className={`relative max-w-full truncate ${active ? "text-fg" : "text-fg2"}`}>{tab.label}</span>
                </Link>
              );
            })}
            <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog" aria-expanded={moreOpen} className="pressable relative flex min-h-11 min-w-0 flex-1 select-none flex-col items-center justify-center gap-0.5 rounded-full py-1 text-[10.5px] font-semibold">
              {moreOpen || activeTab === null ? <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-fill2 shadow-[inset_0_1px_0_var(--glass-shine)]" transition={{ type: "spring", bounce: 0.15, duration: 0.45 }} /> : null}
              <Ellipsis size={21} className="relative" style={{ color: moreOpen || activeTab === null ? "var(--accent)" : "var(--fg-2)" }} aria-hidden />
              <span className={`relative ${moreOpen || activeTab === null ? "text-fg" : "text-fg2"}`}>Plus</span>
            </button>
          </div>
          <Link href={QUICK_TASK_HREF} aria-label="Nouvelle tâche" title="Nouvelle tâche" className="glass-thick glass-liquid pressable grid size-[52px] flex-none select-none place-items-center !rounded-full">
            <Plus size={24} strokeWidth={2.3} style={{ color: "var(--accent)" }} aria-hidden />
          </Link>
        </div>
      </nav>

      {/* Feuille « Plus » — iPhone : tous les groupes de rubriques */}
      <AnimatePresence>
        {moreOpen ? (
          <>
            <motion.div key="s" className="fixed inset-0 z-50 bg-black/30 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMoreOpen(false)} aria-hidden />
            <motion.div
              key="m"
              role="dialog"
              aria-modal="true"
              aria-label="Toutes les rubriques"
              className="glass-thick fixed inset-x-2 bottom-2 z-50 max-h-[85dvh] overflow-y-auto overscroll-contain p-4 pb-[calc(16px+var(--safe-bottom))] md:hidden"
              initial={{ y: "105%" }}
              animate={{ y: 0 }}
              exit={{ y: "105%" }}
              transition={{ type: "spring", bounce: 0, duration: 0.42 }}
              drag="y"
              dragListener={false}
              dragControls={sheetDrag}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => (info.offset.y > 90 || info.velocity.y > 500) && setMoreOpen(false)}
            >
              <div className="-mx-4 -mt-4 touch-none px-4 pb-3 pt-4" onPointerDown={(e) => sheetDrag.start(e)}>
                <div className="mx-auto h-1.5 w-10 rounded-full bg-fill2" aria-hidden />
              </div>
              <div className="mb-3 flex touch-none items-center justify-between gap-2" onPointerDown={(e) => sheetDrag.start(e)}>
                <h2 className="display text-[22px]">Rubriques</h2>
                <div className="flex items-center gap-2">
                  <Link href={QUICK_TASK_HREF} onClick={() => setMoreOpen(false)} className="pressable inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold text-white" style={{ background: "var(--accent)" }}>
                    <Plus size={16} aria-hidden />Tâche
                  </Link>
                  <button type="button" onClick={() => setMoreOpen(false)} aria-label="Fermer" className="pressable grid size-11 place-items-center rounded-full bg-fill2"><X size={18} aria-hidden /></button>
                </div>
              </div>
              <div className="mb-3 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] first-letter:uppercase text-fg2">{status.todayLabel}</div>
                  <div className="flex items-center gap-1.5 text-[12.5px] text-fg3"><Suspense fallback="Lecture du briefing…"><SheetState live={status.live} /></Suspense></div>
                </div>
                <button type="button" onClick={() => { setMoreOpen(false); setAppearanceOpen(true); }} className="pressable inline-flex h-11 flex-none items-center gap-1.5 rounded-full bg-fill2 px-4 text-[14px] font-semibold"><Palette size={16} aria-hidden />Apparence</button>
              </div>
              <SheetNav activeHref={activeItem?.href ?? null} link={link} onNavigate={() => setMoreOpen(false)} />
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>

      <AppearanceSheet open={appearanceOpen} onClose={() => setAppearanceOpen(false)} />
      <DeepLinkFocus />
    </div>
  );
}
