"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, UNREAD_EVENT } from "@/lib/notifications/client";

const REFRESH = 5 * 60_000;

/** Cloche et nombre de non lues, relu au retour dans l'app, à l'arrivée d'une alerte et toutes les 5 minutes à l'écran. */
export function NotificationBell() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const load = () => {
      if (document.visibilityState !== "visible") return;
      api<{ unread: number }>("?compteur=1").then((r) => setUnread(r.unread)).catch(() => {});
    };
    const onUnread = (e: Event) => setUnread((e as CustomEvent<number>).detail);
    const onMessage = (e: MessageEvent) => e.data?.type === "daily:notification" && load();
    load();
    const id = setInterval(load, REFRESH);
    document.addEventListener("visibilitychange", load);
    window.addEventListener(UNREAD_EVENT, onUnread);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener(UNREAD_EVENT, onUnread);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, []);
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    void (unread ? nav.setAppBadge?.(unread) : nav.clearAppBadge?.())?.catch(() => {});
  }, [unread]);
  return (
    <Link href="/notifications" aria-label={unread ? `Notifications, ${unread} non lue${unread > 1 ? "s" : ""}` : "Notifications"} title="Notifications" className="glass-clear glass-liquid pressable relative grid size-11 flex-none place-items-center">
      <Bell size={18} aria-hidden />
      {unread ? <span className="num absolute -right-0.5 -top-0.5 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-[#e0314b] px-1 text-[11px] font-bold leading-none text-white" aria-hidden>{unread > 99 ? "99+" : unread}</span> : null}
    </Link>
  );
}
