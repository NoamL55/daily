import { ArrowDownLeft, ArrowUpRight, History } from "lucide-react";
import { Chip } from "@/components/ui/Card";
import { ConfirmationBadge, SourceLink, SourceList } from "@/components/ui/Meta";
import { Photo } from "@/components/ui/Photo";
import { anchorId } from "@/lib/links";
import { KIND_LABEL, STAGE_META, stageLabel, type MergedTransfer } from "@/lib/football/transfers";
import type { Transfer } from "@/lib/schema/briefing";
import { formatDateTime, formatDay } from "@/lib/time";
import { initials } from "./format";

/* Dossier du mercato tel que publié dans le briefing : aucune information n'est ajoutée ni déduite. */

type Props = { transfer: Transfer | MergedTransfer; compact?: boolean; index?: number; /** Dernière édition lue : signale un dossier qui n'y figure plus. */ latestEdition?: string | null };

const STEPS = 6;

function Face({ transfer, size }: { transfer: Transfer; size: number }) {
  if (!transfer.photo) {
    return (
      <span aria-hidden className="num grid flex-none place-items-center rounded-[var(--radius-xs)] font-bold" style={{ width: size, height: size, fontSize: Math.round(size * 0.3), background: "color-mix(in srgb, var(--tone) 20%, var(--fill))", boxShadow: "inset 0 0 0 1px var(--line)" }}>
        {initials(transfer.player)}
      </span>
    );
  }
  return (
    <span className="relative inline-block flex-none overflow-hidden rounded-[var(--radius-xs)]" style={{ width: size, height: size }}>
      <Photo image={transfer.photo} credit={false} className="!absolute inset-0 size-full" fallbackLabel={transfer.player} />
    </span>
  );
}

export function StageChip({ stage }: { stage: Transfer["stage"] }) {
  const s = STAGE_META[stage];
  return <Chip color={s.color}>{s.label}</Chip>;
}

/** Barre d'avancement en six étapes (rumeur → officiel) ; un dossier démenti ou tombé à l'eau n'en a pas. */
function Progress({ stage }: { stage: Transfer["stage"] }) {
  const s = STAGE_META[stage];
  if (!s.step) return null;
  return (
    <div className="flex items-center gap-1" role="img" aria-label={`Avancement : ${s.label}, étape ${s.step} sur ${STEPS}`}>
      {Array.from({ length: STEPS }, (_, i) => (
        <span key={i} className="h-[5px] flex-1 rounded-full" style={{ background: i < s.step ? s.color : "var(--fill)" }} />
      ))}
    </div>
  );
}

function Direction({ transfer }: { transfer: Transfer }) {
  const incoming = transfer.direction === "in";
  const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
  return (
    <span className="flex w-full min-w-0 max-w-full items-center gap-1 text-[13px] text-fg2">
      <Icon size={14} className="flex-none" style={{ color: incoming ? "var(--ok)" : "var(--warn)" }} aria-hidden />
      <span className="min-w-0 break-words">{incoming ? "Arrivée" : "Départ"}{transfer.club ? (incoming ? ` · en provenance de ${transfer.club}` : ` · vers ${transfer.club}`) : " · club non précisé"}</span>
    </span>
  );
}

