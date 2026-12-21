import { Suspense } from "react";
import { Shell, type ShellStatus } from "@/components/shell/Shell";
import { PwaRegister } from "@/components/shell/PwaRegister";
import { requireSession } from "@/lib/auth/guard";
import { loadEdition } from "@/lib/page";
import { formatLongDate, relativeTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireSession();
  const edition = await loadEdition(null);
  const briefing = edition.loaded?.briefing ?? null;
  const status: ShellStatus = {
    today: edition.today,
    todayLabel: formatLongDate(edition.today),
    updatedLabel: briefing ? relativeTime(briefing.updatedAt) : null,
    state: edition.storeError ? "error" : !briefing ? "empty" : edition.isToday ? "fresh" : "waiting",
    demo: briefing?.demo === true,
    editions: edition.editions.slice(0, 800),
  };
  return (
    <Suspense>
      <Shell status={status}>{children}</Shell>
      <PwaRegister />
    </Suspense>
  );
}
