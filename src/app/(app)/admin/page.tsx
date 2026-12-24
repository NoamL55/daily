import type { Metadata } from "next";
import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { AdminClient } from "@/components/sections/AdminClient";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { requireSession } from "@/lib/auth/guard";
import { listEditions } from "@/lib/briefings";
import { PublicationPanel } from "@/components/sections/PublicationPanel";
import { SyncPanel } from "@/components/sections/SyncPanel";
import { publicOrigin } from "@/lib/public-origin";
import { syncState } from "@/lib/sync-state";
import { publicationReport } from "@/lib/publication";
import { databaseConfigured } from "@/lib/db/client";
import { StoreError, getStore } from "@/lib/store";
import { todayParis } from "@/lib/time";

export const metadata: Metadata = { title: "Administration" };

export default async function AdminPage() {
  await requireSession();
  let editions: string[] = [];
  let failure: string | null = null;
  try {
    editions = await listEditions();
  } catch (error) {
    failure = error instanceof StoreError ? error.message : "Stockage des briefings indisponible";
  }
  const sync = await syncState();
  const report = failure ? null : await publicationReport().catch(() => null);
  const storeLabel = getStore().kind === "github" ? "dépôt GitHub privé" : "fichiers locaux";
  const fullLabel = databaseConfigured() ? `base de DAILY, copie dans : ${storeLabel}` : storeLabel;

  return (
    <div>
      <PageTitle title="Administration" subtitle="Import manuel, correction, actualisation partielle et restauration d'une édition.">
        <Link href="/reglages" className="pressable inline-flex h-10 items-center rounded-full bg-fill2 px-4 text-[14px] font-medium">Retour aux réglages</Link>
      </PageTitle>
      {failure ? (
        <Card className="mb-4">
          <Empty icon={<CircleAlert size={26} />} title="Le stockage des briefings ne répond pas">{failure} La liste des éditions est indisponible, mais la validation reste utilisable.</Empty>
        </Card>
      ) : null}
      {report ? <PublicationPanel report={report} /> : null}
      <SyncPanel state={sync} connectorUrl={`${publicOrigin()}/mcp`} />
      <AdminClient editions={editions.slice(0, 400)} today={todayParis()} storeLabel={fullLabel} />
    </div>
  );
}
