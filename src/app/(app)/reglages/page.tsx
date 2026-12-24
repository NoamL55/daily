import type { Metadata } from "next";
import { SettingsClient, type SettingsInfo } from "@/components/sections/SettingsClient";
import { HardwareForm } from "@/components/sections/HardwareForm";
import { HomeLayoutEditor } from "@/components/sections/HomeLayoutEditor";
import { loadMachines } from "@/lib/hardware";
import { loadHomeLayout } from "@/lib/home-layout-store";
import { TripSettingsForm } from "@/components/sections/trips/TripSettingsForm";
import Link from "next/link";
import { UserRound } from "lucide-react";
import { Card, CardHeader, PageTitle } from "@/components/ui/Card";
import { requireSession } from "@/lib/auth/guard";
import { listEditions } from "@/lib/briefings";
import { SCHEMA_VERSION } from "@/lib/schema/briefing";
import { databaseConfigured } from "@/lib/db/client";
import { readProfile, type Profile } from "@/lib/profile";
import { loadTripSettings, primEnv } from "@/lib/trips/load";
import { StoreError, getStore } from "@/lib/store";
import { formatLongDate } from "@/lib/time";

export const metadata: Metadata = { title: "Réglages" };

const PROFILE_TEXT: Record<Profile["status"], string> = {
  absent: "Aucun profil pour l'instant. ChatGPT le rédige dans PROFIL.md, dans ton dépôt privé, à partir de tes réponses. DAILY ne le crée ni ne le modifie.",
  "a-valider": "PROFIL.md est présent, mais tu ne l'as pas encore validé. Relis-le, puis demande à ChatGPT d'ajouter la ligne « Validé le » avec la date.",
  valide: "PROFIL.md guide le ton et les priorités de ton briefing.",
  error: "Profil illisible pour le moment : le dépôt privé ne répond pas.",
};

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

  const [machines, trips, prim, home, profile] = await Promise.all([loadMachines(), loadTripSettings(), primEnv(), loadHomeLayout(), readProfile().catch(() => ({ status: "error" as const, content: null, validatedOn: undefined }))]);

  return (
    <div>
      <PageTitle title="Réglages" subtitle="Apparence, installation, publication et session." />
      <SettingsClient info={info} />
      <HomeLayoutEditor initial={home} writable={databaseConfigured()} />
      <TripSettingsForm initial={trips} writable={databaseConfigured()} primKey={Boolean(prim.DAILY_PRIM_API_KEY?.trim())} primLocked={Boolean(process.env.DAILY_PRIM_API_KEY?.trim())} />
      <HardwareForm initial={machines} />
      <Card tone="transport" className="mt-3 pb-5" label="Profil">
        <CardHeader icon={<UserRound size={17} />} title="Profil éditorial" />
        <p className="px-5 pt-2 text-[14px] text-fg2">{PROFILE_TEXT[profile.status]}{profile.status === "valide" ? ` Validé le ${profile.validatedOn}.` : ""}</p>
        <p className="px-5 pt-3"><Link href="/memoire" className="pressable inline-flex min-h-11 items-center rounded-full bg-fill2 px-4 text-[14px] font-semibold">Ouvrir Ma mémoire</Link></p>
      </Card>
    </div>
  );
}
