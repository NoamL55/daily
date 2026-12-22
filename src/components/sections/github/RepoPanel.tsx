import { ExternalLink, FileText, FolderGit2, GitBranch, GitCommitHorizontal, GitPullRequest, Lock } from "lucide-react";
import { ChartEngine } from "@/components/charts/ChartEngine";
import { Card, CardHeader, Chip, Empty } from "@/components/ui/Card";
import { repoActivity, type RepoLoad } from "@/lib/github";
import type { RepoDocument } from "@/lib/github-view";
import type { Tone } from "@/lib/nav";
import type { InnovationProject } from "@/lib/schema/innovation";
import { formatDateTime, relativeTime } from "@/lib/time";
import { RepoForm } from "./RepoForm";

const REASON: Record<Extract<RepoLoad, { ok: false }>["reason"], string> = {
  acces: "GitHub refuse l'accès à ce dépôt. S'il est privé, ajoute-le au jeton de DAILY sur GitHub, en lecture seule : Settings, Developer settings, Fine-grained tokens, puis Contents, Issues et Pull requests sur « Read-only ».",
  limite: "GitHub limite le nombre de lectures. DAILY réessaiera dans quelques minutes.",
  panne: "GitHub ne répond pas pour le moment.",
};

const row = "pressable hover-fill flex min-h-10 items-start gap-2.5 rounded-lg px-2 py-2 text-[14px]";

