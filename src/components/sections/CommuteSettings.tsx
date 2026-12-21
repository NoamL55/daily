import "server-only";
import { TrainFront } from "lucide-react";
import { Card, CardHeader, Chip } from "@/components/ui/Card";
import { commuteSettings } from "@/lib/commute";
import { defaultDaySchedule } from "@/lib/habitual";
import { todayParis } from "@/lib/time";

const VARIABLES: Array<[string, string]> = [
  ["DAILY_TRIP_FROM", "station de départ du matin (nom d'une station de la ligne 8)"],
  ["DAILY_TRIP_TO", "station d'arrivée du matin ; le retour du soir est le sens inverse"],
  ["DAILY_WORK_START", "heure d'arrivée visée au travail, HH:MM (sinon : début du créneau « travail » de DAILY_HABITUAL_SCHEDULE)"],
  ["DAILY_HOME_WALK_MINUTES", "minutes de marche du domicile à la station de départ"],
  ["DAILY_WORK_WALK_MINUTES", "minutes de marche de la station d'arrivée au travail"],
  ["DAILY_COMMUTE_MARGIN_MINUTES", "marge de sécurité (défaut 5)"],
  ["DAILY_METRO_MINUTES_PER_STOP", "durée moyenne d'une inter-station (défaut 1,6 min)"],
  ["DAILY_PRIM_API_KEY", "clé gratuite de prim.iledefrance-mobilites.fr (prochains passages)"],
  ["DAILY_TRIP_FROM_REF", "identifiant d'arrêt PRIM de la station de départ, ex. STIF:StopArea:SP:12345:"],
  ["DAILY_TRIP_TO_REF", "identifiant d'arrêt PRIM de la station d'arrivée"],
];

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="flex-none text-[14px] text-fg2">{label}</dt>
      <dd className="num min-w-0 text-right text-[14px] font-medium">{children}</dd>
    </div>
  );
}

const unset = <span className="text-fg3">non défini</span>;

/** Section « Trajet » des réglages : configuration active en lecture seule. La clé PRIM n'est jamais affichée. */
export function CommuteSettingsSection() {
  const work = defaultDaySchedule({ date: todayParis(), kind: "work", label: "Travail", reasons: [] }).find((e) => e.category === "work");
  const s = commuteSettings(process.env, work?.start ?? null);
  const aller = s.legs?.[0];
  return (
    <Card tone="transport" className="mt-3" label="Trajet">
      <CardHeader icon={<TrainFront size={17} />} title="Trajet" meta={<span>lecture seule</span>} />
      <div className="space-y-4 p-5 pt-2">
        <dl className="divide-y divide-line">
          <Row label="Aller (matin)">{aller ? `${aller.from} → ${aller.to}, direction ${aller.terminus}` : unset}</Row>
          <Row label="Retour (soir)">{s.legs ? `${s.legs[1].from} → ${s.legs[1].to}, direction ${s.legs[1].terminus}` : unset}</Row>
          <Row label="Arrivée visée">{s.workStart ? `${s.workStart}${s.workStartSource === "habitual" ? " (planning habituel)" : ""}` : unset}</Row>
          <Row label="Marche domicile → station">{s.homeWalk !== null ? `${s.homeWalk} min` : unset}</Row>
          <Row label="Marche station → travail">{s.workWalk !== null ? `${s.workWalk} min` : unset}</Row>
          <Row label="Marge">{s.margin} min</Row>
          <Row label="Durée par inter-station">{String(s.minutesPerStop).replace(".", ",")} min (estimation)</Row>
          <Row label="Clé PRIM">{s.primKey ? <Chip color="var(--ok)">configurée</Chip> : <Chip color="var(--fg-3)">absente</Chip>}</Row>
          <Row label="Arrêts PRIM">{s.refs.from && s.refs.to ? <Chip color="var(--ok)">configurés</Chip> : <Chip color="var(--fg-3)">{s.refs.from || s.refs.to ? "incomplets" : "absents"}</Chip>}</Row>
        </dl>
        <div>
          <p className="text-[13.5px] text-fg2">Ces valeurs se règlent dans les variables d&apos;environnement Vercel (Settings → Environment Variables), puis un redéploiement :</p>
          <ul className="mt-2 space-y-1.5 text-[13px]">
            {VARIABLES.map(([name, help]) => (
              <li key={name} className="flex flex-wrap gap-x-2">
                <code className="font-mono text-[12.5px] font-semibold">{name}</code>
                <span className="text-fg3">{help}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12.5px] text-fg3">Détails et recherche des identifiants d&apos;arrêt : docs/DAILY-INTEGRATIONS.md.</p>
        </div>
      </div>
    </Card>
  );
}
