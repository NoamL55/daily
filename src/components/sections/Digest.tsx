import Link from "next/link";
import { CalendarDays, ChevronRight, CloudSun, Cpu, FlaskConical, Gamepad2, Globe2, Landmark, Mail, MapPin, Newspaper, Shield, ShieldAlert, Star, TrainFront } from "lucide-react";
import type { DigestGroup, DigestGroupId } from "@/lib/digest";

const ICONS: Record<DigestGroupId, React.ComponentType<{ size?: number; "aria-hidden"?: boolean }>> = {
  une: Newspaper,
  monde: Globe2,
  france: Landmark,
  paris: MapPin,
  tech: Cpu,
  securite: ShieldAlert,
  jeux: Gamepad2,
  psg: Shield,
  mails: Mail,
  planning: CalendarDays,
  meteo: CloudSun,
  transports: TrainFront,
  innovations: FlaskConical,
  chabbat: Star,
};

/**
 * Résumé du briefing : une liste de notifications compactes, groupées par rubrique.
 * Chaque ligne ouvre directement le détail dans sa rubrique.
 */
export function BriefingDigest({ groups, className = "" }: { groups: DigestGroup[]; className?: string }) {
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <section aria-labelledby="resume-briefing" className={`glass materialize p-4 md:p-5 ${className}`}>
      <div className="mb-3 flex items-baseline justify-between gap-3 px-1">
        <h2 id="resume-briefing" className="title whitespace-nowrap text-[19px]">Résumé du briefing</h2>
        {total ? <span className="num whitespace-nowrap text-[13px] text-fg3">{total} élément{total > 1 ? "s" : ""}<span className="max-md:hidden"> · {groups.length} rubrique{groups.length > 1 ? "s" : ""}</span></span> : null}
      </div>
      {groups.length ? (
        <div className="gap-3 md:columns-2[&>*]:mb-3 [&>*:last-child]:mb-0">
          {groups.map((group) => {
            const Icon = ICONS[group.id];
            return (
              <section key={group.id} data-tone={group.tone} aria-label={group.label} className="well break-inside-avoid p-1.5">
                <Link href={group.href} className="pressable hover-fill flex items-center gap-2.5 rounded-[var(--radius-xs)] px-2 py-1.5">
                  <span className="grid size-7 flex-none place-items-center rounded-[9px]" style={{ background: "color-mix(in srgb, var(--tone) 22%, transparent)", color: "var(--tone)" }}><Icon size={15} aria-hidden /></span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold" style={{ color: "color-mix(in srgb, var(--tone) 70%, var(--fg))" }}>{group.label}</span>
                  <ChevronRight size={15} className="flex-none text-fg3" aria-hidden />
                  <span className="sr-only">Ouvrir la rubrique</span>
                </Link>
                <ul>
                  {group.items.map((item) => (
                    <li key={item.key}>
                      <Link href={item.href} className="pressable hover-fill flex items-start gap-2.5 rounded-[var(--radius-xs)] px-2 py-2">
                        <span className="dot mt-[7px] !size-[7px] flex-none" style={{ color: item.alert ? "var(--bad)" : (item.badge?.color ?? "var(--tone)") }} aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="clamp-2 text-[14.5px] font-semibold leading-snug">{item.title}</span>
                          {item.context ? <span className="block truncate text-[12.5px] text-fg2">{item.context}</span> : null}
                        </span>
                        {item.meta || item.badge ? (
                          <span className="flex max-w-[42%] flex-none flex-col items-end gap-1 pt-px text-right">
                            {item.meta ? <span className="num text-[12px] text-fg3">{item.meta}</span> : null}
                            {item.badge ? (
                              <span className="max-w-full truncate rounded-full px-2 py-[2px] text-[11.5px] font-medium" style={{ color: `color-mix(in srgb, ${item.badge.color ?? "var(--tone)"} 80%, var(--fg))`, background: `color-mix(in srgb, ${item.badge.color ?? "var(--tone)"} 16%, transparent)` }}>{item.badge.label}</span>
                            ) : null}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <p className="px-1 text-[14px] text-fg3">Rien à résumer pour l&apos;instant : le résumé apparaîtra dès la publication du briefing.</p>
      )}
    </section>
  );
}
