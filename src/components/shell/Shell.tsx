"use client";

import { ChevronLeft, ChevronRight, Ellipsis, History, Palette, RefreshCw, Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { AppearanceSheet } from "@/components/glass/AppearanceSheet";
import { Logo, LogoMark } from "@/components/glass/Logo";
import { DeepLinkFocus } from "@/components/ui/DeepLinkFocus";
import { NAV, withEdition } from "@/lib/nav";
import { NAV_ICONS } from "./icons";

export type ShellStatus = {
  today: string;
  todayLabel: string;
  updatedLabel: string | null;
  state: "fresh" | "waiting" | "empty" | "error";
  demo: boolean;
  /** Dates des éditions réellement disponibles, de la plus récente à la plus ancienne. */
  editions: string[];
};

const MOBILE_TABS = ["/", "/actus", "/tech", "/psg"];

function isActive(pathname: string, href: string) {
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

const STATE_COPY: Record<ShellStatus["state"], { color: string; text: string }> = {
  fresh: { color: "var(--ok)", text: "Briefing du jour publié" },
  waiting: { color: "var(--warn)", text: "Briefing du jour pas encore publié" },
  empty: { color: "var(--fg-3)", text: "Aucun briefing publié" },
  error: { color: "var(--bad)", text: "Briefings indisponibles" },
};

export function Shell({ status, children }: { status: ShellStatus; children: React.ReactNode }) {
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
  const stateCopy = STATE_COPY[status.state];
  // Navigation entre éditions existantes (la liste est triée de la plus récente à la plus ancienne).
  const position = edition ? status.editions.indexOf(edition) : -1;
  const olderEdition = edition ? (position >= 0 ? status.editions[position + 1] : status.editions.find((d) => d < edition)) : undefined;
  const newerEdition = edition ? (position > 0 ? status.editions[position - 1] : position < 0 ? [...status.editions].reverse().find((d) => d > edition) : undefined) : undefined;
  const editionHref = (date: string | undefined) => (date ? (date === status.today ? pathname : `${pathname}?d=${date}`) : pathname);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- referme le menu au changement de page
  useEffect(() => setMoreOpen(false), [pathname]);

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
        <nav aria-label="Rubriques" className="no-scrollbar flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-3">
          {NAV.map((item, i) => {
            const Icon = NAV_ICONS[item.icon];
            const active = isActive(pathname, item.href);
            const gap = i > 0 && NAV[i - 1].group !== item.group;
            return (
              <Link
                key={item.href}
                href={link(item.href)}
                aria-current={active ? "page" : undefined}
                className={`pressable hover-fill flex items-center gap-3 rounded-[14px] px-3 py-[9px] text-[14.5px] font-medium ${gap ? "!mt-3" : ""} ${active ? "bg-fill2 text-fg shadow-[inset_0_1px_0_var(--glass-shine)]" : "text-fg2"}`}
              >
                <Icon size={18} strokeWidth={active ? 2.3 : 1.9} style={active ? { color: "var(--accent)" } : undefined} aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line px-4 py-3.5">
          <div className="flex items-center gap-2 text-[13px] text-fg2"><span className={`dot ${status.state === "fresh" ? "pulse-dot" : ""}`} style={{ color: stateCopy.color }} />{stateCopy.text}</div>
          {status.updatedLabel ? <div className="mt-0.5 pl-4 text-[12.5px] text-fg3">Actualisé {status.updatedLabel}</div> : null}
        </div>
      </aside>

      {/* Barre supérieure */}
      <header className="sticky top-0 z-20 px-3 pb-2 pt-[calc(10px+var(--safe-top))] md:px-5 md:pt-3">
        <div className="flex items-center gap-2.5">
          <Link href="/" className="md:hidden" aria-label="DAILY, briefing du jour"><LogoMark size={40} /></Link>
          <div className="glass-clear glass-liquid hidden h-11 items-center gap-2.5 px-4 text-[14px] lg:flex">
            <span className="capitalize text-fg2">{status.todayLabel}</span>
            <span className="text-fg3" aria-hidden>|</span>
            <span className="font-semibold"><Clock /></span>
          </div>
          <div className="hidden min-w-0 flex-1 md:flex">{search(false)}</div>
          <div className="min-w-0 flex-1 md:hidden">
            <div className="truncate text-[13px] capitalize text-fg2">{status.todayLabel}</div>
            <div className="flex items-center gap-1.5 truncate text-[12.5px] text-fg3"><span className="dot !size-[7px]" style={{ color: stateCopy.color }} />{status.updatedLabel ? `Actualisé ${status.updatedLabel}` : stateCopy.text}</div>
          </div>
          <button type="button" onClick={refresh} aria-label="Actualiser" title="Actualiser" className="glass-clear glass-liquid pressable grid size-11 flex-none place-items-center">
            <RefreshCw size={18} className={refreshing ? "animate-spin" : ""} aria-hidden />
          </button>
          <button type="button" onClick={() => setAppearanceOpen(true)} aria-label="Apparence : thèmes, couleurs et fond d'écran" title="Apparence" className="glass-clear glass-liquid pressable grid size-11 flex-none place-items-center">
            <Palette size={18} aria-hidden />
          </button>
        </div>
        <div className="mt-2 flex md:hidden">{search(true)}</div>
        {edition ? (
          <div className="glass-clear mt-2 flex items-center gap-1.5 py-1.5 pl-1.5 pr-1.5 text-[13.5px]">
            {olderEdition ? (
              <Link href={editionHref(olderEdition)} aria-label="Édition précédente" title="Édition précédente" className="pressable grid size-8 flex-none place-items-center rounded-full bg-fill2"><ChevronLeft size={17} aria-hidden /></Link>
            ) : (
              <span className="grid size-8 flex-none place-items-center rounded-full bg-fill opacity-40" aria-hidden><ChevronLeft size={17} /></span>
            )}
            <History size={16} className="ml-1 hidden flex-none text-info xs:block" aria-hidden />
            <span className="min-w-0 flex-1 truncate px-1">Édition du <strong className="font-semibold">{editionLabel}</strong></span>
            {newerEdition ? (
              <Link href={editionHref(newerEdition)} aria-label="Édition suivante" title="Édition suivante" className="pressable grid size-8 flex-none place-items-center rounded-full bg-fill2"><ChevronRight size={17} aria-hidden /></Link>
            ) : null}
            <Link href={pathname} className="pressable flex-none rounded-full bg-fill2 px-3 py-1.5 font-medium">Aujourd'hui</Link>
          </div>
        ) : null}
        {status.demo ? (
          <div className="glass-clear mt-2 px-4 py-2 text-[13.5px] text-warn" role="status">Données de démonstration fictives : ce briefing n'est pas réel.</div>
        ) : null}
      </header>

      <main id="contenu" className="px-3 pb-[calc(108px+var(--safe-bottom))] md:px-5 md:pb-10">{children}</main>

      {/* Barre d'onglets flottante — iPhone */}
      <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(10px+var(--safe-bottom))] md:hidden">
        <div className="glass-thick glass-liquid mx-auto flex max-w-md items-stretch justify-between !rounded-full p-1.5">
          {NAV.filter((n) => MOBILE_TABS.includes(n.href)).map((item) => {
            const Icon = NAV_ICONS[item.icon];
            const active = isActive(pathname, item.href);
            return (
              <Link key={item.href} href={link(item.href)} aria-current={active ? "page" : undefined} className="pressable relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[10.5px] font-semibold">
                {active ? <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-fill2 shadow-[inset_0_1px_0_var(--glass-shine)]" transition={{ type: "spring", bounce: 0.15, duration: 0.45 }} /> : null}
                <Icon size={21} strokeWidth={active ? 2.3 : 1.9} className="relative" style={{ color: active ? "var(--accent)" : "var(--fg-2)" }} aria-hidden />
                <span className={`relative truncate ${active ? "text-fg" : "text-fg2"}`}>{item.label === "Actualités" ? "Actus" : item.label === "Tech & IA" ? "Tech" : item.label}</span>
              </Link>
            );
          })}
          <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog" aria-expanded={moreOpen} className="pressable relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[10.5px] font-semibold">
            {!MOBILE_TABS.some((h) => isActive(pathname, h)) ? <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-fill2 shadow-[inset_0_1px_0_var(--glass-shine)]" transition={{ type: "spring", bounce: 0.15, duration: 0.45 }} /> : null}
            <Ellipsis size={21} className="relative text-fg2" aria-hidden />
            <span className="relative text-fg2">Plus</span>
          </button>
        </div>
      </nav>

      {/* Feuille « Plus » — iPhone */}
      <AnimatePresence>
        {moreOpen ? (
          <>
            <motion.div key="s" className="fixed inset-0 z-50 bg-black/30 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMoreOpen(false)} aria-hidden />
            <motion.div
              key="m"
              role="dialog"
              aria-modal="true"
              aria-label="Toutes les rubriques"
              className="glass-thick fixed inset-x-2 bottom-2 z-50 max-h-[82dvh] overflow-y-auto p-4 pb-[calc(16px+var(--safe-bottom))] md:hidden"
              initial={{ y: "105%" }}
              animate={{ y: 0 }}
              exit={{ y: "105%" }}
              transition={{ type: "spring", bounce: 0, duration: 0.42 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => (info.offset.y > 90 || info.velocity.y > 500) && setMoreOpen(false)}
            >
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-fill2" aria-hidden />
              <div className="mb-3 flex items-center justify-between">
                <h2 className="display text-[22px]">Rubriques</h2>
                <button type="button" onClick={() => setMoreOpen(false)} aria-label="Fermer" className="pressable grid size-9 place-items-center rounded-full bg-fill2"><X size={18} /></button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {NAV.map((item) => {
                  const Icon = NAV_ICONS[item.icon];
                  const active = isActive(pathname, item.href);
                  return (
                    <Link key={item.href} href={link(item.href)} onClick={() => setMoreOpen(false)} aria-current={active ? "page" : undefined} className={`pressable well flex flex-col items-center gap-1.5 px-1 py-3.5 text-center text-[12.5px] font-medium ${active ? "!bg-fill2 text-fg" : "text-fg2"}`}>
                      <Icon size={22} style={active ? { color: "var(--accent)" } : undefined} aria-hidden />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>

      <AppearanceSheet open={appearanceOpen} onClose={() => setAppearanceOpen(false)} />
      <DeepLinkFocus />
    </div>
  );
}
