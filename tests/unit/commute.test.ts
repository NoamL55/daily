import { afterEach, describe, expect, it, vi } from "vitest";
import { awayLabel, commuteLegs, commuteSettings, directionTerminus, plannedAdvice, realAdvice, servesLeg, toClock } from "@/lib/commute";
import { destinationIndex, parseStopMonitoring, resetPrimCache, stopMonitoring } from "@/lib/services/prim";

// Trajet fictif : Commerce (index 4) → Opéra (index 11), 7 inter-stations.
const ENV = {
  DAILY_TRIP_FROM: "Commerce",
  DAILY_TRIP_TO: "Opera",
  DAILY_WORK_START: "10:00",
  DAILY_HOME_WALK_MINUTES: "6",
  DAILY_WORK_WALK_MINUTES: "4",
  DAILY_COMMUTE_MARGIN_MINUTES: "5",
  DAILY_METRO_MINUTES_PER_STOP: "2",
};

/** Heure de Paris (hiver, UTC+1) d'un jour fictif. */
const paris = (hhmm: string) => new Date(`2027-01-12T${hhmm}:00+01:00`);

describe("trajet : sens et direction", () => {
  it("aller vers Pointe du Lac, retour vers Balard", () => {
    const legs = commuteLegs(ENV)!;
    expect(legs[0]).toMatchObject({ id: "aller", from: "Commerce", to: "Opéra", terminus: "Pointe du Lac", stops: 7 });
    expect(legs[1]).toMatchObject({ id: "retour", from: "Opéra", to: "Commerce", terminus: "Balard", stops: 7 });
  });

  it("le sens dépend de l'ordre des stations", () => {
    expect(directionTerminus(30, 22)).toBe("Balard");
    expect(directionTerminus(22, 30)).toBe("Pointe du Lac");
    const legs = commuteLegs({ DAILY_TRIP_FROM: "Opéra", DAILY_TRIP_TO: "Commerce" })!;
    expect(legs[0].terminus).toBe("Balard");
    expect(legs[1].terminus).toBe("Pointe du Lac");
  });

  it("une mission qui s'arrête avant la station d'arrivée ne compte pas", () => {
    expect(servesLeg(37, 4, 11)).toBe(true);
    expect(servesLeg(11, 4, 11)).toBe(true);
    expect(servesLeg(9, 4, 11)).toBe(false);
    expect(servesLeg(0, 4, 11)).toBe(false);
    expect(servesLeg(0, 11, 4)).toBe(true);
    expect(servesLeg(-1, 11, 4)).toBe(false);
  });

  it("sans trajet configuré : rien, et les variables manquantes sont listées", () => {
    expect(commuteLegs({})).toBeNull();
    const s = commuteSettings({});
    expect(s.legs).toBeNull();
    expect(s.missing).toEqual(["DAILY_TRIP_FROM", "DAILY_TRIP_TO", "DAILY_WORK_START", "DAILY_HOME_WALK_MINUTES", "DAILY_WORK_WALK_MINUTES"]);
    expect(s.margin).toBe(5);
    expect(s.minutesPerStop).toBe(1.6);
    expect(s.primKey).toBe(false);
  });
});

