import { CalendarRange, ChartSpline, Clock, CloudOff, Droplets, Info, Shirt, Sun, Sunrise, Sunset, TriangleAlert, Umbrella, Wind } from "lucide-react";
import { DaylightArc, HourlyStrip, WeatherCharts, WeatherIcon, WeekForecast, weatherBackdrop } from "@/components/sections/Weather";
import { Card, CardHeader, Empty, PageTitle } from "@/components/ui/Card";
import { SourceList } from "@/components/ui/Meta";
import { DataStateBadge } from "@/components/ui/DataStateBadge";
import { briefingSectionState, serviceState } from "@/lib/data-state";
import { pageEdition, type PageSearch } from "@/lib/page";
import { getWeather } from "@/lib/services/weather";
import { formatLongDate, formatTime } from "@/lib/time";

export const metadata = { title: "Météo" };

/** Échelle officielle de l'indice UV (OMS). */
function uvLevel(uv: number): { label: string; color: string } {
  if (uv < 3) return { label: "Faible", color: "var(--ok)" };
  if (uv < 6) return { label: "Modéré", color: "var(--warn)" };
  if (uv < 8) return { label: "Élevé", color: "#ff8a3d" };
  if (uv < 11) return { label: "Très élevé", color: "var(--bad)" };
  return { label: "Extrême", color: "#b06bff" };
}

function Tile({ icon, label, value, unit, hint, hintColor, className = "", index }: { icon: React.ReactNode; label: string; value: React.ReactNode; unit?: string; hint?: string; hintColor?: string; className?: string; index: number }) {
  return (
    <Card tone="weather" className={className} index={index}>
      <div className="flex h-full flex-col p-4">
        <div className="flex items-center gap-1.5 text-[13px] text-fg2"><span style={{ color: "var(--tone)" }} aria-hidden>{icon}</span>{label}</div>
        <div className="num mt-2 text-[34px] font-semibold leading-none tracking-tight">{value}{unit ? <span className="ml-1 text-[15px] font-medium text-fg3">{unit}</span> : null}</div>
        {hint ? <div className="mt-auto pt-2 text-[13px]" style={{ color: hintColor ?? "var(--fg-2)" }}>{hint}</div> : null}
      </div>
    </Card>
  );
}