function Documents({ documents }: { documents: RepoDocument[] }) {
  const groups = new Map<string, RepoDocument[]>();
  for (const d of documents) groups.set(d.group, [...(groups.get(d.group) ?? []), d]);
  return (
    <div className="space-y-2">
      {[...groups].map(([label, list]) => (
        <details key={label} className="well px-3 py-1">
          <summary className="flex min-h-10 cursor-pointer items-center justify-between gap-3 text-[14.5px] font-semibold">{label}<span className="num text-[12.5px] font-normal text-fg3">{list.length}</span></summary>
          <ul className="pb-1">
            {list.map((d) => <li key={d.path}><a href={d.url} target="_blank" rel="noopener noreferrer" className={row}><FileText size={15} className="mt-0.5 flex-none text-fg3" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere] first-letter:uppercase">{d.title}</span></a></li>)}
          </ul>
        </details>
      ))}
    </div>
  );
}

/** Activité réelle d'un dépôt, lue sur GitHub sans jamais y écrire. */
export async function RepoPanel({ repo, tone, project }: { repo: string | null; tone: Tone; project?: InnovationProject }) {
  if (!repo) {
    return (
      <Card tone={tone} className="p-5" label="Dépôt GitHub">
        <h2 className="title flex items-center gap-2 text-[16px]"><FolderGit2 size={17} style={{ color: "var(--tone)" }} aria-hidden />Dépôt GitHub</h2>
        <p className="mt-1.5 text-[14px] text-fg2">Indique le dépôt de ce projet pour voir ici ses commits, ses branches et ses documents. DAILY le lit sans jamais le modifier.</p>
        {project ? <div className="mt-3"><RepoForm project={project} initial={null} /></div> : null}
      </Card>
    );
  }
  const load = await repoActivity(repo);
  const name = repo.split("/")[1];
  const settings = project ? <details className="px-5 pt-3 text-[13px] text-fg3"><summary className="cursor-pointer">Changer de dépôt</summary><div className="pt-2"><RepoForm project={project} initial={repo} /></div></details> : null;
  if (!load.ok) {
    return (
      <Card tone={tone} className="pb-5" label={`Dépôt ${name}`}>
        <CardHeader icon={<FolderGit2 size={17} />} title={name} />
        <Empty icon={<Lock size={24} />} title="Dépôt non lisible" className="!py-6">{REASON[load.reason]}</Empty>
        {settings}
      </Card>
    );
  }
  const d = load.data;
  const total = d.weeks.reduce((s, w) => s + w.commits, 0);
  return (
    <Card tone={tone} className="pb-5" label={`Dépôt ${name}`}>
      <CardHeader icon={<FolderGit2 size={17} />} title={name} meta={<Chip>{d.isPrivate ? <><Lock size={11} aria-hidden />Privé</> : "Public"}</Chip>}>
        <a href={d.url} target="_blank" rel="noopener noreferrer" aria-label={`Ouvrir ${name} sur GitHub`} className="pressable grid size-9 place-items-center rounded-full bg-fill2"><ExternalLink size={15} /></a>
      </CardHeader>
      <div className="grid gap-5 px-5 pt-3 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="text-[14.5px] font-semibold">Commits par semaine</h3>
          <p className="num text-[13px] text-fg3">{d.partial ? `Au moins ${total}` : total} en 12 semaines{d.partial ? " (les plus anciens ne sont pas tous lus)" : ""}</p>
          <div className="mt-2"><ChartEngine bare height={190} chart={{ id: `activite-${name}`, type: "bar", title: "Commits par semaine", unit: "commits", xKey: "label", series: [{ key: "commits", label: "Commits", color: "var(--tone)" }], data: d.weeks, source: { name: "GitHub", url: d.url }, asOf: d.checkedAt }} /></div>
        </div>
        <div className="min-w-0">
          <h3 className="text-[14.5px] font-semibold">Derniers commits</h3>
          {d.commits.length ? (
            <ul className="-mx-2 mt-1">
              {d.commits.slice(0, 6).map((c) => <li key={c.sha}><a href={c.url} target="_blank" rel="noopener noreferrer" className={row}><GitCommitHorizontal size={15} className="mt-0.5 flex-none text-fg3" aria-hidden /><span className="min-w-0 flex-1"><span className="clamp-2">{c.message}</span><span className="block text-[12.5px] text-fg3">{relativeTime(c.at)}</span></span></a></li>)}
            </ul>
          ) : <p className="mt-2 text-[14px] text-fg3">Aucun commit en 12 semaines.</p>}
        </div>
        <div className="min-w-0">
          <h3 className="text-[14.5px] font-semibold">En cours</h3>
          {d.pulls.length || d.issues.length ? (
            <ul className="-mx-2 mt-1">
              {[...d.pulls.map((p) => ({ ...p, pull: true })), ...d.issues.map((x) => ({ ...x, pull: false }))].slice(0, 8).map((x) => <li key={x.number}><a href={x.url} target="_blank" rel="noopener noreferrer" className={row}><GitPullRequest size={15} className="mt-0.5 flex-none text-fg3" aria-hidden /><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{x.title}</span><span className="flex-none text-[12.5px] text-fg3">{x.pull ? "Fusion" : "Ticket"}</span></a></li>)}
            </ul>
          ) : <p className="mt-1 text-[14px] text-fg3">Aucune demande de fusion ni ticket ouvert.</p>}
          <details className="well mt-3 px-3 py-1">
            <summary className="flex min-h-10 cursor-pointer items-center justify-between gap-3 text-[14.5px] font-semibold"><span className="flex items-center gap-2"><GitBranch size={15} aria-hidden />Branches</span><span className="num text-[12.5px] font-normal text-fg3">{d.branches.length}{d.branches.length === 100 ? "+" : ""}</span></summary>
            <ul className="space-y-1 pb-2 text-[13.5px] text-fg2">{d.branches.map((b) => <li key={b} className="[overflow-wrap:anywhere]">{b}</li>)}</ul>
          </details>
        </div>
        <div className="min-w-0">
          <h3 className="mb-2 text-[14.5px] font-semibold">Documents</h3>
          {d.documents.length ? <Documents documents={d.documents} /> : <p className="text-[14px] text-fg3">Aucun document Markdown dans ce dépôt.</p>}
        </div>
      </div>
      <p className="px-5 pt-4 text-[12px] text-fg3">Source : GitHub, lecture seule, relevé le {formatDateTime(d.checkedAt)}</p>
      {settings}
    </Card>
  );
}
