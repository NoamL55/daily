import { CalendarClock, Download, FileText, FolderKanban, UserX } from "lucide-react";
import { Card, CardHeader, Chip, Empty, Stat } from "@/components/ui/Card";
import { Countdown } from "@/components/ui/Live";
import type { MygesAbsence, MygesAnnualProject, MygesProjectStep } from "@/lib/myges/client";
import { downloadHref, formatBytes } from "@/lib/school/files";
import { formatDateTime, formatDay } from "@/lib/time";
import { SourceLine } from "./shared";

export function ProjectsView({ projects, nextSteps, now }: { projects: { data: MygesAnnualProject[]; fetchedAt: string } | null; nextSteps: { data: MygesProjectStep[]; fetchedAt: string } | null; now: number }) {
  const upcoming = (nextSteps?.data ?? []).filter((s) => Date.parse(s.dueAt) >= now).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  return (
    <div className="grid gap-3 xl:grid-cols-12">
      <Card tone="planning" tinted className="pb-4 xl:col-span-4" index={0}>
        <CardHeader icon={<CalendarClock size={17} />} title="Prochaines étapes" meta={upcoming.length ? <span className="num">{upcoming.length}</span> : null} />
        {upcoming.length ? (
          <ul className="space-y-1.5 px-4 pt-3">
            {upcoming.map((s, i) => (
              <li key={`${s.title}-${i}`} className="well px-3.5 py-2.5">
                <div className="font-semibold">{s.title}</div>
                <div className="text-[12.5px] text-fg2">{s.course ? `${s.course} · ` : ""}{formatDateTime(s.dueAt)}</div>
                <Countdown to={s.dueAt} compact className="text-[12.5px] text-fg3" />
                {s.description ? <p className="clamp-3 mt-1 whitespace-pre-line text-[12.5px] text-fg3">{s.description}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={<CalendarClock size={24} />} title="Aucune étape à venir" className="!py-6">MyGES n&apos;annonce aucune échéance de projet.</Empty>
        )}
        <SourceLine source="MyGES (prochaines étapes)" at={nextSteps?.fetchedAt} />
      </Card>

      <div className="space-y-3 xl:col-span-8">
        {projects?.data.length ? (
          projects.data.map((p, i) => (
            <Card key={p.id} tone="planning" className="pb-4" index={i + 1}>
              <CardHeader icon={<FolderKanban size={17} />} title={p.name} meta={p.group ? <Chip>{p.group}</Chip> : null} />
              {p.course ? <p className="px-5 text-[12.5px] text-fg2">{p.course}</p> : null}
              {p.steps.length ? (
                <ol className="space-y-1.5 px-4 pt-3">
                  {p.steps.map((s, j) => {
                    const past = s.dueAt ? Date.parse(s.dueAt) < now : false;
                    return (
                      <li key={s.id ?? j} className="well flex items-start justify-between gap-3 px-3.5 py-2.5">
                        <span className="min-w-0">
                          <span className="block font-semibold">{s.title}{s.type ? <span className="font-normal text-fg3"> · {s.type}</span> : null}</span>
                          {s.description ? <span className="clamp-3 block whitespace-pre-line text-[12.5px] text-fg3">{s.description}</span> : null}
                        </span>
                        <span className={`flex-none text-right text-[12.5px] ${past ? "text-fg3" : ""}`}>
                          {s.dueAt ? <><span className="block">{formatDateTime(s.dueAt)}</span>{past ? <span className="block">passée</span> : <Countdown to={s.dueAt} compact className="text-fg3" />}</> : "sans date"}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="px-5 pt-2 text-[12.5px] text-fg3">Aucune étape transmise par MyGES.</p>
              )}
              {p.files.length ? (
                <ul className="mt-2 divide-y divide-line px-4">
                  {p.files.map((f) => (
                    <li key={f.id}>
                      <a href={downloadHref("projet", [f.id])} download={f.name} className="pressable flex items-center gap-2.5 rounded-lg py-2 text-[13.5px]">
                        <FileText size={16} className="flex-none" style={{ color: "var(--tone)" }} aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{f.name}</span>
                        <span className="flex-none text-[12px] text-fg3">{[f.date ? formatDay(f.date) : "", formatBytes(f.size)].filter(Boolean).join(" · ")}</span>
                        <Download size={14} className="flex-none text-fg3" aria-hidden />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>
          ))
        ) : (
          <Card tone="planning">
            <Empty icon={<FolderKanban size={28} />} title="Aucun projet synchronisé">Les projets annuels et de groupe apparaîtront après une synchronisation MyGES réussie.</Empty>
          </Card>
        )}
        <p className="px-1 text-[12px] text-fg3">Source : MyGES{projects ? `, synchronisé le ${formatDateTime(projects.fetchedAt)}` : ""}. Les fichiers sont relayés à la demande, sans copie.</p>
      </div>
    </div>
  );
}

export function AbsencesView({ absences }: { absences: { data: MygesAbsence[]; fetchedAt: string } | null }) {
  const list = [...(absences?.data ?? [])].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const justified = list.filter((a) => a.justified).length;
  const byCourse = new Map<string, { total: number; unjustified: number }>();
  for (const a of list) {
    const c = byCourse.get(a.course) ?? { total: 0, unjustified: 0 };
    c.total++;
    if (!a.justified) c.unjustified++;
    byCourse.set(a.course, c);
  }
  return (
    <Card tone="planning" className="pb-4">
      <CardHeader icon={<UserX size={17} />} title="Absences" />
      {!absences ? (
        <Empty icon={<UserX size={24} />} title="Absences non synchronisées">Elles apparaîtront après une synchronisation MyGES réussie.</Empty>
      ) : !list.length ? (
        <Empty icon={<UserX size={24} />} title="Aucune absence">MyGES ne signale aucune absence.</Empty>
      ) : (
        <div className="px-4 pt-3">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Total" value={list.length} />
            <Stat label="Justifiées" value={justified} />
            <Stat label="Non justifiées" value={list.length - justified} />
          </div>
          <h3 className="title mt-4 text-[14px]">Par matière</h3>
          <ul className="mt-1 divide-y divide-line text-[13.5px]">
            {[...byCourse].sort((a, b) => b[1].total - a[1].total).map(([course, c]) => (
              <li key={course} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate">{course}</span>
                <span className="num flex-none text-fg2">{c.total}{c.unjustified ? <span className="text-warn"> · {c.unjustified} non justifiée{c.unjustified > 1 ? "s" : ""}</span> : null}</span>
              </li>
            ))}
          </ul>
          <h3 className="title mt-4 text-[14px]">Détail</h3>
          <ul className="mt-1 space-y-1 text-[13px]">
            {list.map((a, i) => (
              <li key={i} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate">{a.course}</span>
                <span className="flex-none text-fg2">{formatDay(a.date)} · <span className={a.justified ? "text-ok" : "text-warn"}>{a.justified ? "justifiée" : "non justifiée"}</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <SourceLine source="MyGES" at={absences?.fetchedAt} />
    </Card>
  );
}
