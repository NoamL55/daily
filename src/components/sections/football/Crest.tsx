"use client";

import { useState } from "react";
import { initials } from "./format";

const NAVY = "#1d3f94";

/** Pastille d'initiales, utilisée quand l'image manque ou ne se charge pas. */
export function InitialsBadge({ label, size, round = true }: { label: string; size: number; round?: boolean }) {
  return (
    <span
      aria-hidden
      className={`num grid flex-none place-items-center font-bold ${round ? "rounded-full" : "rounded-[var(--radius-xs)]"}`}
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.3)), letterSpacing: "-0.02em", background: `linear-gradient(140deg, color-mix(in srgb, ${NAVY} 42%, var(--fill)), color-mix(in srgb, var(--tone) 22%, var(--fill)))`, boxShadow: "inset 0 0 0 1px var(--line)" }}
    >
      {label}
    </span>
  );
}

/** Logo d'équipe fourni par le fournisseur, sinon ses initiales. Rien n'est dessiné ni inventé. */
export function Crest({ team, size = 44, className = "" }: { team: { name: string; short?: string; badge?: string }; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!team.badge || failed) return <span className={`inline-flex flex-none ${className}`} title={team.name}><InitialsBadge label={initials(team.name, team.short)} size={size} /></span>;
  return (
    <span className={`relative inline-block flex-none ${className}`} style={{ width: size, height: size }} title={team.name}>
      {/* eslint-disable-next-line @next/next/no-img-element -- logos distants fournis par le fournisseur de données */}
      <img src={team.badge} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="size-full object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.25)]" />
    </span>
  );
}

/** Photo ronde d'un joueur, sinon ses initiales. */
export function PlayerFace({ name, photo, size = 40, className = "" }: { name: string; photo?: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!photo || failed) return <span className={`inline-flex flex-none ${className}`}><InitialsBadge label={initials(name)} size={size} /></span>;
  return (
    <span className={`relative inline-block flex-none overflow-hidden rounded-full bg-fill ${className}`} style={{ width: size, height: size, boxShadow: "inset 0 0 0 1px var(--line)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- photos distantes fournies par le fournisseur de données */}
      <img src={photo} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="size-full object-cover object-top" />
    </span>
  );
}
