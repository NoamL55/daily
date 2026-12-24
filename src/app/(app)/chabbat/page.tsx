import { BookOpen, Ruler, Sparkles, TriangleAlert } from "lucide-react";
import { ShabbatCountdown, ShabbatTimes, resolveShabbat, shabbatDiscrepancies } from "@/components/sections/Shabbat";
import { Card, CardHeader, Chip, Empty, PageTitle } from "@/components/ui/Card";
import { FreshnessChip, SourceList } from "@/components/ui/Meta";
import { pageEdition, type PageSearch } from "@/lib/page";
import type { Source } from "@/lib/schema/briefing";
import { getLiveShabbat } from "@/lib/services/hebcal";
import { formatLongDate } from "@/lib/time";

export const metadata = { title: "Chabbat" };

export default async function Page({ searchParams }: { searchParams: PageSearch }) {
  const { briefing, archiveDate } = await pageEdition(searchParams);
  // Hebcal donne le chabbat à venir : il ne s'applique pas à une édition archivée.
  const live = archiveDate ? null : await getLiveShabbat();
  const shabbat = briefing?.shabbat ?? null;
  const view = resolveShabbat(shabbat, live);
  const gaps = shabbatDiscrepancies(shabbat, live);
  const fromBriefing = view?.origin === "briefing";

  const sources: Source[] = fromBriefing && shabbat ? [...shabbat.sources] : [];
  if (live && (!fromBriefing || gaps.length)) sources.push({ name: "Hebcal", url: live.sourceUrl, checkedAt: live.fetchedAt });
  const convention = fromBriefing ? shabbat?.convention : live?.convention;
  const checkedAt = fromBriefing ? briefing?.freshness.shabbat : live?.fetchedAt;

  return (
    <div data-tone="shabbat">
      <PageTitle title="Chabbat" subtitle="Paracha et horaires à Paris" tone="shabbat">
        {archiveDate ? <Chip color="var(--warn)">Édition archivée</Chip> : null}
        {view ? <FreshnessChip checkedAt={checkedAt} freshMinutes={24 * 60} staleMinutes={7 * 24 * 60} /> : null}
      </PageTitle>

      {!view ? (
        <Card tone="shabbat">
          <Empty icon={<Sparkles size={28} />} title="Horaires de Chabbat indisponibles" className="py-14">
            {archiveDate
              ? "Cette édition ne contient pas de rubrique Chabbat, et les horaires en direct ne concernent que la semaine en cours."
              : briefing
                ? "Le briefing ne contient pas de rubrique Chabbat et Hebcal ne répond pas pour le moment. Aucun horaire n'est affiché plutôt qu'une estimation."
                : "Aucun briefing publié et Hebcal ne répond pas pour le moment. Aucun horaire n'est affiché plutôt qu'une estimation."}
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-3 xl:grid-cols-12">
          <Card tone="shabbat" tinted className="overflow-hidden xl:col-span-8" index={0} label="Chabbat de la semaine">
            <div className="absolute inset-0 -z-10 rounded-[inherit] opacity-70" style={{ background: "radial-gradient(90% 70% at 100% 0%, color-mix(in srgb, var(--gold) 34%, transparent), transparent 65%), radial-gradient(70% 60% at 0% 100%, color-mix(in srgb, var(--gold) 14%, transparent), transparent 70%)" }} aria-hidden />
            <div className="p-6 md:p-8">
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-fg2">
                <span>Paracha de la semaine, diaspora</span>
                {!fromBriefing ? <Chip color="var(--gold)">Horaires en direct de Hebcal</Chip> : null}
              </div>
              <h2 className="editorial mt-2 text-[46px] text-gold md:text-[72px]">{view.parasha ?? "Non communiquée"}</h2>
              <p className="mt-2 text-[16px] first-letter:uppercase text-fg2">{view.date ? formatLongDate(view.date) : "Date inconnue"}</p>
              <div className="mt-6"><ShabbatTimes view={view} large /></div>
              <div className="mt-6 border-t border-line pt-5"><ShabbatCountdown view={view} className="text-[44px] md:text-[60px]" /></div>
            </div>
          </Card>

          <div className="grid content-start gap-3 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
            {gaps.length ? (
              <Card tone="shabbat" index={1} label="Écart entre les sources">
                <CardHeader icon={<TriangleAlert size={17} />} title="Écart entre les sources" />
                <div className="space-y-2.5 p-5 pt-3 text-[14px]">
                  <p className="text-fg2">Le briefing et Hebcal ne donnent pas le même horaire. Celui du briefing est affiché ; à vérifier.</p>
                  <ul className="space-y-1.5">
                    {gaps.map((gap) => (
                      <li key={gap.label} className="well flex items-center justify-between gap-3 px-4 py-2.5">
                        <span className="font-medium">{gap.label}</span>
                        <span className="num text-right text-[13.5px]">briefing {gap.briefing}, Hebcal {gap.hebcal}<span className="ml-2 text-warn">{gap.minutes} min d&apos;écart</span></span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Card>
            ) : null}

            <Card tone="shabbat" index={2}>
              <CardHeader icon={<Ruler size={17} />} title="Convention de calcul" />
              <div className="space-y-4 p-5 pt-3">
                <p className="text-[14px] text-fg2">{convention ?? "Convention non précisée par le briefing."}</p>
                <p className="text-[12.5px] text-fg3">Horaires pour Paris, heure locale. Les heures varient de quelques minutes selon la convention retenue par chaque communauté.</p>
                {sources.length ? <SourceList sources={sources} /> : <p className="text-[12.5px] text-fg3">Aucune source fournie par le briefing.</p>}
              </div>
            </Card>
          </div>

          <Card tone="shabbat" className="xl:col-span-12" index={3}>
            <CardHeader icon={<BookOpen size={17} />} title="Résumé de la paracha" />
            {shabbat?.summary ? (
              <div className="prose-daily px-5 pb-5 pt-3 md:px-8 md:pb-8">
                {shabbat.summary.split(/\n{2,}/).map((paragraph, i) => <p key={i}>{paragraph}</p>)}
              </div>
            ) : (
              <Empty icon={<BookOpen size={24} />} title="Pas de résumé">Le résumé de la paracha est rédigé dans le briefing. Il n&apos;est pas disponible pour cette édition.</Empty>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
