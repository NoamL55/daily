import { Suspense } from "react";
import { CircleDot, ExternalLink, FolderGit2, GitCommitHorizontal, GitPullRequest, Tag, TriangleAlert } from "lucide-react";
import { Card, CardHeader, Chip, Empty, PageTitle } from "@/components/ui/Card";
import { RepoPanel } from "@/components/sections/github/RepoPanel";
import { followedRepos } from "@/lib/github";
import { FreshnessChip } from "@/components/ui/Meta";
import { pageEdition, type PageSearch } from "@/lib/page";
import type { Briefing } from "@/lib/schema/briefing";

export const metadata = { title: "Projets GitHub" };

type Repo = NonNullable<Briefing["github"]>["repositories"][number];

const WORKFLOW: Record<NonNullable<Repo["workflow"]>, { label: string; color: string }> = {
  passing: { label: "Workflows réussis", color: "var(--ok)" },
  failing: { label: "Workflows en échec", color: "var(--bad)" },
  running: { label: "Workflows en cours", color: "var(--info)" },
  unknown: { label: "Workflows : état inconnu", color: "var(--fg-3)" },
};

/** Somme d'un compteur facultatif : null si aucun dépôt ne le renseigne (on n'affiche pas un zéro supposé). */
function total(repos: Repo[], key: "commits" | "openPullRequests" | "openIssues"): number | null {
  const values = repos.map((r) => r[key]).filter((v): v is number => typeof v === "number");
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: number | undefined }) {
  return (
    <div className="well min-w-0 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[12px] text-fg3"><span aria-hidden>{icon}</span><span className="min-w-0 break-words">{label}</span></div>
      <div className={`num mt-0.5 text-[22px] font-semibold tracking-tight ${value === undefined ? "text-fg3" : ""}`}>{value ?? "—"}</div>
    </div>
  );
}

async function LiveRepos() {
  const repos = await followedRepos();
  return repos.length ? <section className="mb-4 space-y-3" aria-label="Dépôts suivis en direct">{repos.map((r) => <RepoPanel key={r} repo={r} tone="github" />)}</section> : null;
}

