import type { Metadata } from "next";
import { Headphones } from "lucide-react";
import { VoicePlayer } from "@/components/sections/voice/VoicePlayer";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { databaseConfigured } from "@/lib/db/client";
import { pageEdition, type PageSearch } from "@/lib/page";
import { formatLongDate } from "@/lib/time";
import { loadVoiceChapters } from "@/lib/voice/load";
import { registerTracks } from "@/lib/voice/store";

export const metadata: Metadata = { title: "Écouter" };
export const dynamic = "force-dynamic";

export default async function ListenPage({ searchParams }: { searchParams: PageSearch }) {
  const { edition, briefing, archiveDate } = await pageEdition(searchParams);
  const ready = databaseConfigured();
  const tracks = await registerTracks(await loadVoiceChapters({ briefing, today: edition.today, isToday: edition.isToday, archiveDate })).catch(() => null);
  return (
    <div data-tone="news">
      <PageTitle title="Écouter" subtitle={`Ton briefing lu à voix haute, ${formatLongDate(archiveDate ?? edition.today)}.`} tone="news" />
      {tracks?.length ? (
        <VoicePlayer tracks={tracks} ready={ready} />
      ) : (
        <Card tone="news"><Empty icon={<Headphones size={28} />} title="Rien à lire pour le moment">{tracks ? "Aucune donnée n'est disponible." : "La base de données ne répond pas. Réessaie dans un instant."}</Empty></Card>
      )}
    </div>
  );
}
