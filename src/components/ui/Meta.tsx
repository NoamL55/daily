import { BadgeCheck, CircleHelp, ExternalLink, MessageCircleQuestion, Newspaper } from "lucide-react";
import type { Confirmation, Source } from "@/lib/schema/briefing";
import { formatDateTime, freshnessOf, relativeTime } from "@/lib/time";
import { Chip } from "./Card";

const CONFIRMATION: Record<Confirmation, { label: string; color: string; icon: typeof BadgeCheck }> = {
  official: { label: "Officiel", color: "var(--ok)", icon: BadgeCheck },
  press: { label: "Presse fiable", color: "var(--info)", icon: Newspaper },
  rumor: { label: "Rumeur", color: "var(--warn)", icon: MessageCircleQuestion },
  unconfirmed: { label: "Non confirmé", color: "var(--fg-3)", icon: CircleHelp },
};

/** Distingue toujours l'officiel, le journalistique et la rumeur. */
export function ConfirmationBadge({ value }: { value: Confirmation }) {
  const c = CONFIRMATION[value];
  const Icon = c.icon;
  return <Chip color={c.color}><Icon size={12} aria-hidden />{c.label}</Chip>;
}

/** Fraîcheur d'une rubrique : on dit depuis quand l'information a été vérifiée, sans jamais la supposer à jour. */
export function FreshnessChip({ checkedAt, freshMinutes = 180, staleMinutes = 720 }: { checkedAt?: string | null; freshMinutes?: number; staleMinutes?: number }) {
  const state = freshnessOf(checkedAt, freshMinutes, staleMinutes);
  const color = state === "fresh" ? "var(--ok)" : state === "aging" ? "var(--warn)" : state === "stale" ? "var(--bad)" : "var(--fg-3)";
  const text = state === "unknown" ? "Vérification non datée" : `Vérifié ${relativeTime(checkedAt)}`;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] text-fg3" title={checkedAt ? formatDateTime(checkedAt) : undefined}>
      <span className="dot !size-[7px]" style={{ color }} />
      <span suppressHydrationWarning>{text}</span>
    </span>
  );
}

export function SourceLink({ source }: { source: Source }) {
  const content = (
    <>
      <span className="min-w-0 break-words">{source.name}</span>
      {source.url ? <ExternalLink size={12} className="flex-none" aria-hidden /> : null}
    </>
  );
  return source.url ? (
    <a href={source.url} target="_blank" rel="noopener noreferrer" className="pressable hover-fill inline-flex max-w-full items-center gap-1.5 rounded-full bg-fill px-2.5 py-1 text-[12.5px] text-fg2">{content}</a>
  ) : (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-fill px-2.5 py-1 text-[12.5px] text-fg2">{content}</span>
  );
}

export function SourceList({ sources, label = "Sources" }: { sources: Source[]; label?: string }) {
  if (!sources.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[12.5px] text-fg3">{label}</span>
      {sources.map((s, i) => <SourceLink key={`${s.name}-${i}`} source={s} />)}
    </div>
  );
}
