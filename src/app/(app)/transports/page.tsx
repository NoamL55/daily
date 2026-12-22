import { AlarmClock, CircleCheck, CircleHelp, ExternalLink, House, Map as MapIcon, Navigation, OctagonAlert, Route, Shuffle, TrainFront, TriangleAlert } from "lucide-react";
import { CommuteBoard } from "@/components/sections/Commute";
import { DayPlanBlock } from "@/components/sections/trips/DayPlan";
import { TripNow } from "@/components/sections/trips/TripNow";
import { Line8Map, TRANSPORT_STATUS, effectiveStatus } from "@/components/sections/Line8";
import { Card, CardHeader, Chip, Empty, PageTitle } from "@/components/ui/Card";
import { FreshnessChip, SourceList } from "@/components/ui/Meta";
import { parisMoment, tripOf } from "@/lib/commute";
import { loadCommute } from "@/lib/commute-load";
import { LINE8_COLOR } from "@/lib/line8";
import { pageEdition, type PageSearch } from "@/lib/page";
import type { Transport } from "@/lib/schema/briefing";
import { addDays, formatDateTime, formatLongDate, todayParis } from "@/lib/time";
import { loadPlan, loadTripSettings } from "@/lib/trips/load";
import { routes } from "@/lib/trips/plan";

export const metadata = { title: "Transports" };

type Disruption = Transport["disruptions"][number];

const SEVERITY: Record<Disruption["severity"], { label: string; color: string; rank: number }> = {
  blocking: { label: "Bloquante", color: "var(--bad)", rank: 3 },
  major: { label: "Majeure", color: "#ff7a3d", rank: 2 },
  minor: { label: "Mineure", color: "var(--warn)", rank: 1 },
  info: { label: "Information", color: "var(--info)", rank: 0 },
};
const KIND: Record<NonNullable<Disruption["kind"]>, string> = { incident: "Incident", works: "Travaux", strike: "Grève", other: "Autre" };
const TRIP_IMPACT: Record<Disruption["impactOnTrip"], { label: string; color: string }> = {
  blocking: { label: "Bloque mon trajet", color: "var(--bad)" },
  partial: { label: "Touche une partie de mon trajet", color: "var(--warn)" },
  none: { label: "Hors de mon trajet", color: "var(--ok)" },
};
const OFFICIAL = [
  { name: "RATP, info trafic", url: "https://www.ratp.fr/infos-trafic" },
  { name: "Île-de-France Mobilités", url: "https://www.iledefrance-mobilites.fr/" },
];

