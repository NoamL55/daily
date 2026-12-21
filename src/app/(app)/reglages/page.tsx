import type { Metadata } from "next";
import { CommuteSettingsSection } from "@/components/sections/CommuteSettings";
import { SettingsClient, type SettingsInfo } from "@/components/sections/SettingsClient";
import { PageTitle } from "@/components/ui/Card";
import { requireSession } from "@/lib/auth/guard";
import { listEditions } from "@/lib/briefings";
import { SCHEMA_VERSION } from "@/lib/schema/briefing";
import { StoreError, getStore } from "@/lib/store";
import { formatLongDate } from "@/lib/time";

export const metadata: Metadata = { title: "Réglages" };

export default async function ReglagesPage() {
  await requireSession();
  const retention = Number(process.env.DAILY_RETENTION_DAYS || 0);
  const info: SettingsInfo = {
    storeKind: getStore().kind,
    editionCount: null,
    latestEdition: null,
    storeError: null,
    retentionDays: Number.isFinite(retention) && retention >= 1 ? Math.floor(retention) : 0,
    schemaVersion: SCHEMA_VERSION,
  };
  try {
    const editions = await listEditions();
    info.editionCount = editions.length;
    info.latestEdition = editions[0] ? formatLongDate(editions[0]) : null;
  } catch (error) {
    info.storeError = error instanceof StoreError ? error.message : "Stockage des briefings indisponible";
  }

  return (
    <div>
      <PageTitle title="Réglages" subtitle="Apparence, installation, publication et session." />
      <SettingsClient info={info} />
      <CommuteSettingsSection />
    </div>
  );
}