export default async function Page({ searchParams }: { searchParams: PageSearch }) {
  const [{ briefing, archiveDate }, weather] = await Promise.all([pageEdition(searchParams), getWeather()]);
  const note = briefing?.weather;
  const hasNote = Boolean(note && (note.summary || note.advice || note.alert));
  const hhmm = (iso: string) => iso.slice(11, 16);

  const archiveBanner = archiveDate ? (
    <div className="well mb-3 flex items-start gap-2.5 px-4 py-3 text-[13.5px]" role="note">
      <Info size={16} className="mt-0.5 flex-none text-info" aria-hidden />
      <span>Vous consultez l&apos;édition du {formatLongDate(archiveDate)}. Les prévisions affichées sont celles d&apos;aujourd&apos;hui : la météo passée n&apos;est pas archivée.</span>
    </div>
  ) : null;

  const noteCard = hasNote && note ? (
    <Card tone="weather" index={7}>
      <CardHeader icon={<Shirt size={17} />} title="Conseil du briefing" meta={<DataStateBadge {...briefingSectionState(briefing, "weather", { present: true, checkedAt: note.checkedAt })} sources={note.sources} />} />
      <div className="space-y-3 p-5 pt-3">
        {archiveDate ? <p className="text-[12.5px] text-warn">Rédigé pour le {formatLongDate(archiveDate)}, pas pour aujourd&apos;hui.</p> : null}
        {note.alert ? (
          <div className="well flex items-start gap-2.5 px-4 py-3 text-[14px]" role="alert" style={{ boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--warn) 50%, transparent)", background: "color-mix(in srgb, var(--warn) 12%, transparent)" }}>
            <TriangleAlert size={16} className="mt-0.5 flex-none text-warn" aria-hidden />
            <span>{note.alert}</span>
          </div>
        ) : null}
        {note.advice ? <p className="text-[16px] font-medium leading-snug">{note.advice}</p> : null}
        {note.summary ? <p className="text-[14px] text-fg2">{note.summary}</p> : null}
        {note.sources?.length ? <SourceList sources={note.sources} /> : null}
      </div>
    </Card>
  ) : null;

  if (!weather) {
    return (
      <div data-tone="weather">
        <PageTitle title="Météo" subtitle="Prévisions en direct" tone="weather" />
        {archiveBanner}
        <div className="grid gap-3 xl:grid-cols-2">
          <Card tone="weather">
            <Empty icon={<CloudOff size={28} />} title="Données météo indisponibles">
              Le service Open-Meteo ne répond pas pour le moment. Aucune valeur n&apos;est affichée plutôt qu&apos;une estimation. Réessayez dans quelques minutes.
            </Empty>
          </Card>
          {noteCard}
        </div>
      </div>
    );
  }

  const c = weather.current;
  const uv = c.uv !== null && !Number.isNaN(c.uv) ? uvLevel(c.uv) : null;

  return (
    <div data-tone="weather">
      <PageTitle title="Météo" subtitle={`${weather.location}, prévisions en direct`} tone="weather">
        <DataStateBadge state={serviceState({ lastSuccessAt: weather.fetchedAt, maxAgeMinutes: 120 })} checkedAt={weather.fetchedAt} source="Open-Meteo" />
      </PageTitle>
      {archiveBanner}

      <div className="grid gap-3 xl:grid-cols-12">
        <Card tone="weather" className="overflow-hidden xl:col-span-7" index={0} label="Conditions actuelles">
          <div className="absolute inset-0 -z-10 rounded-[inherit] opacity-80" style={{ background: weatherBackdrop(c.condition, c.isDay) }} aria-hidden />
          <div className="absolute inset-0 -z-10 rounded-[inherit]" style={{ background: "linear-gradient(180deg, rgb(3 5 12 / 0.08), rgb(3 5 12 / 0.42))" }} aria-hidden />
          <div className="on-photo flex min-h-[300px] flex-col justify-between p-6 md:min-h-[340px] md:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-[20px] font-semibold tracking-tight">{weather.location}</div>
                <div className="muted text-[15px]">{c.label}</div>
              </div>
              <WeatherIcon condition={c.condition} isDay={c.isDay} size={64} className="flex-none drop-shadow-lg" />
            </div>
            <div>
              <div className="display num text-[112px] leading-[0.9] md:text-[148px]" aria-label={`${c.temperature} degrés`}>{c.temperature}°</div>
              <div className="muted mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px]">
                <span>Ressenti <strong className="num font-semibold text-white">{c.feelsLike}°</strong></span>
                <span>Min. <strong className="num font-semibold text-white">{weather.today.min}°</strong></span>
                <span>Max. <strong className="num font-semibold text-white">{weather.today.max}°</strong></span>
              </div>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3 xl:col-span-5">
          <Tile index={1} icon={<Umbrella size={15} />} label="Pluie" value={c.rainChance ?? "—"} unit={c.rainChance !== null ? "%" : undefined} hint={c.rainChance !== null ? "Probabilité sur l'heure en cours" : "Donnée non disponible"} />
          <Tile index={2} icon={<Wind size={15} />} label="Vent" value={c.wind} unit="km/h" hint={`Rafales à ${c.gusts} km/h`} />
          <Tile index={3} icon={<Droplets size={15} />} label="Humidité" value={c.humidity} unit="%" />
          <Tile index={4} icon={<Sun size={15} />} label="Indice UV" value={uv && c.uv !== null ? Math.round(c.uv * 10) / 10 : "—"} hint={uv ? uv.label : "Donnée non disponible"} hintColor={uv?.color} />
          <Card tone="weather" className="col-span-2" index={5}>
            <div className="flex items-center justify-around gap-4 p-4">
              <div className="flex items-center gap-3"><Sunrise size={26} className="text-gold" aria-hidden /><div><div className="text-[12.5px] text-fg2">Lever</div><div className="num text-[26px] font-semibold leading-tight tracking-tight">{hhmm(weather.today.sunrise)}</div></div></div>
              <div className="h-9 w-px bg-line" aria-hidden />
              <div className="flex items-center gap-3"><Sunset size={26} className="text-gold" aria-hidden /><div><div className="text-[12.5px] text-fg2">Coucher</div><div className="num text-[26px] font-semibold leading-tight tracking-tight">{hhmm(weather.today.sunset)}</div></div></div>
            </div>
          </Card>
        </div>

        <Card tone="weather" className="xl:col-span-12" index={6}>
          <CardHeader icon={<Clock size={17} />} title="Heure par heure" meta="24 prochaines heures" />
          <div className="p-3 md:p-4"><HourlyStrip weather={weather} /></div>
        </Card>

        <Card tone="weather" className="xl:col-span-7" index={7}>
          <CardHeader icon={<CalendarRange size={17} />} title="Sept jours" />
          <div className="px-5 pb-3 pt-2"><WeekForecast weather={weather} /></div>
        </Card>

        <div className="grid content-start gap-3 md:grid-cols-2 xl:col-span-5 xl:grid-cols-1">
          <Card tone="weather" index={8}>
            <CardHeader icon={<Sunrise size={17} />} title="Course du soleil" />
            <div className="px-5 pb-5 pt-2"><DaylightArc weather={weather} /></div>
          </Card>
          {noteCard}
        </div>

        <Card tone="weather" className="xl:col-span-12" index={9}>
          <CardHeader icon={<ChartSpline size={17} />} title="Tendances" />
          <div className="p-4 md:p-5"><WeatherCharts weather={weather} /></div>
        </Card>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 px-1">
        <SourceList sources={[{ name: "Open-Meteo", url: "https://open-meteo.com/" }]} label="Source" />
        <span className="text-[12.5px] text-fg3">Données récupérées à {formatTime(weather.fetchedAt)}</span>
      </div>
    </div>
  );
}