describe("heure de départ conseillée", () => {
  it("estimation : arrivée − marche − marge − métro − marche", () => {
    const s = commuteSettings(ENV);
    const plan = plannedAdvice(s, s.legs![0])!;
    // 10:00 − 4 (marche) − 5 (marge) − 14 (7 × 2 min) = 09:37 ; − 6 (marche) = 09:31.
    expect(toClock(plan.latestTrain)).toBe("09:37");
    expect(toClock(plan.leaveHome)).toBe("09:31");
    expect(plan.ride).toBe(14);
  });

  it("l'heure d'arrivée vient du planning habituel si DAILY_WORK_START manque", () => {
    const s = commuteSettings({ ...ENV, DAILY_WORK_START: undefined }, "08:45");
    expect(s.workStart).toBe("08:45");
    expect(s.workStartSource).toBe("habitual");
    expect(commuteSettings({ ...ENV, DAILY_WORK_START: "25:00" }).workStart).toBeNull();
  });

  it("aucun conseil inventé si une donnée manque", () => {
    const s = commuteSettings({ ...ENV, DAILY_HOME_WALK_MINUTES: "" });
    expect(s.missing).toEqual(["DAILY_HOME_WALK_MINUTES"]);
    expect(plannedAdvice(s, s.legs![0])).toBeNull();
  });

  it("passages réels : dernier métro attrapable avant l'heure limite", () => {
    const s = commuteSettings(ENV);
    const plan = plannedAdvice(s, s.legs![0])!;
    const deps = ["09:20", "09:28", "09:35", "09:41"].map((t) => ({ at: paris(t).toISOString(), destination: "Pointe du Lac", realtime: true }));
    const advice = realAdvice(plan, 6, deps, paris("09:10"));
    expect(advice?.kind).toBe("train");
    if (advice?.kind !== "train") return;
    expect(toClock(advice.trainAt)).toBe("09:35");
    expect(toClock(advice.leaveHome)).toBe("09:29");
  });

  it("passages réels : trop tard, ou horizon trop court", () => {
    const s = commuteSettings(ENV);
    const plan = plannedAdvice(s, s.legs![0])!;
    const dep = (t: string) => ({ at: paris(t).toISOString(), destination: "Pointe du Lac", realtime: true });
    expect(realAdvice(plan, 6, [dep("09:40")], paris("09:35"))?.kind).toBe("late");
    expect(realAdvice(plan, 6, [dep("08:10"), dep("08:14")], paris("08:00"))?.kind).toBe("beyond");
    expect(realAdvice(plan, 6, [], paris("08:00"))).toBeNull();
  });

  it("libellé « dans X min »", () => {
    expect(awayLabel(paris("09:07").toISOString(), paris("09:00"))).toBe("dans 7 min");
    expect(awayLabel(paris("09:00").toISOString(), paris("09:00"))).toBe("à l'approche");
  });
});

/** Réponse SIRI Lite fictive, à la forme de l'API PRIM (valeurs encapsulées dans { value }). */
const FIXTURE = {
  Siri: {
    ServiceDelivery: {
      ResponseTimestamp: "2027-01-12T08:00:00.000Z",
      StopMonitoringDelivery: [
        {
          MonitoredStopVisit: [
            {
              MonitoredVehicleJourney: {
                LineRef: { value: "STIF:Line::C01378:" },
                DirectionName: [{ value: "Pointe du Lac" }],
                DestinationName: [{ value: "Pointe du Lac" }],
                MonitoredCall: { ExpectedDepartureTime: "2027-01-12T08:09:00.000Z", AimedDepartureTime: "2027-01-12T08:08:00.000Z", VehicleAtStop: false },
              },
            },
            {
              MonitoredVehicleJourney: {
                LineRef: { value: "STIF:Line::C01378:" },
                DestinationName: [{ value: "Balard" }],
                MonitoredCall: { ExpectedArrivalTime: "2027-01-12T08:04:00.000Z" },
              },
            },
            {
              MonitoredVehicleJourney: {
                LineRef: { value: "STIF:Line::C01378:" },
                DestinationName: [{ value: "Créteil-Pointe du Lac" }],
                MonitoredCall: { ExpectedDepartureTime: "2027-01-12T08:15:00.000Z", DepartureStatus: "cancelled" },
              },
            },
            {
              MonitoredVehicleJourney: {
                LineRef: { value: "STIF:Line::C01371:" },
                DestinationName: [{ value: "La Défense" }],
                MonitoredCall: { ExpectedDepartureTime: "2027-01-12T08:02:00.000Z" },
              },
            },
            {
              MonitoredVehicleJourney: {
                LineRef: "STIF:Line::C01378:",
                MonitoredCall: { DestinationDisplay: [{ value: "Créteil - Préfecture" }], AimedDepartureTime: "2027-01-12T08:20:00.000Z" },
              },
            },
            { MonitoredVehicleJourney: { LineRef: { value: "STIF:Line::C01378:" }, DestinationName: [{ value: "Balard" }], MonitoredCall: {} } },
          ],
        },
      ],
    },
  },
};

