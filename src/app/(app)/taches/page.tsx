import Link from "next/link";
import { CalendarDays, Database, ListChecks } from "lucide-react";
import { TasksClient, type TasksView } from "@/components/sections/tasks/TasksClient";
import { Card, CardHeader, Empty, PageTitle } from "@/components/ui/Card";
import { databaseConfigured } from "@/lib/db/client";
import { listItems } from "@/lib/planner/repo";
import type { PlannerItem } from "@/lib/planner/schema";
import { todayParis } from "@/lib/time";

export const metadata = { title: "Tâches" };
export const dynamic = "force-dynamic";

const DAY = 86400_000;

async function loadTasks(): Promise<PlannerItem[]> {
  const now = Date.now();
  return (await listItems(new Date(now - 180 * DAY), new Date(now + 400 * DAY), { includeUndated: true })).filter((i) => i.kind !== "course-note");
}

export default async function TachesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const view: TasksView = params.vue === "calendrier" || params.vue === "kanban" ? params.vue : "liste";
  const ready = databaseConfigured();
  let items: PlannerItem[] = [];
  let error: string | null = null;
  if (ready) {
    try {
      items = await loadTasks();
    } catch (e) {
      error = e instanceof Error ? e.message : "Base de données indisponible";
    }
  }

  return (
    <div data-tone="planning">
      <PageTitle title="Tâches" subtitle="Devoirs, rendez-vous, tâches d'alternance, projets personnels et sessions de travail." tone="planning">
        <Link href="/agenda" className="pressable inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold"><CalendarDays size={14} aria-hidden />Agenda</Link>
      </PageTitle>
      {!ready ? (
        <Card tone="planning">
          <Empty icon={<Database size={28} />} title="Base de données à configurer">
            Les tâches sont enregistrées dans la base Neon, qui n&apos;est pas encore branchée. <Link href="/reglages" className="font-semibold underline underline-offset-2">Ouvrir les réglages</Link>
          </Empty>
        </Card>
      ) : error ? (
        <Card tone="planning">
          <Empty icon={<Database size={28} />} title="Tâches indisponibles">{error}</Empty>
        </Card>
      ) : (
        <Card tone="planning" className="pb-5">
          <CardHeader icon={<ListChecks size={17} />} title="Mes éléments" meta={<span className="num">{items.length}</span>} />
          <div className="px-4 pt-3 md:px-5">
            <TasksClient initial={items} view={view} today={todayParis()} />
          </div>
          <p className="px-5 pt-3 text-[12.5px] text-fg3">Éléments des 6 derniers mois et à venir, plus ceux sans date. Une suppression peut être annulée juste après.</p>
        </Card>
      )}
    </div>
  );
}
