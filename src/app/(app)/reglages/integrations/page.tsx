import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plug } from "lucide-react";
import { Card, CardHeader, Empty, PageTitle } from "@/components/ui/Card";
import { DataStateBadge } from "@/components/ui/DataStateBadge";
import { requireSession } from "@/lib/auth/guard";
import { listEditions } from "@/lib/briefings";
import { DATA_STATE, serviceState, type DataState } from "@/lib/data-state";
import { databaseConfigured, db } from "@/lib/db/client";
import { providerHealth } from "@/lib/football/cache";
import { THESPORTSDB_FREE } from "@/lib/football/thesportsdb";
import { accountStatus, type AccountStatus } from "@/lib/myges/sync";
import { serviceRunSummaries, type ServiceRunSummary } from "@/lib/service-runs";
import { getStore } from "@/lib/store";
import { formatDateTime, todayParis } from "@/lib/time";
import { FootballReloadButton, MygesSyncButton } from "./SyncButtons";

export const metadata: Metadata = { title: "État des services" };
export const dynamic = "force-dynamic";

type Row = {
  key: string;
  name: string;
  role: string;
  state: DataState;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  next?: string;
  quota?: string;
  error?: string | null;
  note?: string;
  action?: React.ReactNode;
  href?: string;
};

const MIN = 60;

function fromRuns(run: ServiceRunSummary | undefined, maxAgeMinutes: number, configured = true): Pick<Row, "state" | "lastSuccessAt" | "lastAttemptAt" | "error"> {
  return {
    state: serviceState({ configured, lastSuccessAt: run?.lastSuccessAt, lastErrorAt: run?.lastErrorAt, maxAgeMinutes }),
    lastSuccessAt: run?.lastSuccessAt ?? null,
    lastAttemptAt: run?.lastAttemptAt ?? null,
    // Une erreur plus ancienne que la dernière réussite n'est plus d'actualité : on ne l'affiche pas comme courante.
    error: run?.lastErrorAt && (!run.lastSuccessAt || run.lastErrorAt > run.lastSuccessAt) ? run.lastError : null,
  };
}

async function probe<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T; at: string } | { ok: false; error: string; at: string }> {
  const at = new Date().toISOString();
  try {
    return { ok: true, value: await fn(), at };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erreur inconnue", at };
  }
}

