import type { Metadata } from "next";
import Link from "next/link";
import { Headphones } from "lucide-react";
import { VoicePlayer } from "@/components/sections/voice/VoicePlayer";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { databaseConfigured } from "@/lib/db/client";
import { pageEdition, type PageSearch } from "@/lib/page";
import { formatLongDate } from "@/lib/time";
import { loadVoiceChapters } from "@/lib/voice/load";
import { producedTracks } from "@/lib/voice/produced";
import { registerTracks } from "@/lib/voice/store";

export const metadata: Metadata = { title: "Écouter" };
export const dynamic = "force-dynamic";

export default async function ListenPage({ searchParams }: { searchParams: PageSearch }) {
  const { edition, briefing, archiveDate } = await pageEdition(searchParams);
  const ready = databaseConfigured();
  const chapters = await loadVoiceChapters({ briefing, today: edition.today, isToday: edition.isToday, archiveDate });
  const [own, recorded] = await Promise.all([registerTracks(chapters).catch(() => null), briefing && (edition.isToday || archiveDate) ? producedTracks(briefing.date, chapters) : null]);
  const useRecorded = recorded && (await searchParams).voix !== "daily";
  const tracks = useRecorded ? recorded.tracks : own;
  return (
    <div data-tone="news">
      <PageTitle title="Écouter" subtitle={`Ton briefing lu à voix haute, ${formatLongDate(archiveDate ?? edition.today)}.`} tone="news" />
      {tracks?.length ? (
        <>
          <VoicePlayer key={useRecorded ? "enregistrement" : "daily"} tracks={tracks} ready={ready || Boolean(useRecorded)} voice={useRecorded ? recorded.voice : null} />
          {recorded ? (
            <p className="mt-3 px-2 text-[14px] text-fg2">
              <Link className="font-medium underline underline-offset-4" href={`/ecouter?${new URLSearchParams({ ...(archiveDate ? { d: archiveDate } : {}), ...(useRecorded ? { voix: "daily" } : {}) })}`}>{useRecorded ? "Écouter avec la voix de DAILY" : "Écouter l'enregistrement de cette édition"}</Link>
            </p>
          ) : null}
        </>
      ) : (
        <Card tone="news"><Empty icon={<Headphones size={28} />} title="Rien à lire pour le moment">{tracks ? "Aucune donnée n'est disponible." : "La base de données ne répond pas. Réessaie dans un instant."}</Empty></Card>
      )}
    </div>
  );
}