function OfficialLinks() {
  return (
    <div className="flex flex-wrap gap-2">
      {OFFICIAL.map((o) => (
        <a key={o.url} href={o.url} target="_blank" rel="noopener noreferrer" className="pressable hover-fill inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3.5 py-2 text-[13.5px] font-medium">
          {o.name}<ExternalLink size={13} aria-hidden />
        </a>
      ))}
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: PageSearch }) {
  const today = todayParis();
  const [{ briefing, archiveDate }, commute, settings, todayPlan, tomorrow] = await Promise.all([
    pageEdition(searchParams), loadCommute(), loadTripSettings(),
    loadPlan(today).catch(() => null), loadPlan(addDays(today, 1)).catch(() => null),
  ]);
  const TRIP = tripOf(commute.legs);
  const going = (parisMoment(new Date())?.minutes ?? 0) < 14 * 60;
  const suggested = todayPlan?.destination === "school" ? (going ? "domicile-ecole" : "ecole-domicile") : going ? "domicile-travail" : "travail-domicile";
  const transport = briefing?.transport ?? null;
  const statusKey = effectiveStatus(transport);
  const status = TRANSPORT_STATUS[statusKey];
  const confirmed = statusKey !== "unknown" && statusKey !== "stale";
  const disruptions = [...(transport?.disruptions ?? [])].sort((a, b) => SEVERITY[b.severity].rank - SEVERITY[a.severity].rank);
  const blocking = disruptions.filter((d) => d.impactOnTrip === "blocking");
  const partial = disruptions.filter((d) => d.impactOnTrip === "partial");

  // Impact réel sur le trajet : uniquement d'après un relevé récent, jamais supposé.
  let impact: { title: string; text: string; color: string; icon: React.ReactNode };
  if (!confirmed) {
    impact = { title: "Impact non confirmé", color: "var(--fg-3)", icon: <CircleHelp size={30} />, text: transport ? "Le dernier relevé est trop ancien pour dire si mon trajet est touché. À vérifier sur les sites officiels avant de partir." : "Aucun relevé de trafic dans ce briefing. À vérifier sur les sites officiels avant de partir." };
  } else if (blocking.length) {
    impact = { title: "Trajet bloqué", color: "var(--bad)", icon: <OctagonAlert size={30} />, text: `${blocking.length} perturbation${blocking.length > 1 ? "s" : ""} empêche${blocking.length > 1 ? "nt" : ""} de faire le trajet par la ligne 8.` };
  } else if (partial.length) {
    impact = { title: "Trajet partiellement touché", color: "var(--warn)", icon: <TriangleAlert size={30} />, text: `${partial.length} perturbation${partial.length > 1 ? "s" : ""} concerne${partial.length > 1 ? "nt" : ""} une partie du trajet. Prévoir de la marge.` };
  } else if (disruptions.length) {
    impact = { title: "Trajet épargné", color: "var(--ok)", icon: <CircleCheck size={30} />, text: "Les perturbations signalées sur la ligne ne touchent pas la portion que j'emprunte." };
  } else if (statusKey === "normal") {
    impact = { title: "Aucun impact", color: "var(--ok)", icon: <CircleCheck size={30} />, text: "Aucune perturbation signalée lors du dernier relevé." };
  } else {
    impact = { title: "Impact non précisé", color: "var(--warn)", icon: <CircleHelp size={30} />, text: "Le briefing signale un trafic perturbé sans détailler les portions touchées. À vérifier sur les sites officiels." };
  }

  return (
    <div data-tone="transport">
      <PageTitle title="Transports" subtitle={TRIP ? `Métro ligne 8, de ${TRIP?.from ?? "non configuré"} à ${TRIP?.to ?? "non configuré"}` : "Métro ligne 8"} tone="transport">
        {archiveDate ? <Chip color="var(--warn)">Édition archivée</Chip> : null}
        <FreshnessChip checkedAt={transport?.checkedAt} freshMinutes={60} staleMinutes={240} />
      </PageTitle>

      <div className="grid gap-3 xl:grid-cols-12">
        <Card tone="transport" className="xl:col-span-12" index={0} label="Mon trajet aujourd'hui">
          <CardHeader icon={<House size={17} />} title="Mon trajet aujourd'hui" meta={<span>{commute.day.label}</span>} />
          <div className="p-5 pt-3">
            {/* Le briefing ne précise pas le sens d'une perturbation : son impact vaut pour l'aller comme pour le retour. */}
            <CommuteBoard initial={commute} impacts={{ aller: { label: impact.title, color: impact.color }, retour: { label: impact.title, color: impact.color } }} />
          </div>
        </Card>
        <Card tone="transport" className="xl:col-span-7" index={0} label="Réveil et départ">
          <CardHeader icon={<AlarmClock size={17} />} title="Réveil et départ" />
          <div className="grid gap-2.5 p-5 pt-3">
            {todayPlan ? <DayPlanBlock title="Aujourd'hui" plan={todayPlan} /> : null}
            {tomorrow ? <DayPlanBlock title="Demain" plan={tomorrow} /> : null}
            {!todayPlan && !tomorrow ? <p className="text-[14px] text-fg2">Planning indisponible pour le moment.</p> : null}
          </div>
        </Card>
        <Card tone="transport" className="xl:col-span-5" index={0} label="Je pars maintenant">
          <CardHeader icon={<Navigation size={17} />} title="Je pars maintenant" />
          <div className="p-5 pt-3"><TripNow routes={routes(settings).map(({ id, label }) => ({ id, label }))} initial={suggested} /></div>
        </Card>
        <Card tone="transport" tinted className="xl:col-span-7" index={0} label="État de la ligne 8">
          <div className="p-5 md:p-6">
            <div className="flex items-center gap-3">
              <span className="num grid size-11 flex-none place-items-center rounded-full text-[21px] font-bold text-[#1b1024]" style={{ background: LINE8_COLOR }} aria-label="Ligne 8">8</span>
              <div className="min-w-0">
                <div className="text-[13px] text-fg2">État de la ligne</div>
                <div className="flex items-center gap-2"><span className={`dot ${confirmed && statusKey !== "normal" ? "pulse-dot" : ""}`} style={{ color: status.color }} /><span className="display text-[30px] md:text-[38px]">{status.label}</span></div>
              </div>
            </div>
            {confirmed && transport?.summary ? <p className="mt-3 max-w-2xl text-[15px] text-fg2">{transport.summary}</p> : null}
            {!confirmed ? (
              <div className="mt-3 space-y-3">
                <p className="max-w-2xl text-[14.5px] text-fg2">
                  {!briefing
                    ? "Aucun briefing publié : l'état du trafic n'est pas connu."
                    : !transport
                      ? "Ce briefing ne contient aucun relevé de trafic : l'état de la ligne n'est pas connu."
                      : statusKey === "stale"
                        ? `Dernier relevé le ${formatDateTime(transport.checkedAt)} : trop ancien pour être affiché comme l'état actuel.`
                        : "Aucune information récente ne confirme l'état de la ligne."}
                  {archiveDate ? ` Édition du ${formatLongDate(archiveDate)}.` : ""}
                </p>
                <OfficialLinks />
              </div>
            ) : null}
            <div className="well mt-5 px-3 pb-3 pt-5"><Line8Map transport={confirmed ? transport : null} trip={TRIP} compact /></div>
          </div>
        </Card>

        <Card tone="transport" className="xl:col-span-5" index={1} label="Impact sur mon trajet">
          <CardHeader icon={<Route size={17} />} title="Impact sur mon trajet" />
          <div className="flex flex-col gap-3 p-5 pt-3">
            <div className="flex items-center gap-3" style={{ color: impact.color }}>
              <span aria-hidden>{impact.icon}</span>
              <span className="display text-[26px] text-fg">{impact.title}</span>
            </div>
            <p className="text-[14.5px] text-fg2">{impact.text}</p>
            <dl className="well grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 px-4 py-3 text-[13.5px]">
              <dt className="text-fg3">Départ</dt><dd className="font-medium">{TRIP?.from ?? "non configuré"}</dd>
              <dt className="text-fg3">Arrivée</dt><dd className="font-medium">{TRIP?.to ?? "non configuré"}</dd>
            </dl>
          </div>
        </Card>

        <Card tone="transport" className="xl:col-span-7" index={2}>
          <CardHeader icon={<TriangleAlert size={17} />} title="Perturbations" meta={transport ? <span className="num">{disruptions.length}</span> : undefined} />
          <div className="p-4 md:p-5">
            {!transport ? (
              <Empty icon={<TrainFront size={26} />} title="Aucun relevé de trafic">Cette rubrique est alimentée par le briefing. Rien n&apos;est affiché tant qu&apos;aucun relevé n&apos;a été publié.</Empty>
            ) : disruptions.length === 0 ? (
              <Empty icon={<CircleCheck size={26} />} title="Aucune perturbation listée">{confirmed ? "Le dernier relevé ne signale aucune perturbation sur la ligne 8." : "Le dernier relevé n'en listait aucune, mais il est trop ancien pour être tenu pour actuel."}</Empty>
            ) : (
              <ul className="space-y-2.5">
                {!confirmed ? <li className="text-[13px] text-warn">Relevé ancien : ces perturbations ne sont peut-être plus d&apos;actualité.</li> : null}
                {disruptions.map((d) => {
                  const sev = SEVERITY[d.severity];
                  const trip = TRIP_IMPACT[d.impactOnTrip];
                  return (
                    <li key={d.id} className="well relative overflow-hidden px-4 py-3.5 pl-5">
                      <span className="absolute inset-y-2 left-1.5 w-[3px] rounded-full" style={{ background: sev.color }} aria-hidden />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Chip color={sev.color}>{sev.label}</Chip>
                        {d.kind ? <Chip color="var(--fg-3)">{KIND[d.kind]}</Chip> : null}
                        <Chip color={trip.color}>{trip.label}</Chip>
                      </div>
                      <h3 className="mt-2 font-semibold">{d.title}</h3>
                      {d.description ? <p className="mt-1 text-[14px] text-fg2">{d.description}</p> : null}
                      <dl className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
                        {d.from || d.to ? <div className="flex gap-1.5"><dt className="text-fg3">Portion</dt><dd className="font-medium">{d.from && d.to && d.from !== d.to ? `de ${d.from} à ${d.to}` : (d.from ?? d.to)}</dd></div> : null}
                        {d.start ? <div className="flex gap-1.5"><dt className="text-fg3">Début</dt><dd>{d.start}</dd></div> : null}
                        {d.end ? <div className="flex gap-1.5"><dt className="text-fg3">Fin prévue</dt><dd>{d.end}</dd></div> : null}
                      </dl>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        <Card tone="transport" className="xl:col-span-5" index={3}>
          <CardHeader icon={<Shuffle size={17} />} title="Alternatives" />
          <div className="space-y-4 p-5 pt-3">
            {transport?.alternatives?.length ? (
              <ol className="space-y-2">
                {transport.alternatives.map((alt, i) => (
                  <li key={i} className="well flex items-start gap-3 px-4 py-3 text-[14px]"><span className="num grid size-6 flex-none place-items-center rounded-full bg-fill2 text-[12.5px] font-semibold">{i + 1}</span><span>{alt}</span></li>
                ))}
              </ol>
            ) : (
              <p className="text-[14px] text-fg3">Aucun itinéraire de remplacement n&apos;est proposé par le briefing.</p>
            )}
            <div className="space-y-2.5 border-t border-line pt-4">
              {transport?.sources.length ? <SourceList sources={transport.sources} /> : <p className="text-[12.5px] text-fg3">Aucune source fournie par le briefing.</p>}
              {confirmed ? <><p className="text-[12.5px] text-fg3">Vérifier en direct</p><OfficialLinks /></> : null}
            </div>
          </div>
        </Card>

        <Card tone="transport" className="xl:col-span-12" index={4} label="Plan de la ligne 8">
          <CardHeader icon={<MapIcon size={17} />} title="Plan de la ligne 8" meta={<span>de Balard à Pointe du Lac</span>} />
          <div className="p-5 pt-3">
            <Line8Map transport={confirmed ? transport : null} trip={TRIP} />
            {!confirmed && disruptions.length ? <p className="mt-3 text-[12.5px] text-fg3">Les perturbations d&apos;un relevé ancien ne sont pas reportées sur le plan.</p> : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