export default async function IntegrationsPage() {
  await requireSession();
  const dbReady = databaseConfigured();

  // Vérifications en direct, faites à l'ouverture de la page.
  const [neon, editions, runs, myges] = await Promise.all([
    dbReady ? probe(async () => (await db()).query("SELECT 1")) : Promise.resolve(null),
    probe(() => listEditions()),
    dbReady ? probe(() => serviceRunSummaries()) : Promise.resolve(null),
    dbReady ? probe(() => accountStatus()) : Promise.resolve(null),
  ]);
  const runMap = runs?.ok ? runs.value : new Map<string, ServiceRunSummary>();
  const run = (k: string) => runMap.get(k);
  const store = getStore().kind;
  const today = todayParis();

  const rows: Row[] = [];

  // Briefings : lecture GitHub (production) ou dossier local.
  const gh = fromRuns(run("github"), 6 * 60);
  rows.push({
    key: "github",
    name: store === "github" ? "Briefings (GitHub)" : "Briefings (fichiers locaux)",
    role: "Lecture des briefings publiés par ChatGPT.",
    state: editions.ok ? "synced" : "error",
    lastSuccessAt: editions.ok ? editions.at : gh.lastSuccessAt,
    lastAttemptAt: editions.at,
    error: editions.ok ? null : editions.error,
    note: editions.ok ? (editions.value[0] ? `Dernière édition : ${editions.value[0]}${editions.value[0] === today ? " (aujourd'hui)" : " — aucune édition pour aujourd'hui"}` : "Aucune édition publiée") : undefined,
    quota: store === "github" ? (run("github")?.lastDetail ?? undefined) : undefined,
    next: store === "github" ? "Arborescence relue toutes les 20 s au plus" : undefined,
  });

  rows.push({
    key: "neon",
    name: "Base de données (Neon)",
    role: "Agenda, tâches, MyGES, notes, cache football, journal des services.",
    state: !dbReady ? "unavailable" : neon?.ok ? "synced" : "error",
    lastSuccessAt: neon?.ok ? neon.at : null,
    lastAttemptAt: neon?.at ?? null,
    error: !dbReady ? "Non configurée : ajouter l'intégration Neon au projet Vercel (DATABASE_URL)." : neon && !neon.ok ? neon.error : null,
  });

  const account: AccountStatus | null = myges?.ok ? myges.value : null;
  rows.push({
    key: "myges",
    name: "MyGES",
    role: "Cours, notes, absences, projets et actualités de l'école (lecture seule).",
    state: !dbReady
      ? "unavailable"
      : !account
        ? "error"
        : account.status === "disconnected"
          ? "unavailable"
          : account.status === "expired"
            ? "error"
            : serviceState({ lastSuccessAt: account.lastSyncAt, lastErrorAt: account.status === "error" ? new Date().toISOString() : null, maxAgeMinutes: 24 * MIN }),
    lastSuccessAt: account?.lastSyncAt ?? null,
    lastAttemptAt: account?.lastSyncAt ?? null,
    error: myges && !myges.ok ? myges.error : account?.status === "expired" ? "Jeton expiré : se reconnecter." : account?.status === "disconnected" ? "Compte non connecté." : account?.lastError,
    next: "À l'ouverture de l'agenda si la dernière synchronisation date de plus de 2 h",
    note: account?.tokenExpiresAt ? `Jeton valable jusqu'au ${formatDateTime(account.tokenExpiresAt)}` : undefined,
    action: account && account.status !== "disconnected" ? <MygesSyncButton /> : undefined,
    href: "/reglages/integrations/myges",
  });

  const health = providerHealth("thesportsdb");
  const free = THESPORTSDB_FREE();
  rows.push({
    key: "thesportsdb",
    name: "TheSportsDB",
    role: "Matchs, scores et effectifs (PSG, football). Classements de secours.",
    ...fromRuns(run("thesportsdb"), 6 * 60),
    quota: [
      free ? "Clé gratuite : listes tronquées" : "Clé complète",
      health ? `${health.callsLastMinute}/${health.perMinute} appels sur la dernière minute (cette instance)` : null,
      health?.remaining !== null && health?.remaining !== undefined ? `${health.remaining} appels restants annoncés` : null,
      health?.pausedUntil ? `en pause jusqu'à ${formatDateTime(health.pausedUntil)}` : null,
    ].filter(Boolean).join(" · "),
    next: "Entre 1 min (match en cours) et 1 h selon le calendrier",
    action: <FootballReloadButton />,
  });

  rows.push({ key: "espn", name: "Classements (ESPN)", role: "Tableaux complets des championnats et coupes, sans clé. Source publique non documentée : si elle change, le classement partiel de TheSportsDB prend le relais.", ...fromRuns(run("espn"), 24 * 60), next: "À l'ouverture d'un classement" });

  rows.push({ key: "weather", name: "Météo (Open-Meteo)", role: "Prévisions en direct, sans clé.", ...fromRuns(run("weather"), 2 * 60), next: "Toutes les 10 min au plus, à l'affichage" });
  rows.push({ key: "wikimedia", name: "Wikimedia Commons", role: "Illustrations sous licence libre des articles.", ...fromRuns(run("wikimedia"), 7 * 24 * 60), next: "Résultats gardés 24 h" });
  rows.push({ key: "hebcal", name: "Hebcal", role: "Horaires de Chabbat à Paris.", ...fromRuns(run("hebcal"), 7 * 24 * 60), next: "Toutes les 6 h au plus, à l'affichage" });
  rows.push({ key: "youtube", name: "YouTube (flux officiels)", role: "Vidéos des chaînes officielles, par flux RSS public.", ...fromRuns(run("youtube"), 7 * 24 * 60), next: "Toutes les 30 min au plus, à l'affichage" });

  const counts = rows.reduce<Record<string, number>>((acc, r) => ((acc[r.state] = (acc[r.state] ?? 0) + 1), acc), {});

  return (
    <div>
      <PageTitle title="État des services" subtitle="Ce que DAILY a réellement pu vérifier, service par service.">
        <Link href="/reglages" className="pressable inline-flex items-center gap-1 rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold"><ChevronLeft size={14} aria-hidden />Réglages</Link>
      </PageTitle>

      <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[13px] text-fg2">
        {(Object.keys(DATA_STATE) as DataState[]).filter((s) => counts[s]).map((s) => (
          <span key={s}><DataStateBadge state={s} showTime={false} /> <span className="num">{counts[s]}</span></span>
        ))}
      </p>

      {!dbReady || (runs && !runs.ok) ? (
        <p className="well mb-3 px-4 py-3 text-[13px] text-fg2" role="note">
          Journal des tentatives indisponible{runs && !runs.ok ? ` (${runs.error})` : " : base de données non configurée"}. Les services sans vérification datée apparaissent « Non vérifié ».
        </p>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-2">
        {rows.map((r, i) => (
          <Card key={r.key} className="pb-4" index={i} label={r.name}>
            <CardHeader icon={<Plug size={17} />} title={r.name} meta={<DataStateBadge state={r.state} checkedAt={r.lastSuccessAt} source={r.name} showTime={false} />} />
            <p className="px-5 pt-1 text-[13px] text-fg3">{r.role}</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 px-5 text-[13px]">
              <dt className="text-fg3">Dernière réussite</dt>
              <dd className="num">{r.lastSuccessAt ? formatDateTime(r.lastSuccessAt) : "aucune connue"}</dd>
              <dt className="text-fg3">Dernière tentative</dt>
              <dd className="num">{r.lastAttemptAt ? formatDateTime(r.lastAttemptAt) : "aucune connue"}</dd>
              {r.next ? (<><dt className="text-fg3">Actualisation</dt><dd>{r.next}</dd></>) : null}
              {r.quota ? (<><dt className="text-fg3">Quota</dt><dd>{r.quota}</dd></>) : null}
              {r.note ? (<><dt className="text-fg3">Détail</dt><dd>{r.note}</dd></>) : null}
              {r.error ? (<><dt className="text-fg3">Dernière erreur</dt><dd style={{ color: "var(--bad)" }}>{r.error}</dd></>) : null}
            </dl>
            {r.action || r.href ? (
              <div className="mt-3 flex flex-wrap items-center gap-3 px-5">
                {r.action}
                {r.href ? <Link href={r.href} className="inline-flex items-center gap-0.5 text-[13px] font-semibold text-fg2">Réglages du service<ChevronRight size={14} aria-hidden /></Link> : null}
              </div>
            ) : null}
          </Card>
        ))}
      </div>

      {!rows.length ? <Card><Empty title="Aucun service">Aucun service n&apos;est déclaré.</Empty></Card> : null}
      <p className="mt-3 px-1 text-[12.5px] text-fg3">
        Les dates de réussite et d&apos;erreur viennent du journal des appels (30 derniers jours, sans aucune donnée personnelle). Un service jamais appelé depuis sa mise en place reste « Non vérifié » : cela ne signifie pas qu&apos;il fonctionne.
      </p>
    </div>
  );
}
