"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { NotificationCenter } from "@/components/sections/notifications/NotificationCenter";
import { CATEGORY_META, type NotificationView } from "@/lib/notifications/types";

const GROW = { type: "spring", bounce: 0, duration: 0.32 } as const;

/** Notifications en pop-up sous la cloche : la page en cours reste visible derrière. */
export function NotificationPopup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)")];
      const edge = e.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement !== edge && !(e.shiftKey && document.activeElement === ref.current)) return;
      e.preventDefault();
      (e.shiftKey ? items[items.length - 1] : items[0])?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open ? (
        <>
          <motion.div key="voile" className="fixed inset-0 z-50 bg-black/25" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} aria-hidden />
          <motion.div
            key="popup"
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label="Notifications"
            tabIndex={-1}
            className="glass-thick glass-opaque fixed inset-x-2 top-[calc(var(--safe-top)+58px)] z-50 flex max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-74px)] origin-top flex-col outline-none md:left-auto md:right-5 md:top-[68px] md:max-h-[min(720px,calc(100dvh-84px))] md:w-[440px] md:origin-top-right"
            initial={{ opacity: 0, scale: 0.94, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -6 }}
            transition={GROW}
          >
            <div className="flex flex-none items-center justify-between px-5 pb-1 pt-4">
              <h2 className="display text-[22px]">Notifications</h2>
              <button type="button" onClick={onClose} aria-label="Fermer" className="pressable grid size-9 place-items-center rounded-full bg-fill2"><X size={18} aria-hidden /></button>
            </div>
            <div className="min-h-0 overflow-y-auto overscroll-contain px-3 pb-4 pt-1"><NotificationCenter onNavigate={onClose} /></div>
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

/** Bandeau d'une alerte arrivée pendant que DAILY est à l'écran ; disparaît seul, reste sous la souris ou le focus. */
export function NotificationToast({ item, onOpen, onClose }: { item: NotificationView | null; onOpen: (n: NotificationView) => void; onClose: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = item?.id;
  useEffect(() => {
    if (!id) return;
    timer.current = setTimeout(onClose, 8000);
    return () => clearTimeout(timer.current);
  }, [id, onClose]);
  const hold = () => clearTimeout(timer.current);
  const release = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(onClose, 3000);
  };
  return createPortal(
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-2 top-[calc(var(--safe-top)+58px)] z-40 md:left-auto md:right-5 md:top-[68px] md:w-[400px]">
      <AnimatePresence>
        {item ? (
          <motion.div key={item.id} onPointerEnter={hold} onPointerLeave={release} onFocus={hold} onBlur={release} className="glass-thick glass-opaque pointer-events-auto flex items-start gap-2 py-2 pl-4 pr-2" initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={GROW}>
            <Link href={item.href} onClick={() => onOpen(item)} className="min-w-0 flex-1 py-1.5">
              <span className="flex items-center gap-2 text-[12.5px] text-fg3"><span className="dot" style={{ color: CATEGORY_META[item.category].color }} />{CATEGORY_META[item.category].label}</span>
              <span className="mt-0.5 block text-[15px] font-semibold">{item.title}</span>
              <span className="block text-[14px] text-fg2">{item.body}</span>
            </Link>
            <button type="button" onClick={onClose} aria-label="Masquer" className="pressable grid size-9 flex-none place-items-center rounded-full text-fg3"><X size={17} aria-hidden /></button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