describe("PRIM : lecture d'une réponse stop-monitoring", () => {
  it("garde la ligne 8, ignore annulés et passages sans heure, trie par heure", () => {
    const deps = parseStopMonitoring(FIXTURE);
    expect(deps.map((d) => [d.destination, d.at, d.realtime])).toEqual([
      ["Balard", "2027-01-12T08:04:00.000Z", true],
      ["Pointe du Lac", "2027-01-12T08:09:00.000Z", true],
      ["Créteil - Préfecture", "2027-01-12T08:20:00.000Z", false],
    ]);
    expect(deps.map((d) => d.destinationIndex)).toEqual([0, 37, 36]);
  });

  it("réponse vide ou malformée : aucun passage", () => {
    expect(parseStopMonitoring(null)).toEqual([]);
    expect(parseStopMonitoring({ Siri: { ServiceDelivery: {} } })).toEqual([]);
    expect(parseStopMonitoring("<html>")).toEqual([]);
  });

  it("reconnaît les libellés de terminus", () => {
    expect(destinationIndex("Créteil-Pointe du Lac")).toBe(37);
    expect(destinationIndex("BALARD")).toBe(0);
    expect(destinationIndex("")).toBe(-1);
    expect(destinationIndex("Gare inconnue")).toBe(-1);
  });
});

describe("PRIM : appel du service", () => {
  afterEach(() => resetPrimCache());

  it("sans clé : message clair, aucun appel réseau", async () => {
    const fetchImpl = vi.fn();
    const r = await stopMonitoring("STIF:StopArea:SP:1:", {}, fetchImpl as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: false, reason: "no-key" });
    if (!r.ok) expect(r.message).toContain("ajoute ta clé gratuite");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sans identifiant d'arrêt : pas d'appel", async () => {
    const fetchImpl = vi.fn();
    expect(await stopMonitoring(null, { DAILY_PRIM_API_KEY: "test" }, fetchImpl as unknown as typeof fetch)).toMatchObject({ ok: false, reason: "no-ref" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("envoie la clé en en-tête, met en cache et dédoublonne", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(FIXTURE), { status: 200 }));
    const env = { DAILY_PRIM_API_KEY: "cle-de-test" };
    const [a, b] = await Promise.all([stopMonitoring("STIF:StopArea:SP:1:", env, fetchImpl), stopMonitoring("STIF:StopArea:SP:1:", env, fetchImpl)]);
    await stopMonitoring("STIF:StopArea:SP:1:", env, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(a.ok && a.departures).toHaveLength(3);
    expect(b).toBe(a);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("MonitoringRef=STIF%3AStopArea%3ASP%3A1%3A");
    expect((init.headers as Record<string, string>).apikey).toBe("cle-de-test");
  });

  it("quota dépassé et erreur réseau : dégradation propre", async () => {
    const env = { DAILY_PRIM_API_KEY: "cle-de-test" };
    expect(await stopMonitoring("STIF:StopArea:SP:2:", env, (async () => new Response("", { status: 429 })) as typeof fetch)).toMatchObject({ ok: false, reason: "quota" });
    expect(await stopMonitoring("STIF:StopArea:SP:3:", env, (async () => new Response("", { status: 401 })) as typeof fetch)).toMatchObject({ ok: false, reason: "auth" });
    expect(await stopMonitoring("STIF:StopArea:SP:4:", env, (async () => { throw new Error("réseau"); }) as typeof fetch)).toMatchObject({ ok: false, reason: "error" });
  });

  it("un identifiant d'arrêt mal formé est remplacé par l'arrêt officiel de la station", () => {
    expect(commuteSettings({ ...ENV, DAILY_TRIP_FROM_REF: "12345", DAILY_TRIP_TO_REF: "STIF:StopPoint:Q:463158:" }).refs).toEqual({ from: "STIF:StopArea:SP:42734:", to: "STIF:StopPoint:Q:463158:" });
  });
});
