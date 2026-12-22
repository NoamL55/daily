"use client";

import { Bell } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { announceUnread, api, UNREAD_EVENT } from "@/lib/notifications/client";
import type { NotificationView } from "@/lib/notifications/types";
import { NotificationPopup, NotificationToast } from "./NotificationPopup";

const REFRESH = 5 * 60_000;
/** Paramètre d'adresse qui ouvre le pop-up (anciens liens /notifications, alerte touchée sur le téléphone). */
const OPEN_PARAM = "notifications";

/** Cloche et nombre de non lues, relu au retour dans l'app, à l'arrivée d'une alerte et toutes les 5 minutes à l'écran. */
export function NotificationBell() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const asked = params.has(OPEN_PARAM);
  const [unread, setUnread] = useState(0);
  const [opened, setOpened] = useState(false);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<NotificationView | null>(null);
  const known = useRef<number | null>(null);
  const open = opened || asked;
  const isOpen = useRef(open);
  useEffect(() => {
    isOpen.current = open;
  }, [open]);

  useEffect(() => {
    const load = (pushed: boolean) => {
      if (document.visibilityState !== "visible") return;
      api<{ unread: number }>("?compteur=1").then(async (r) => {
        const more = known.current !== null && r.unread > known.current;
        known.current = r.unread;
        setUnread(r.unread);
        // Alerte déjà affichée par le système sur cet appareil : pas de second bandeau.
        if (!more || pushed || isOpen.current) return;
        const { notifications } = await api<{ notifications: NotificationView[] }>("");
        setToast(notifications.find((n) => !n.readAt) ?? null);
      }).catch(() => {});
    };
    const refresh = () => load(false);
    const onUnread = (e: Event) => {
      known.current = (e as CustomEvent<number>).detail;
      setUnread(known.current);
    };
    const onMessage = (e: MessageEvent) => e.data?.type === "daily:notification" && load(true);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- document.body n'existe que dans le navigateur
    setReady(true);
    refresh();
    const id = setInterval(refresh, REFRESH);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener(UNREAD_EVENT, onUnread);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener(UNREAD_EVENT, onUnread);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, []);
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    void (unread ? nav.setAppBadge?.(unread) : nav.clearAppBadge?.())?.catch(() => {});
  }, [unread]);

  const close = useCallback(() => {
    setOpened(false);
    if (!asked) return;
    const rest = new URLSearchParams(params);
    rest.delete(OPEN_PARAM);
    router.replace(rest.size ? `${pathname}?${rest}` : pathname, { scroll: false });
  }, [asked, params, pathname, router]);
  const hideToast = useCallback(() => setToast(null), []);
  const openToast = (n: NotificationView) => {
    setToast(null);
    api<{ unread: number }>("", "PATCH", { ids: [n.id], read: true }).then((r) => announceUnread(r.unread)).catch(() => {});
  };

  return (
    <>
      <button type="button" onClick={() => { setToast(null); setOpened(true); }} aria-haspopup="dialog" aria-expanded={open} aria-label={unread ? `Notifications, ${unread} non lue${unread > 1 ? "s" : ""}` : "Notifications"} title="Notifications" className="glass-clear glass-liquid pressable relative grid size-11 flex-none place-items-center">
        <Bell size={18} aria-hidden />
        {unread ? <span className="num absolute -right-0.5 -top-0.5 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-[#e0314b] px-1 text-[11px] font-bold leading-none text-white" aria-hidden>{unread > 99 ? "99+" : unread}</span> : null}
      </button>
      {ready ? <><NotificationPopup open={open} onClose={close} /><NotificationToast item={open ? null : toast} onOpen={openToast} onClose={hideToast} /></> : null}
    </>
  );
}
