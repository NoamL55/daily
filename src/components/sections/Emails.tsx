import { ArrowUpRight, CalendarClock, CircleCheck } from "lucide-react";
import { Chip } from "@/components/ui/Card";
import { anchorId } from "@/lib/links";
import type { Email } from "@/lib/schema/briefing";
import { formatDateTime } from "@/lib/time";

export const EMAIL_STATE: Record<Email["state"], { label: string; color: string; rank: number }> = {
  urgent: { label: "Urgent", color: "var(--bad)", rank: 0 },
  action: { label: "Action nécessaire", color: "var(--warn)", rank: 1 },
  waiting: { label: "En attente", color: "var(--info)", rank: 2 },
  info: { label: "Information", color: "var(--fg-3)", rank: 3 },
  resolved: { label: "Résolu", color: "var(--ok)", rank: 4 },
};

export function sortEmails(emails: Email[]): Email[] {
  return [...emails].sort((a, b) => EMAIL_STATE[a.state].rank - EMAIL_STATE[b.state].rank || Date.parse(b.date) - Date.parse(a.date));
}

/** Gmail uniquement : on n'ouvre jamais un lien arbitraire depuis un mail. */
function safeGmailUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname === "mail.google.com" ? url : null;
  } catch {
    return null;
  }
}

/** `selected` : mail ouvert depuis un lien profond (/mails?id=…), mis en évidence et jamais estompé. */
export function EmailItem({ email, compact, selected }: { email: Email; compact?: boolean; selected?: boolean }) {
  const state = EMAIL_STATE[email.state];
  const resolved = email.state === "resolved";
  const gmail = safeGmailUrl(email.gmailUrl);
  return (
    <article
      id={compact ? undefined : anchorId.mail(email.id)}
      aria-current={selected ? "true" : undefined}
      className={`well scroll-mt-28 px-4 py-3.5 ${resolved && !selected ? "opacity-70" : ""}`}
      style={selected ? { background: "color-mix(in srgb, var(--accent) 12%, var(--fill))", boxShadow: "inset 0 0 0 1.5px color-mix(in srgb, var(--accent) 70%, transparent)" } : undefined}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-fg3">
        <Chip color={state.color}>{resolved ? <CircleCheck size={12} aria-hidden /> : <span className="dot !size-[6px]" />}{state.label}</Chip>
        <span>{formatDateTime(email.date)}</span>
      </div>
      <h3 className="mt-2 text-[16px] font-semibold leading-snug">{email.subject}</h3>
      <p className="mt-0.5 break-words text-[13px] text-fg3">{email.from}</p>
      <p className="mt-1.5 text-[14.5px] text-fg2">{email.summary}</p>
      {/* Un dossier clos n'affiche plus d'action à mener. */}
      {!resolved && (email.action || email.deadline) ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
          {email.action ? <span className="font-medium" style={{ color: `color-mix(in srgb, ${state.color} 75%, var(--fg))` }}>À faire : {email.action}</span> : null}
          {email.deadline ? <span className="inline-flex items-center gap-1 text-fg2"><CalendarClock size={13} aria-hidden />Échéance : {email.deadline}</span> : null}
        </div>
      ) : null}
      {!compact && gmail ? (
        <a href={gmail} target="_blank" rel="noopener noreferrer" className="pressable mt-3 inline-flex items-center gap-1 rounded-full bg-fill2 px-3 py-1.5 text-[13px] font-medium">Ouvrir dans Gmail <ArrowUpRight size={14} aria-hidden /></a>
      ) : null}
    </article>
  );
}
