"use client";

import { useEffect, useState } from "react";

function parts(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(total / 86400), h: Math.floor((total % 86400) / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 };
}

export function useNow(intervalMs = 1000): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Compte à rebours vers une date. Affiche `done` une fois l'échéance passée. */
export function Countdown({ to, done = "Maintenant", compact, className = "" }: { to: string; done?: string; compact?: boolean; className?: string }) {
  const now = useNow(compact ? 30_000 : 1000);
  if (!now) return <span className={`num ${className}`}>--</span>;
  const remaining = Date.parse(to) - now.getTime();
  if (Number.isNaN(remaining)) return null;
  if (remaining <= 0) return <span className={className}>{done}</span>;
  const { d, h, m, s } = parts(remaining);
  if (compact) return <span className={`num ${className}`}>{d > 0 ? `${d} j ${h} h` : h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`}</span>;
  const cells = d > 0 ? [[d, "j"], [h, "h"], [m, "min"]] : [[h, "h"], [m, "min"], [s, "s"]];
  return (
    <span className={`num inline-flex items-baseline gap-2 ${className}`} role="timer" aria-live="off">
      {cells.map(([value, unit]) => (
        <span key={unit} className="inline-flex items-baseline gap-0.5">
          <span className="text-[1em] font-semibold">{String(value).padStart(2, "0")}</span>
          <span className="text-[0.45em] font-medium text-fg3">{unit}</span>
        </span>
      ))}
    </span>
  );
}

/** Heure de Paris en direct, en grand. */
export function BigClock({ className = "" }: { className?: string }) {
  const now = useNow(10_000);
  const text = now ? new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).format(now) : "--:--";
  return <span className={`num ${className}`} suppressHydrationWarning>{text}</span>;
}
