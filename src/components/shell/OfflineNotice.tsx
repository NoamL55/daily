"use client";

import { CloudOff } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { formatDateTime } from "@/lib/time";

const META = 'meta[name="daily-copie"]';
const subscribe = (notify: () => void) => {
  addEventListener("online", notify);
  addEventListener("offline", notify);
  addEventListener("daily:copie", notify);
  return () => {
    removeEventListener("online", notify);
    removeEventListener("offline", notify);
    removeEventListener("daily:copie", notify);
  };
};
/** Date de la copie affichée (posée par public/sw.js), ou null si la page vient du serveur. */
const copyDate = () => document.querySelector<HTMLMetaElement>(META)?.content ?? null;

/** Dit quand la page n'est pas à jour, et de quand datent les données. */
export function OfflineNotice() {
  const pathname = usePathname();
  const copy = useSyncExternalStore(subscribe, copyDate, () => null);
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const first = useRef(pathname);

  // Le réseau revient pour de bon (une seconde de suite) : la copie est remplacée par la vraie page.
  // Un simple clignotement, ou un départ vers une autre page, ne doit rien recharger.
  useEffect(() => {
    if (!copy) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = () => clearTimeout(timer);
    const back = () => {
      cancel();
      timer = setTimeout(() => navigator.onLine && location.reload(), 1000);
    };
    addEventListener("online", back);
    addEventListener("offline", cancel);
    addEventListener("pagehide", cancel);
    return () => {
      cancel();
      removeEventListener("online", back);
      removeEventListener("offline", cancel);
      removeEventListener("pagehide", cancel);
    };
  }, [copy]);

  // Une navigation réussie dans l'app vient du serveur : ce n'est plus une copie.
  useEffect(() => {
    if (first.current === pathname) return;
    document.querySelector(META)?.remove();
    dispatchEvent(new Event("daily:copie"));
  }, [pathname]);

  // Sans réseau, un lien ouvre directement la copie gardée, au lieu d'attendre l'échec de la navigation interne.
  useEffect(() => {
    if (online && !copy) return;
    const open = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (a.origin !== location.origin || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      if (a.hash && a.pathname === location.pathname && a.search === location.search) return;
      e.preventDefault();
      e.stopPropagation();
      // Une autre semaine n'a pas de copie à elle : le planning gardé les contient toutes.
      const week = (a.pathname === "/agenda" || a.pathname === "/ecole") && new URLSearchParams(a.search).get("date");
      location.assign(week ? `/planning?semaine=${week}` : a.href);
    };
    document.addEventListener("click", open, true);
    return () => document.removeEventListener("click", open, true);
  }, [online, copy]);

  if (online && !copy) return null;
  return (
    <div role="status" className="glass-clear mt-2 flex items-center gap-2.5 py-1.5 pl-4 pr-1.5 text-[13.5px]">
      <CloudOff size={16} className="flex-none text-warn" aria-hidden />
      <span className="min-w-0 flex-1">{online ? "Réseau trop lent" : "Hors connexion"}{copy ? `, données du ${formatDateTime(copy)}` : ", lecture seule"}</span>
      <button type="button" onClick={() => location.reload()} className="pressable min-h-9 flex-none rounded-full bg-fill2 px-3 font-medium">Réessayer</button>
    </div>
  );
}
