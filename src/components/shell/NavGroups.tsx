"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { NAV_GROUPS, type NavGroupId, type NavItem } from "@/lib/nav";
import { NAV_ICONS } from "./icons";

const STORAGE_KEY = "daily:nav-groups";
const CHANGE_EVENT = "daily:nav-groups-change";
/** Groupes ouverts par défaut, tant que l'utilisateur n'a rien choisi. */
const DEFAULT_OPEN: Partial<Record<NavGroupId, boolean>> = { quotidien: true };

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** État replié / déplié des groupes du menu, mémorisé dans le navigateur (localStorage). */
export function useNavGroupsState(): [Partial<Record<NavGroupId, boolean>>, (id: NavGroupId, open: boolean) => void] {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const state = useMemo<Partial<Record<NavGroupId, boolean>>>(() => {
    if (!raw) return DEFAULT_OPEN;
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? (parsed as Partial<Record<NavGroupId, boolean>>) : DEFAULT_OPEN;
    } catch {
      return DEFAULT_OPEN;
    }
  }, [raw]);
  const set = useCallback(
    (id: NavGroupId, open: boolean) => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, [id]: open }));
      } catch {
        /* navigation privée : l'état reste valable jusqu'au rechargement */
      }
      window.dispatchEvent(new Event(CHANGE_EVENT));
    },
    [state],
  );
  return [state, set];
}

type LinkFn = (href: string) => string;

/** Menu latéral (ordinateur) : groupes repliables, celui de la page affichée toujours ouvert. */
export function SidebarNav({ activeHref, activeGroup, link }: { activeHref: string | null; activeGroup: NavGroupId | null; link: LinkFn }) {
  const [openState, setOpen] = useNavGroupsState();
  return (
    <nav aria-label="Rubriques" className="no-scrollbar flex-1 overflow-y-auto px-2.5 pb-3">
      {NAV_GROUPS.map((group) => {
        const forced = group.id === activeGroup;
        const open = forced || openState[group.id] === true;
        const panelId = `nav-group-${group.id}`;
        return (
          <div key={group.id} className="mt-1.5 first:mt-0">
            <button
              type="button"
              onClick={() => setOpen(group.id, !open)}
              aria-expanded={open}
              aria-controls={panelId}
              disabled={forced}
              title={forced ? "Groupe de la page affichée" : undefined}
              className="hover-fill flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-fg3 disabled:cursor-default"
            >
              <span>{group.label}</span>
              <ChevronDown size={14} aria-hidden className={`transition-transform duration-200 ${open ? "" : "-rotate-90"} ${forced ? "opacity-0" : ""}`} />
            </button>
            <div id={panelId} className={`nav-collapse ${open ? "is-open" : ""}`} inert={!open}>
              <div className="min-h-0 space-y-0.5 overflow-hidden">
                {group.items.map((item) => (
                  <SidebarLink key={item.href} item={item} active={item.href === activeHref} href={link(item.href)} />
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function SidebarLink({ item, active, href }: { item: NavItem; active: boolean; href: string }) {
  const Icon = NAV_ICONS[item.icon];
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`pressable hover-fill flex items-center gap-3 rounded-[14px] px-3 py-[8px] text-[14.5px] font-medium ${active ? "bg-fill2 text-fg shadow-[inset_0_1px_0_var(--glass-shine)]" : "text-fg2"}`}
    >
      <Icon size={18} strokeWidth={active ? 2.3 : 1.9} style={active ? { color: "var(--accent)" } : undefined} aria-hidden />
      {item.label}
    </Link>
  );
}

/** Contenu de la feuille « Plus » (mobile) : tous les groupes, en grille de grandes cibles tactiles. */
export function SheetNav({ activeHref, link, onNavigate }: { activeHref: string | null; link: LinkFn; onNavigate: () => void }) {
  return (
    <div className="space-y-4">
      {NAV_GROUPS.map((group) => (
        <section key={group.id} aria-labelledby={`sheet-group-${group.id}`}>
          <h3 id={`sheet-group-${group.id}`} className="mb-2 px-1 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-fg3">{group.label}</h3>
          <div className="grid grid-cols-3 gap-2">
            {group.items.map((item) => {
              const Icon = NAV_ICONS[item.icon];
              const active = item.href === activeHref;
              return (
                <Link
                  key={item.href}
                  href={link(item.href)}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={`pressable well flex min-h-[72px] min-w-0 flex-col items-center justify-center gap-1.5 px-1 py-3 text-center text-[12.5px] font-medium leading-tight ${active ? "!bg-fill2 text-fg" : "text-fg2"}`}
                >
                  <Icon size={22} style={active ? { color: "var(--accent)" } : undefined} aria-hidden />
                  <span className="max-w-full break-words">{item.short ?? item.label}</span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
