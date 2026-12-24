"use client";

import { useMemo, useRef, useState } from "react";
import { BookOpen, ChevronDown, Download, FileText, Search } from "lucide-react";
import { Card, CardHeader, Chip, Empty } from "@/components/ui/Card";
import type { MygesFile, MygesYearCourse } from "@/lib/myges/client";
import type { CourseFilesEntry } from "@/lib/myges/sync";
import { downloadHref, formatBytes } from "@/lib/school/files";
import { formatDateTime, formatDay } from "@/lib/time";

type Item = { course: MygesYearCourse; file: MygesFile };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Déclenche les téléchargements un par un (un lien caché par fichier, avec une pause entre deux). */
function useSequentialDownload() {
  const [state, setState] = useState<{ done: number; total: number; label: string } | null>(null);
  const cancelled = useRef(false);
  async function run(items: Item[], label: string) {
    cancelled.current = false;
    setState({ done: 0, total: items.length, label });
    for (let i = 0; i < items.length; i++) {
      if (cancelled.current) break;
      const a = document.createElement("a");
      a.href = downloadHref("cours", [items[i].course.rcId, items[i].file.id]);
      a.download = items[i].file.name;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setState({ done: i + 1, total: items.length, label });
      await wait(1500);
    }
    setState(null);
  }
  return { state, run, cancel: () => (cancelled.current = true) };
}

export function CoursesView({ courses, files, fetchedAt }: { courses: MygesYearCourse[]; files: Record<string, CourseFilesEntry>; fetchedAt: string | null }) {
  const [query, setQuery] = useState("");
  // Tous les cours sont repliés à l'arrivée : la page reste une liste courte.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const dl = useSequentialDownload();
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? courses.filter((c) => `${c.name} ${c.teacher ?? ""}`.toLowerCase().includes(q)) : courses;
  }, [courses, query]);
  const allOpen = visible.length > 0 && visible.every((c) => opened.has(c.rcId));
  const toggle = (id: string) => setOpened((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const all: Item[] = visible.flatMap((course) => (files[course.rcId]?.files ?? []).map((file) => ({ course, file })));

  if (!courses.length) {
    return (
      <Card tone="planning">
        <Empty icon={<BookOpen size={28} />} title="Aucun cours synchronisé">La liste des cours de l&apos;année et leurs supports apparaîtront après une synchronisation MyGES réussie.</Empty>
      </Card>
    );
  }

  return (
    <Card tone="planning" className="pb-5">
      <CardHeader icon={<BookOpen size={17} />} title="Cours de l'année" meta={<span className="num">{courses.length} cours · {Object.values(files).reduce((s, f) => s + f.files.length, 0)} supports</span>} />
      <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
        <label className="well flex min-w-0 flex-1 items-center gap-2 px-3 py-2">
          <Search size={15} className="flex-none text-fg3" aria-hidden />
          <span className="sr-only">Filtrer les cours</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filtrer par cours ou intervenant" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
        </label>
        {dl.state ? (
          <button type="button" onClick={dl.cancel} className="pressable inline-flex h-10 items-center gap-1.5 rounded-full bg-fill2 px-4 text-[13.5px] font-semibold">
            Arrêter ({dl.state.done}/{dl.state.total})
          </button>
        ) : (
          <button type="button" disabled={!all.length} onClick={() => dl.run(all, "tous")} className="pressable inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-semibold text-white disabled:opacity-50" style={{ background: "var(--tone)" }}>
            <Download size={15} aria-hidden />Tout télécharger ({all.length})
          </button>
        )}
      </div>
      <p role="status" aria-live="polite" className="px-5 pt-2 text-[12.5px] text-fg3">
        {dl.state ? `Téléchargement ${dl.state.done} sur ${dl.state.total}… Autorise les téléchargements multiples si le navigateur le demande.` : "Les fichiers sont relayés depuis MyGES au moment du clic : DAILY n'en garde aucune copie."}
      </p>
      <div className="flex justify-end px-4 pt-1">
        <button type="button" disabled={!visible.length} onClick={() => setOpened(allOpen ? new Set() : new Set(visible.map((c) => c.rcId)))} className="pressable rounded-full px-3 py-1.5 text-[13px] font-semibold text-fg2">{allOpen ? "Tout replier" : "Tout déplier"}</button>
      </div>
      <ul className="mt-1 space-y-2 px-4">
        {visible.map((c) => {
          const entry = files[c.rcId];
          const list = entry?.files ?? [];
          const open = opened.has(c.rcId);
          return (
            <li key={c.rcId} className="well overflow-hidden">
              <button type="button" aria-expanded={open} aria-controls={`cours-${c.rcId}`} onClick={() => toggle(c.rcId)} className="pressable flex w-full items-center gap-3 px-3.5 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{c.name}</span>
                  <span className="block text-[12.5px] text-fg2">{c.teacher ?? "Intervenant non communiqué"}</span>
                </span>
                {entry?.error ? <span className="dot flex-none" style={{ color: "var(--warn)" }} title="Dernière lecture en échec" /> : null}
                <span className="num flex-none text-[12.5px] text-fg3">{list.length ? `${list.length} support${list.length > 1 ? "s" : ""}` : "aucun support"}</span>
                <ChevronDown size={16} className={`flex-none text-fg3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
              </button>
              {open ? (
              <div id={`cours-${c.rcId}`} className="border-t border-line px-3.5 pb-3 pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12.5px] text-fg2">Coefficient {c.coef ?? "non communiqué"}{c.ects !== null ? ` · ${c.ects} ECTS` : ""}{c.trimester ? ` · ${c.trimester}` : ""}</p>
                {list.length > 1 && !dl.state ? (
                  <button type="button" onClick={() => dl.run(list.map((file) => ({ course: c, file })), c.name)} className="pressable inline-flex flex-none items-center gap-1.5 rounded-full bg-fill2 px-3 py-1.5 text-[12.5px] font-semibold">
                    <Download size={13} aria-hidden />Tout ({list.length})
                  </button>
                ) : null}
              </div>
              {list.length ? (
                <ul className="mt-2 divide-y divide-line">
                  {list.map((f) => (
                    <li key={f.id}>
                      <a href={downloadHref("cours", [c.rcId, f.id])} download={f.name} className="pressable flex items-center gap-2.5 rounded-lg py-2 text-[13.5px]">
                        <FileText size={16} className="flex-none" style={{ color: "var(--tone)" }} aria-hidden />
                        <span className="min-w-0 flex-1 break-words">{f.name}</span>
                        <span className="flex-none text-[12px] text-fg3">{[f.date ? formatDay(f.date) : "", formatBytes(f.size)].filter(Boolean).join(" · ")}</span>
                        <Download size={14} className="flex-none text-fg3" aria-hidden />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-[12.5px] text-fg3">
                  {!c.hasDocuments ? "Aucun support publié sur MyGES." : entry ? "Aucun support dans la dernière liste reçue." : "Supports pas encore synchronisés (au plus 40 cours par synchro)."}
                </p>
              )}
              {entry?.error ? <div className="mt-1"><Chip color="var(--warn)">Dernière lecture en échec : {entry.error}</Chip></div> : null}
              </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="px-5 pt-3 text-[12px] text-fg3">Source : MyGES{fetchedAt ? `, liste des cours synchronisée le ${formatDateTime(fetchedAt)}` : ""}. Supports relus au plus une fois par 24 h.</p>
    </Card>
  );
}
