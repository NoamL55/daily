"use client";

import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { Card, CardHeader, Empty } from "@/components/ui/Card";
import { KIND_LABELS, type buildGradeBook, type GradeEntry, type GradeSubject } from "@/lib/grades/compute";
import { transcriptRows } from "@/lib/grades/transcript";
import { formatDateTime } from "@/lib/time";
import { avgColor, fmtAvg } from "./shared";

function Note({ e }: { e: GradeEntry }) {
  const manual = e.source === "manual";
  return (
    <span className="num font-semibold" style={{ color: avgColor((e.value / e.outOf) * 20) }} title={`${e.label} · ${KIND_LABELS[e.kind]}${manual ? " · ajoutée à la main" : ""}`}>
      {fmtAvg(e.value)}{e.outOf !== 20 ? <span className="text-[11px] font-normal text-fg3">/{e.outOf}</span> : null}{manual ? <span className="text-fg3" aria-label="note ajoutée à la main">*</span> : null}
    </span>
  );
}

/** Relevé de notes présenté comme sur MyGES : une ligne par matière, une colonne par contrôle continu, puis l'examen. */
export function GradesTable({ subjects, entries, book, fetchedAt }: { subjects: GradeSubject[]; entries: GradeEntry[]; book: ReturnType<typeof buildGradeBook>; fetchedAt: string | null }) {
  const [period, setPeriod] = useState("tout");
  const shown = subjects.filter((s) => !s.hidden);
  const present = [1, 2, 3].filter((t) => shown.some((s) => s.trimester === t));
  const groups = [
    ...present.map((t) => ({ id: `t${t}`, label: `Trimestre ${t}`, average: book.trimesters.find((x) => x.trimester === t)?.aggregate.average ?? null, list: shown.filter((s) => s.trimester === t) })),
    { id: "autre", label: "Sans trimestre", average: null as number | null, list: shown.filter((s) => s.trimester === null) },
  ].filter((g) => g.list.length && (period === "tout" || period === g.id));
  const { rows, ccColumns } = transcriptRows(groups.flatMap((g) => g.list), entries);
  const cell = "border-t border-line px-3 py-2.5 text-center";
  const manual = groups.some((g) => g.list.some((s) => entries.some((e) => e.subjectId === s.id && e.source === "manual")));

  if (!shown.length) return <Card tone="planning"><Empty icon={<ClipboardList size={28} />} title="Aucune note">Le relevé se remplit dès que MyGES publie une matière.</Empty></Card>;
  return (
    <Card tone="planning" className="overflow-hidden pb-4" index={0}>
      <CardHeader
        icon={<ClipboardList size={17} />}
        title="Relevé de notes"
        meta={
          <label className="flex items-center gap-2">
            <span className="sr-only">Période</span>
            <select value={period} onChange={(e) => setPeriod(e.target.value)} className="well px-3 py-1.5 text-[16px] font-semibold text-fg md:text-[13.5px]">
              <option value="tout">Toute l&apos;année</option>
              {present.map((t) => <option key={t} value={`t${t}`}>Trimestre {t}</option>)}
              {shown.some((s) => s.trimester === null) ? <option value="autre">Sans trimestre</option> : null}
            </select>
          </label>
        }
      />
      <div className="scroll-x mt-3" tabIndex={0} role="region" aria-label="Relevé de notes, défile horizontalement">
        <table className="w-full border-separate border-spacing-0 text-[14px]">
          <thead>
            <tr className="text-[12.5px] text-fg3">
              <th scope="col" className="grades-sticky px-4 py-2 text-left font-medium">Matière</th>
              <th scope="col" className="px-3 py-2 text-left font-medium">Intervenant</th>
              <th scope="col" className="px-3 py-2 text-center font-medium">Coef.</th>
              <th scope="col" className="px-3 py-2 text-center font-medium">ECTS</th>
              {Array.from({ length: ccColumns }, (_, i) => <th key={i} scope="col" className="px-3 py-2 text-center font-medium">CC{i + 1}</th>)}
              <th scope="col" className="px-3 py-2 text-center font-medium">Examen</th>
              <th scope="col" className="px-4 py-2 text-center font-medium">Moyenne</th>
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.id}>
              <tr>
                <th scope="colgroup" colSpan={ccColumns + 5} className="border-t border-line bg-fill px-4 py-2 text-left text-[13px] font-semibold"><span className="sticky left-4">{g.label}</span></th>
                <td className="num border-t border-line bg-fill px-4 py-2 text-center font-semibold" style={{ color: avgColor(g.average) }}>{g.average === null ? "" : fmtAvg(g.average)}</td>
              </tr>
              {g.list.map((s) => {
                const r = rows.get(s.id)!;
                const average = book.results[s.id]?.average ?? null;
                return (
                  <tr key={s.id}>
                    <th scope="row" className="grades-sticky border-t border-line px-4 py-2.5 text-left font-semibold">{s.name}</th>
                    <td className="whitespace-nowrap border-t border-line px-3 py-2.5 text-left text-fg2">{s.teacher ?? "—"}</td>
                    <td className={`${cell} num text-fg2`}>{fmtAvg(s.coef ?? s.mygesCoef)}</td>
                    <td className={`${cell} num text-fg2`}>{fmtAvg(s.ects ?? s.mygesEcts)}</td>
                    {Array.from({ length: ccColumns }, (_, i) => <td key={i} className={cell}>{r.cc[i] ? <Note e={r.cc[i]} /> : null}</td>)}
                    <td className={cell}>{r.exams.map((e, i) => <span key={e.id}>{i ? " · " : ""}<Note e={e} /></span>)}</td>
                    <td className={`${cell} num text-[15.5px] font-bold`} style={{ color: avgColor(average) }}>{fmtAvg(average)}</td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      <p className="px-5 pt-3 text-[12px] text-fg3">Source : MyGES{fetchedAt ? `, synchronisé le ${formatDateTime(fetchedAt)}` : ""}. La moyenne est calculée par DAILY avec ta pondération.{manual ? " * Note ajoutée à la main." : ""}</p>
    </Card>
  );
}
