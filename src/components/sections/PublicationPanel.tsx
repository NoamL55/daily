import { CircleAlert, CircleCheck, CircleDashed, Send } from "lucide-react";
import { Card, CardHeader, Chip } from "@/components/ui/Card";
import type { PublicationReport } from "@/lib/publication";
import { formatLongDate } from "@/lib/time";

function Lines({ title, lines }: { title: string; lines: string[] }) {
  if (!lines.length) return null;
  return (
    <details className="well px-4 py-3">
      <summary className="cursor-pointer text-[14.5px] font-semibold">{title} ({lines.length})</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[13.5px] text-fg2">{lines.map((l, i) => <li key={i} className="[overflow-wrap:anywhere]">{l}</li>)}</ul>
    </details>
  );
}

/** Où en est l'édition du jour : trois étapes séparées, constatées à partir de ce que le site lit vraiment. */
export function PublicationPanel({ report }: { report: PublicationReport }) {
  const steps: Array<[string, boolean, string]> = [
    ["Enregistrée", report.recorded, report.recorded ? report.file : `${report.file} n'existe pas encore`],
    ["Contenu valide", report.valid, report.valid ? "Lisible par DAILY" : report.recorded ? "Refusé, voir les raisons" : "Pas encore vérifiable"],
    ["En ligne", report.online, report.online ? "Visible sur le site" : report.draft ? "Brouillon : passe status à published" : "Pas visible"],
  ];
  const empty = report.sections.filter((s) => !s.count).map((s) => s.label);
  return (
    <Card className="mb-4 pb-4" label="Publication du jour">
      <CardHeader icon={<Send size={17} />} title="Publication du jour" meta={formatLongDate(report.date)} />
      <ol className="grid gap-2 px-4 pt-3 sm:grid-cols-3 md:px-5">
        {steps.map(([label, done, detail]) => (
          <li key={label} className="well flex items-start gap-2.5 px-3.5 py-3">
            {done ? <CircleCheck size={19} className="mt-0.5 flex-none text-ok" aria-hidden /> : <CircleDashed size={19} className="mt-0.5 flex-none text-fg3" aria-hidden />}
            <div className="min-w-0"><p className="text-[14.5px] font-semibold">{label}<span className="sr-only"> : {done ? "oui" : "non"}</span></p><p className="text-[12.5px] text-fg3 [overflow-wrap:anywhere]">{detail}</p></div>
          </li>
        ))}
      </ol>
      <div className="space-y-2 px-4 pt-3 md:px-5">
        {report.errors.length || report.strayBranches.length ? (
          <div role="alert" className="well flex gap-2.5 px-4 py-3 text-[14px]">
            <CircleAlert size={18} className="mt-0.5 flex-none text-bad" aria-hidden />
            <ul className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
              {report.errors.slice(0, 8).map((e, i) => <li key={i}>{e}</li>)}
              {report.strayBranches.length ? <li>L&apos;édition est sur la branche {report.strayBranches.join(", ")}, que le site ne lit pas. Elle doit aller sur main.</li> : null}
            </ul>
          </div>
        ) : null}
        {report.sections.length ? (
          <div className="flex flex-wrap gap-1.5">
            {report.sections.filter((s) => s.count).map((s) => <Chip key={s.key} color="var(--ok)">{s.label} : {s.count}</Chip>)}
          </div>
        ) : null}
        {empty.length ? <p className="text-[13.5px] text-fg2">Rubriques vides : {empty.join(", ")}.</p> : null}
        <Lines title="Éléments écartés, le reste est en ligne" lines={report.removed} />
        <Lines title="Actualisations refusées" lines={report.updates.rejected.map((u) => `${u.name} : ${u.errors.slice(0, 3).join(" ; ")}`)} />
        <Lines title="Sujets masqués, déjà présentés" lines={report.repeats.map((r) => `« ${r.title} », vu le ${r.previous.date} (${r.why})`)} />
        <Lines title="À améliorer" lines={report.advice} />
      </div>
    </Card>
  );
}
