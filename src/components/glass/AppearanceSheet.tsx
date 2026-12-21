"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { AppearancePanel } from "./AppearancePanel";

/** Panneau « Apparence » : feuille qui monte du bas sur iPhone, volet à droite sur ordinateur. */
export function AppearanceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.div key="scrim" className="fixed inset-0 z-50 bg-black/25" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} aria-hidden />
          <motion.div
            key="sheet"
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label="Apparence"
            tabIndex={-1}
            className="glass-thick fixed inset-x-2 bottom-2 z-50 flex max-h-[86dvh] flex-col outline-none md:inset-x-auto md:bottom-3 md:right-3 md:top-3 md:max-h-none md:w-[420px]"
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.98 }}
            transition={{ type: "spring", bounce: 0, duration: 0.42 }}
          >
            <div className="flex items-center justify-between px-5 pb-2 pt-4">
              <h2 className="display text-[22px]">Apparence</h2>
              <button type="button" onClick={onClose} aria-label="Fermer" className="pressable grid size-9 place-items-center rounded-full bg-fill2"><X size={18} /></button>
            </div>
            <div className="overflow-y-auto overscroll-contain px-5 pb-[calc(20px+var(--safe-bottom))] pt-2"><AppearancePanel /></div>
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