export default async function Page({ searchParams }: { searchParams: PageSearch }) {
  const { briefing, archiveDate } = await pageEdition(searchParams);
  const github = briefing?.github ?? null;
  const repos = github?.repositories ?? [];
  const alerts = github?.alerts ?? [];
  const failing = repos.filter((r) => r.workflow === "failing").length;
  const known = repos.filter((r) => r.workflow && r.workflow !== "unknown").length;
  const totals = { commits: total(repos, "commits"), prs: total(repos, "openPullRequests"), issues: total(repos, "openIssues") };

  return (
    <div data-tone="github">
      <PageTitle title="Projets" subtitle="Activité de mes dépôts GitHub" tone="github">
        {archiveDate ? <Chip color="var(--warn)">Édition archivée</Chip> : null}
        {github ? <FreshnessChip checkedAt={github.checkedAt ?? briefing?.freshness.github} /> : null}
      </PageTitle>
      {archiveDate ? null : <Suspense fallback={null}><LiveRepos /></Suspense>}

      {!github || (repos.length === 0 && alerts.length === 0) ? (
        <Card tone="github">
          <Empty icon={<FolderGit2 size={30} />} title={briefing ? "Aucun suivi de projet dans ce briefing" : "Aucun briefing publié"} className="py-14">
            Cette rubrique est facultative : elle s&apos;affiche lorsque le briefing contient un relevé de mes dépôts GitHub (commits, demandes de fusion, tickets, état des workflows). Pour suivre un dépôt en direct, indique-le dans les pages DARS et Le Dernier Soleil, ou dans les réglages des notifications.
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-3 xl:grid-cols-12">
          <Card tone="github" tinted className="xl:col-span-5" index={0} label="Vue d'ensemble">
            <div className="p-5 md:p-6">
              <div className="text-[13px] text-fg2">Dépôts suivis</div>
              <div className="display num mt-1 text-[76px]">{repos.length}</div>
              <div className="mt-1 flex items-center gap-2 text-[14px]">
                {known === 0 ? (
                  <span className="text-fg3">État des workflows non communiqué</span>
                ) : (
                  <><span className="dot" style={{ color: failing ? "var(--bad)" : "var(--ok)" }} /><span className="text-fg2">{failing ? `${failing} dépôt${failing > 1 ? "s" : ""} avec des workflows en échec` : "Aucun workflow en échec parmi ceux relevés"}</span></>
                )}
              </div>
            </div>
          </Card>

          <Card tone="github" className="xl:col-span-7" index={1} label="Totaux">
            <CardHeader title="Totaux relevés" />
            <div className="grid grid-cols-3 gap-2 p-4 md:p-5">
              {([["Commits", totals.commits, <GitCommitHorizontal key="c" size={15} />], ["Demandes de fusion ouvertes", totals.prs, <GitPullRequest key="p" size={15} />], ["Tickets ouverts", totals.issues, <CircleDot key="i" size={15} />]] as const).map(([label, value, icon]) => (
                <div key={label} className="well min-w-0 px-3.5 py-3">
                  <div className="flex items-center gap-1.5 text-[12.5px] text-fg3"><span className="flex-none" aria-hidden>{icon}</span><span className="">{label}</span></div>
                  <div className={`display num mt-1 text-[34px] md:text-[42px] ${value === null ? "text-fg3" : ""}`}>{value ?? "—"}</div>
                  {value === null ? <div className="text-[12px] text-fg3">Non communiqué</div> : null}
                </div>
              ))}
            </div>
          </Card>

          {alerts.length ? (
            <Card tone="github" className="xl:col-span-12" index={2} label="Alertes">
              <CardHeader icon={<TriangleAlert size={17} />} title="Alertes" meta={<span className="num">{alerts.length}</span>} />
              <ul className="grid gap-2 p-4 md:grid-cols-2 md:p-5">
                {alerts.map((alert, i) => (
                  <li key={i} className="well flex items-start gap-2.5 px-4 py-3 text-[14px]" style={{ background: "color-mix(in srgb, var(--warn) 10%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--warn) 40%, transparent)" }}>
                    <TriangleAlert size={15} className="mt-0.5 flex-none text-warn" aria-hidden />
                    <span>{alert}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {repos.length === 0 ? (
            <Card tone="github" className="xl:col-span-12" index={3}>
              <Empty icon={<FolderGit2 size={26} />} title="Aucun dépôt listé">Le briefing ne détaille aucun dépôt pour cette édition.</Empty>
            </Card>
          ) : (
            repos.map((repo, i) => {
              const workflow = repo.workflow ? WORKFLOW[repo.workflow] : null;
              return (
                <Card key={repo.id} tone="github" as="article" className={repos.length === 1 ? "xl:col-span-12" : i === 0 && repos.length % 2 === 1 ? "xl:col-span-12" : "xl:col-span-6"} index={3 + i}>
                  <div className="flex h-full flex-col gap-3 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="title flex items-center gap-2 text-[19px]"><FolderGit2 size={18} className="flex-none text-fg3" aria-hidden /><span className="min-w-0 break-words">{repo.name}</span></h2>
                        {repo.lastActivity ? <p className="mt-1 text-[14px] text-fg2">{repo.lastActivity}</p> : <p className="mt-1 text-[13.5px] text-fg3">Dernière activité non communiquée</p>}
                      </div>
                      {repo.url ? (
                        <a href={repo.url} target="_blank" rel="noopener noreferrer" aria-label={`Ouvrir ${repo.name} sur GitHub`} className="pressable hover-fill grid size-9 flex-none place-items-center rounded-full bg-fill2"><ExternalLink size={15} aria-hidden /></a>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {workflow ? <Chip color={workflow.color}><span className={`dot !size-[6px] ${repo.workflow === "running" ? "pulse-dot" : ""}`} />{workflow.label}</Chip> : <Chip color="var(--fg-3)">Workflows non communiqués</Chip>}
                      {repo.latestRelease ? <Chip color="var(--tone)"><Tag size={11} aria-hidden />{repo.latestRelease}</Chip> : null}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <Metric icon={<GitCommitHorizontal size={13} />} label="Commits" value={repo.commits} />
                      <Metric icon={<GitPullRequest size={13} />} label="Fusions" value={repo.openPullRequests} />
                      <Metric icon={<CircleDot size={13} />} label="Tickets" value={repo.openIssues} />
                    </div>

                    {repo.progress !== undefined ? (
                      <div>
                        <div className="flex items-baseline justify-between text-[13px]"><span className="text-fg2">Avancement</span><span className="num font-semibold">{Math.round(repo.progress)} %</span></div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-fill2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(repo.progress)} aria-label={`Avancement de ${repo.name}`}>
                          <div className="h-full rounded-full" style={{ width: `${repo.progress}%`, background: "linear-gradient(90deg, var(--tone), var(--accent))" }} />
                        </div>
                      </div>
                    ) : null}

                    {repo.notes ? <p className="mt-auto border-t border-line pt-3 text-[13.5px] text-fg2">{repo.notes}</p> : null}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
