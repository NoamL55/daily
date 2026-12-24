"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { todayParis } from "@/lib/time";

const MIN = 60_000;

/**
 * Remplace une page restée ouverte quand une édition arrive. Vérifie au retour sur la page, toutes les 2 minutes entre 7 h et 10 h
 * tant que l'édition du jour manque, puis toutes les 30 minutes : plus souvent, la base gratuite ne dormirait jamais.
 */
export function EditionWatcher() {
  const router = useRouter();
  useEffect(() => {
    let known: string | null = null;
    let hasToday = false;
    let last = 0;
    const check = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      last = Date.now();
      const res = await fetch("/api/v1/edition", { cache: "no-store", credentials: "same-origin" }).catch(() => null);
      if (!res?.ok) return;
      const e = (await res.json()) as { today: string; date: string | null; version: string | null };
      const now = `${e.today}|${e.date}|${e.version}`;
      hasToday = e.date === e.today;
      // Première vérification : la page elle-même peut être une ancienne copie gardée par l'appareil.
      const shown = document.querySelector<HTMLElement>("[data-daily-version]")?.dataset.dailyVersion;
      const old = known === null && shown && e.version && !new URLSearchParams(location.search).has("d") && shown !== e.version;
      if (old || (known !== null && known !== now)) router.refresh();
      known = now;
    };
    const tick = () => {
      const hour = Number(new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/Paris" }).format(new Date()));
      const every = !hasToday && hour >= 7 && hour < 10 ? 2 * MIN : 30 * MIN;
      if (Date.now() - last >= every || (known !== null && !known.startsWith(todayParis()))) void check();
    };
    const back = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 20_000) void check();
    };
    // Après l'affichage : la page vient d'être calculée, rien ne presse.
    const first = setTimeout(() => void check(), 8000);
    const timer = setInterval(tick, MIN);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
    };
  }, [router]);
  return null;
}
