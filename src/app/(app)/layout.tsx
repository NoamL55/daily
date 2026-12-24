import { after } from "next/server";
import { Suspense } from "react";
import { Shell, type LiveStatus } from "@/components/shell/Shell";
import { PwaRegister } from "@/components/shell/PwaRegister";
import { EditionWatcher } from "@/components/shell/EditionWatcher";
import { RecordsSync } from "@/components/shell/RecordsSync";
import { requireSession } from "@/lib/auth/guard";
import { databaseConfigured } from "@/lib/db/client";
import { ensureLoop } from "@/lib/notifications/loop";
import { loadEdition } from "@/lib/page";
import { formatLongDate, relativeTime, todayParis } from "@/lib/time";

export const dynamic = "force-dynamic";

async function liveStatus(): Promise<LiveStatus> {
  const edition = await loadEdition(null);
  const briefing = edition.loaded?.briefing ?? null;
  return {
    updatedLabel: briefing ? relativeTime(briefing.updatedAt) : null,
    state: edition.storeError ? "error" : !briefing ? "empty" : edition.isToday ? "fresh" : "waiting",
    demo: briefing?.demo === true,
    editions: edition.editions.slice(0, 800),
  };
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireSession();
  // Chaque visite vérifie que le planificateur vit (nouvelle version, réveil manqué).
  after(() => ensureLoop());
  const today = todayParis();
  return (
    <Suspense>
      {/* La coque part tout de suite ; l'état du briefing la complète dès que le stockage répond. */}
      <Shell status={{ today, todayLabel: formatLongDate(today), live: liveStatus() }} notifications={databaseConfigured()}>{children}</Shell>
      <PwaRegister />
      <RecordsSync />
      <EditionWatcher />
    </Suspense>
  );
}