export function TransferCard({ transfer, compact, index, latestEdition }: Props) {
  const meta = [transfer.position, transfer.age !== undefined ? `${transfer.age} ans` : null, transfer.kind ? KIND_LABEL[transfer.kind] : null].filter(Boolean).join(" · ");
  const merged = "lastSeen" in transfer ? transfer : null;
  const style = { "--i": index ?? 0, boxShadow: `inset 3px 0 0 ${STAGE_META[transfer.stage].color}, inset 0 0 0 1px var(--line)` } as React.CSSProperties;

  if (compact) {
    return (
      <article data-tone="psg" className="well flex min-w-0 gap-3 p-3" style={style} aria-label={`Mercato : ${transfer.player}`}>
        <Face transfer={transfer} size={46} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span className="title min-w-0 break-words text-[14.5px]">{transfer.player}</span>
            <StageChip stage={transfer.stage} />
          </div>
          <Direction transfer={transfer} />
          <p className="mt-1 text-[12.5px] text-fg3">{transfer.summary}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <ConfirmationBadge value={transfer.confirmation} />
            <span className="text-[12px] text-fg3" suppressHydrationWarning>Mis à jour le {formatDateTime(transfer.updatedAt)}</span>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article id={anchorId.transfer(transfer.id)} data-tone="psg" className="glass materialize flex min-w-0 scroll-mt-28 flex-col gap-3 p-4" style={style} aria-label={`Mercato : ${transfer.player}`}>
      <div className="flex items-center gap-3.5">
        <Face transfer={transfer} size={64} />
        <div className="min-w-0 flex-1">
          <h3 className="title min-w-0 break-words text-[17px]">{transfer.player}</h3>
          <Direction transfer={transfer} />
          {meta ? <p className="min-w-0 break-words text-[12.5px] text-fg3">{meta}</p> : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <ConfirmationBadge value={transfer.confirmation} />
        <StageChip stage={transfer.stage} />
        {transfer.fee ? <Chip color="var(--fg-3)" title="Montant tel que rapporté par la source">{transfer.fee}</Chip> : null}
      </div>
      <Progress stage={transfer.stage} />
      <p className="text-[14px] text-fg2">{transfer.summary}</p>
      {transfer.history.length ? (
        <details className="well group px-3 py-2">
          <summary className="pressable flex cursor-pointer list-none items-center gap-2 text-[13px] font-semibold [&::-webkit-details-marker]:hidden">
            <History size={14} className="text-fg3" aria-hidden />
            Chronologie du dossier
            <span className="num ml-auto text-fg3">{transfer.history.length}</span>
          </summary>
          <ol className="mt-3 space-y-3 border-l border-line pl-4">
            {transfer.history.map((h, i) => {
              const color = (STAGE_META as Record<string, { color: string } | undefined>)[h.stage]?.color ?? "var(--fg-3)";
              return (
                <li key={`${h.date}-${h.stage}-${i}`} className="relative">
                  <span aria-hidden className="absolute -left-[21px] top-[5px] size-[9px] rounded-full" style={{ background: color, boxShadow: "0 0 0 3px var(--fill)" }} />
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
                    <span className="num font-semibold">{/^\d{4}-\d{2}-\d{2}$/.test(h.date) ? formatDay(h.date) : h.date}</span>
                    <span style={{ color: `color-mix(in srgb, ${color} 78%, var(--fg))` }}>{stageLabel(h.stage)}</span>
                  </div>
                  <p className="mt-0.5 text-[13px] text-fg2">{h.note}</p>
                  {h.source ? <div className="mt-1"><SourceLink source={h.source} /></div> : null}
                </li>
              );
            })}
          </ol>
        </details>
      ) : null}
      <div className="mt-auto space-y-2 pt-1">
        <SourceList sources={transfer.sources} />
        <p className="text-[12px] text-fg3" suppressHydrationWarning>
          Mis à jour le {formatDateTime(transfer.updatedAt)}
          {merged && merged.editions > 1 ? ` · suivi dans ${merged.editions} éditions depuis le ${formatDay(merged.firstSeen)}` : ""}
        </p>
        {merged && latestEdition && merged.lastSeen < latestEdition ? <p className="text-[12px] text-fg3">Absent de la dernière édition : dernière mention le {formatDay(merged.lastSeen)}. Son état a pu changer depuis.</p> : null}
        {transfer.photo?.credit ? <p className="min-w-0 break-words text-[11px] text-fg3">Photo : {transfer.photo.credit}{transfer.photo.license ? ` · ${transfer.photo.license}` : ""}</p> : null}
      </div>
    </article>
  );
}
