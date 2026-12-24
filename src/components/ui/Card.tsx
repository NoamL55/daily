import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Tone } from "@/lib/nav";

type CardProps = {
  tone?: Tone;
  tinted?: boolean;
  className?: string;
  children: React.ReactNode;
  as?: "section" | "article" | "div";
  index?: number;
  label?: string;
  id?: string;
};

/** Surface de verre. `tone` lui donne l'identité chromatique de sa rubrique. */
export function Card({ tone, tinted, className = "", children, as: Tag = "section", index, label, id }: CardProps) {
  return (
    <Tag id={id} data-tone={tone} aria-label={label} className={`glass ${tinted ? "glass-tone" : ""} materialize ${className}`} style={index !== undefined ? ({ "--i": index } as React.CSSProperties) : undefined}>
      {children}
    </Tag>
  );
}

export function CardHeader({ icon, title, href, meta, children }: { icon?: React.ReactNode; title: string; href?: string; meta?: React.ReactNode; children?: React.ReactNode }) {
  const heading = (
    <span className="flex min-w-0 items-center gap-2">
      {icon ? <span className="flex-none" style={{ color: "var(--tone)" }} aria-hidden>{icon}</span> : null}
      <span className="title min-w-0 break-words text-[15px]">{title}</span>
      {href ? <ChevronRight size={15} className="flex-none text-fg3" aria-hidden /> : null}
    </span>
  );
  return (
    <header className="flex items-center justify-between gap-3 px-4 pt-3.5 md:px-5 md:pt-4">
      <h2 className="min-w-0">{href ? <Link href={href} className="pressable block rounded-lg">{heading}</Link> : heading}</h2>
      <div className="flex min-w-0 max-w-[62%] items-center justify-end gap-2 text-[12.5px] text-fg3">{meta}{children}</div>
    </header>
  );
}

export function PageTitle({ title, subtitle, tone, children }: { title: string; subtitle?: string; tone?: Tone; children?: React.ReactNode }) {
  return (
    <div data-tone={tone} className="mb-3 mt-1 flex flex-wrap items-end md:mt-2 justify-between gap-3 px-1 md:mb-5">
      <div className="min-w-0">
        <h1 className="display text-[28px] md:text-[44px]">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-2xl text-[15px] text-fg2">{subtitle}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

/** Pastille : sur une ligne tant que la place suffit, puis passe à la ligne (jamais coupée par le bord de l'écran). */
export function Chip({ children, color, solid, className = "", title }: { children: React.ReactNode; color?: string; solid?: boolean; className?: string; title?: string }) {
  const c = color ?? "var(--tone)";
  return (
    <span
      title={title}
      className={`inline-flex max-w-full flex-none items-center gap-1.5 rounded-[13px] px-2.5 py-[3px] text-[12px] font-semibold ${className}`}
      style={solid ? { background: c, color: "#fff" } : { background: `color-mix(in srgb, ${c} 18%, transparent)`, color: `color-mix(in srgb, ${c} 78%, var(--fg))`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 32%, transparent)` }}
    >
      {children}
    </span>
  );
}

/**
 * Carte sans contenu : sur téléphone, elle tient sur la ligne de son titre (« Mails importants · Non vérifiés ») ;
 * sur grand écran, où la grille garde sa place, l'explication complète reste affichée.
 */
export function EmptyCard({ icon, title, href, tone, index, status, className = "", children }: { icon: React.ReactNode; title: string; href?: string; tone?: Tone; index?: number; status: string; className?: string; children?: React.ReactNode }) {
  return (
    <Card index={index} tone={tone} className={`pb-3.5 md:pb-4 ${className}`}>
      <CardHeader icon={icon} title={title} href={href} meta={<span className="min-w-0 break-words md:hidden">{status}</span>} />
      <div className="max-md:hidden"><Empty title={status} className="!py-6">{children}</Empty></div>
    </Card>
  );
}

export function Empty({ icon, title, children, className = "" }: { icon?: React.ReactNode; title: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-2 px-6 py-8 text-center ${className}`}>
      {icon ? <div className="text-fg3" aria-hidden>{icon}</div> : null}
      <div className="title text-[15px]">{title}</div>
      {children ? <div className="max-w-sm text-[13.5px] text-fg3">{children}</div> : null}
    </div>
  );
}

export function Stat({ label, value, unit, hint }: { label: string; value: React.ReactNode; unit?: string; hint?: string }) {
  return (
    <div className="well min-w-0 px-3.5 py-3">
      <div className="min-w-0 break-words text-[12.5px] text-fg3">{label}</div>
      <div className="num mt-0.5 min-w-0 break-words text-[22px] font-semibold tracking-tight">{value}{unit ? <span className="ml-0.5 text-[13px] font-medium text-fg3">{unit}</span> : null}</div>
      {hint ? <div className="min-w-0 break-words text-[12px] text-fg3">{hint}</div> : null}
    </div>
  );
}
