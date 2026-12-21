import type { Transport } from "@/lib/schema/briefing";
import { LINE8, LINE8_COLOR, segmentRange, tripConfig } from "@/lib/line8";

const SEVERITY_COLOR = { info: "var(--info)", minor: "var(--warn)", major: "#ff7a3d", blocking: "var(--bad)" } as const;
const SEVERITY_RANK = { info: 0, minor: 1, major: 2, blocking: 3 } as const;

/**
 * Plan simplifié de la ligne 8. Mon trajet est mis en avant ; chaque perturbation
 * colore la portion de ligne qu'elle touche.
 */
export function Line8Map({ transport, compact }: { transport: Transport | null; compact?: boolean }) {
  const severityAt: Array<keyof typeof SEVERITY_COLOR | null> = LINE8.map(() => null);
  for (const d of transport?.disruptions ?? []) {
    const range = segmentRange(d.from, d.to);
    if (!range) continue;
    for (let i = range[0]; i <= range[1]; i++) {
      const current = severityAt[i];
      if (!current || SEVERITY_RANK[d.severity] > SEVERITY_RANK[current]) severityAt[i] = d.severity;
    }
  }
  const trip = tripConfig();
  // Sans trajet configuré : aucune station mise en avant, la vue compacte montre le centre de la ligne.
  const TRIP_RANGE: [number, number] = trip?.range ?? [-1, -1];
  const focus: [number, number] = trip?.range ?? [18, 24];
  const stations = compact ? LINE8.slice(Math.max(0, focus[0] - 2), Math.min(LINE8.length, focus[1] + 3)) : LINE8;
  const offset = compact ? Math.max(0, focus[0] - 2) : 0;

  if (compact) {
    return (
      <ol className="flex items-start" aria-label={trip ? "Mon trajet sur la ligne 8" : "Ligne 8 (trajet non configuré)"}>
        {stations.map((name, k) => {
          const i = k + offset;
          const inTrip = i >= TRIP_RANGE[0] && i <= TRIP_RANGE[1];
          const endpoint = i === TRIP_RANGE[0] || i === TRIP_RANGE[1];
          const sev = severityAt[i];
          const color = sev ? SEVERITY_COLOR[sev] : inTrip ? LINE8_COLOR : "var(--fill-2)";
          const nextSev = k < stations.length - 1 ? severityAt[i + 1] && sev : null;
          return (
            <li key={name} className="relative flex min-w-0 flex-1 flex-col items-center">
              {k < stations.length - 1 ? <span className="absolute left-1/2 top-[7px] h-[5px] w-full" style={{ background: nextSev ? SEVERITY_COLOR[nextSev] : inTrip && i < TRIP_RANGE[1] ? LINE8_COLOR : "var(--fill-2)" }} aria-hidden /> : null}
              <span className="relative z-[1] rounded-full" style={{ width: endpoint ? 19 : 11, height: endpoint ? 19 : 11, marginTop: endpoint ? 0 : 4, background: endpoint ? "var(--fg)" : color, boxShadow: endpoint ? `0 0 0 4px ${color}` : undefined }} aria-hidden />
              {endpoint ? <span className="mt-2 w-[76px] text-center text-[11px] font-semibold leading-tight">{name.replace(" de Maisons-Alfort", "")}</span> : <span className="sr-only">{name}</span>}
              {sev ? <span className="sr-only">, perturbation</span> : null}
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <ol className="grid grid-cols-1 gap-x-8 sm:grid-cols-2" aria-label="Stations de la ligne 8">
      {stations.map((name, i) => {
        const inTrip = i >= TRIP_RANGE[0] && i <= TRIP_RANGE[1];
        const endpoint = i === TRIP_RANGE[0] || i === TRIP_RANGE[1];
        const sev = severityAt[i];
        const color = sev ? SEVERITY_COLOR[sev] : LINE8_COLOR;
        return (
          <li key={name} className="relative flex items-center gap-3 py-[5px]">
            <span className="absolute bottom-0 left-[8px] top-0 w-[5px]" style={{ background: color, opacity: inTrip || sev ? 1 : 0.38, borderRadius: i === 0 ? "4px 4px 0 0" : i === LINE8.length - 1 ? "0 0 4px 4px" : 0 }} aria-hidden />
            <span className="relative z-[1] flex-none rounded-full" style={{ width: endpoint ? 21 : 13, height: endpoint ? 21 : 13, marginLeft: endpoint ? 0 : 4, marginRight: endpoint ? 0 : 4, background: "var(--fg)", boxShadow: `0 0 0 ${endpoint ? 4 : 3}px ${color}` }} aria-hidden />
            <span className={`text-[13.5px] ${endpoint ? "font-bold" : inTrip ? "font-medium" : "text-fg3"}`}>{name}</span>
            {endpoint ? <span className="rounded-full bg-fill2 px-2 py-0.5 text-[11px] font-semibold">{i === TRIP_RANGE[0] ? "Départ" : "Arrivée"}</span> : null}
            {sev ? <span className="text-[11.5px] font-semibold" style={{ color: SEVERITY_COLOR[sev] }}>Perturbé</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

export const TRANSPORT_STATUS: Record<Transport["status"] | "stale", { label: string; color: string }> = {
  normal: { label: "Trafic normal", color: "var(--ok)" },
  disrupted: { label: "Trafic perturbé", color: "var(--warn)" },
  interrupted: { label: "Trafic interrompu", color: "var(--bad)" },
  works: { label: "Travaux", color: "#ff7a3d" },
  unknown: { label: "État non confirmé", color: "var(--fg-3)" },
  stale: { label: "État non confirmé", color: "var(--fg-3)" },
};

/** Un « trafic normal » trop ancien n'est plus affiché comme tel : on ne confirme que ce qui a été vérifié récemment. */
export function effectiveStatus(transport: Transport | null, now: Date = new Date()): keyof typeof TRANSPORT_STATUS {
  if (!transport) return "unknown";
  const age = (now.getTime() - Date.parse(transport.checkedAt)) / 60000;
  if (Number.isNaN(age) || age > 240) return "stale";
  return transport.status;
}
