import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Database } from "lucide-react";
import { MygesConnect } from "@/components/sections/MygesConnect";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { requireSession } from "@/lib/auth/guard";
import { encryptionConfigured } from "@/lib/crypto";
import { databaseConfigured } from "@/lib/db/client";
import { accountStatus, type AccountStatus } from "@/lib/myges/sync";

export const metadata: Metadata = { title: "MyGES" };
export const dynamic = "force-dynamic";

export default async function MygesSettingsPage() {
  await requireSession();
  const ready = databaseConfigured();
  let status: AccountStatus | null = null;
  let error: string | null = null;
  if (ready) {
    try {
      status = await accountStatus();
    } catch (e) {
      error = e instanceof Error ? e.message : "Base de données indisponible";
    }
  }

  return (
    <div>
      <PageTitle title="MyGES" subtitle="Cours, notes, absences, projets et actualités de l'école, synchronisés en lecture seule.">
        <Link href="/reglages" className="pressable inline-flex items-center gap-1 rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold"><ChevronLeft size={14} aria-hidden />Réglages</Link>
      </PageTitle>
      {!ready ? (
        <Card>
          <Empty icon={<Database size={28} />} title="Base de données à configurer">Le jeton MyGES et les données synchronisées sont conservés dans la base Neon, qui n&apos;est pas encore branchée au projet.</Empty>
        </Card>
      ) : error || !status ? (
        <Card>
          <Empty icon={<Database size={28} />} title="Statut MyGES indisponible">{error ?? "Lecture impossible."}</Empty>
        </Card>
      ) : (
        <MygesConnect initial={status} encryptionReady={encryptionConfigured()} />
      )}
      <p className="mt-3 px-1 text-[12.5px] text-fg3">La synchronisation se fait à l&apos;ouverture de l&apos;agenda quand la précédente date de plus de 2 heures, ou à la demande avec « Actualiser ».</p>
    </div>
  );
}
