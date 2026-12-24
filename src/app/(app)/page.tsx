import { CalendarDays, CloudSun, Cpu, FlaskConical, Gamepad2, Headphones, Lightbulb, Mail, Newspaper, Shield, Sparkles, TrainFront, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { ArticleHero, ArticleRow } from "@/components/sections/Articles";
import { BriefingDigest } from "@/components/sections/Digest";
import { EMAIL_STATE, sortEmails } from "@/components/sections/Emails";
import { Line8Map, TRANSPORT_STATUS, effectiveStatus } from "@/components/sections/Line8";
import { InjuryCard, MatchCard } from "@/components/sections/Psg";
import { ScheduleTimeline } from "@/components/sections/Schedule";
import { entriesToSchedule } from "@/components/sections/agenda/shared";
import { ShabbatCard } from "@/components/sections/Shabbat";
import { HourlyStrip, WeatherIcon, weatherBackdrop } from "@/components/sections/Weather";
import { Card, CardHeader, Chip, EmptyCard } from "@/components/ui/Card";
import { BigClock } from "@/components/ui/Live";
import { FreshnessChip, SourceLink } from "@/components/ui/Meta";
import { allArticles } from "@/lib/briefings";
import { HOME_IDS, SIZE_CLASS, type HomeBlockId } from "@/lib/home-layout";
import { loadHomeLayout } from "@/lib/home-layout-store";
import { buildDigest } from "@/lib/digest";
import { anchorId, deepLink } from "@/lib/links";
import { MatchCard as ProviderMatchCard } from "@/components/sections/football/MatchCard";
import { isPsg, psgOverview } from "@/lib/football";
import { reconcileLastResult } from "@/lib/football/reconcile";
import { emailsCheck } from "@/lib/data-state";
import { CommuteSummary } from "@/components/sections/Commute";
import { tripOf } from "@/lib/commute";
import { loadCommute } from "@/lib/commute-load";
import { PriorityCard, WakeCard } from "@/components/sections/HomeDay";
import { databaseConfigured } from "@/lib/db/client";
import { priorityActions } from "@/lib/home-day";
import { listOpenTasks } from "@/lib/planner/repo";
import { loadPlan } from "@/lib/trips/load";
import { PRIORITY_META, PROJECT_META, STATUS_META } from "@/lib/innovation-meta";
import { loadInnovations } from "@/lib/innovations";
import { withEdition } from "@/lib/nav";
import { pageEdition, type PageSearch } from "@/lib/page";
import { loadDay } from "@/lib/planner/day";
import { sortEvents } from "@/lib/schedule";
import { isTechnicalText } from "@/lib/quality";
import { getLiveShabbat } from "@/lib/services/hebcal";
import { getWeather } from "@/lib/services/weather";
import { addDays, formatDateTime, formatLongDate, formatTime, parisParts, weekdayOf } from "@/lib/time";

export const metadata = { title: "Aujourd'hui" };

function defaultGreeting(): string {
  const { hour } = parisParts();
  return hour < 5 ? "Bonne nuit" : hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";
}

export default async function HomePage({ searchParams }: { searchParams: PageSearch }) {
  const { edition, briefing, archiveDate } = await pageEdition(searchParams);
  const date = briefing?.date ?? edition.today;
  // Lu par le contrôle de visibilité (src/lib/visibility.ts).
  const proof = briefing ? { "data-daily-edition": date, "data-daily-version": edition.loaded!.fingerprint } : {};
  const isFriday = weekdayOf(date) === 5;
  const [weather, liveShabbat, football, commute, layout] = await Promise.all([
    archiveDate ? null : getWeather(),
    isFriday && !archiveDate ? getLiveShabbat() : null,
    // Matchs du PSG : fournisseur de données sportives (le briefing n'a plus à les publier).
    archiveDate ? null : psgOverview().catch(() => null),
    archiveDate ? null : loadCommute().catch(() => null),
    loadHomeLayout(),
  ]);
  const providerNext = football?.next.value.find((m) => m.status === "scheduled" || m.status === "live" || m.status === "halftime") ?? null;
  // Dernier résultat : le match terminé le plus récent, fournisseur ou briefing (jamais deux vérités).
  const reconciled = reconcileLastResult(football?.last.value ?? [], briefing?.psg.matches ?? []);
  const providerLast = reconciled?.origin === "provider" ? (reconciled.match as NonNullable<typeof football>["last"]["value"][number]) : null;
  const lastDivergence = reconciled?.divergence?.message ?? null;
  const providerResult = providerLast?.score ? (() => {
    const psgHome = isPsg(providerLast.home);
    const mine = psgHome ? providerLast.score.home : providerLast.score.away;
    const theirs = psgHome ? providerLast.score.away : providerLast.score.home;
    return mine > theirs ? ("W" as const) : mine < theirs ? ("L" as const) : ("D" as const);
  })() : null;
  // Une salutation qui parle du site (« édition publiée ») n'est jamais affichée.
  const greeting = briefing?.greeting && !isTechnicalText(briefing.greeting) ? briefing.greeting : null;
  const link = (href: string) => withEdition(href, archiveDate);

  const articles = briefing ? allArticles(briefing) : [];
  const headline =
    articles.find((a) => a.article.id === briefing?.headlineArticleId) ?? articles.find((a) => a.article.importance === "lead") ?? articles.find((a) => a.section !== "tech" && a.section !== "psg") ?? articles[0];
  const news = articles.filter((a) => a !== headline && ["monde", "france", "paris"].includes(a.section)).slice(0, 5);
  const tech = articles.filter((a) => a !== headline && a.section === "tech").slice(0, 3);

  // Planning : même source que les pages Planning et Agenda (cours MyGES, planificateur, briefing, journée par défaut).
  const [plan, todayPlan, tomorrowPlan, openTasks] = archiveDate
    ? [null, null, null, []]
    : await Promise.all([loadDay(edition.today).catch(() => null), loadPlan(edition.today).catch(() => null), loadPlan(addDays(edition.today, 1)).catch(() => null), databaseConfigured() ? listOpenTasks().catch(() => []) : []]);
  const now = new Date();
  const priorities = priorityActions(openTasks, briefing && edition.isToday ? briefing.actions ?? [] : [], now);
  const planEvents = plan ? sortEvents(entriesToSchedule(plan.entries, edition.today)) : [];
  const fromAgenda = plan?.origin === "agenda";
  const agendaSync = plan?.myges?.lastSyncAt ?? null;
  // Archives : on garde le contexte historique (planning publié ce jour-là), sans données actuelles.
  const archiveSchedule = archiveDate && briefing ? briefing.schedule : [];
  const usesHabit = plan ? plan.origin === "habitual" : !briefing || briefing.schedule.length === 0;
  const schedule = plan ? planEvents : archiveSchedule;
  const emails = briefing ? sortEmails(briefing.importantEmails) : [];
  const mailCheck = emailsCheck(briefing);
  const openEmails = emails.filter((e) => e.state !== "resolved");
  const transport = briefing?.transport ?? null;
  const tStatus = TRANSPORT_STATUS[effectiveStatus(transport)];
  const tripImpact = transport?.disruptions.filter((d) => d.impactOnTrip !== "none") ?? [];

  const matches = briefing ? [...briefing.psg.matches].sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff)) : [];
  const nextMatch = matches.find((m) => m.status === "scheduled" || m.status === "live");
  const briefingLast = [...matches].reverse().find((m) => m.status === "finished");
  // Si le fournisseur a un résultat plus récent, celui du briefing n'est pas affiché à côté.
  const lastMatch = reconciled && reconciled.origin === "provider" ? undefined : briefingLast;
  const unavailable = briefing?.psg.injuries.filter((i) => i.status === "out" || i.status === "doubtful") ?? [];
  const games = articles.filter((a) => a !== headline && a.section === "jeux").slice(0, 3);
  // Innovations signalées aujourd'hui : simples renvois vers les fiches de la base cumulative.
  const refs = briefing ? [...briefing.darsInnovations.map((r) => ({ ...r, project: "dars" as const })), ...briefing.lastSunInnovations.map((r) => ({ ...r, project: "le-dernier-soleil" as const }))] : [];
  const bases = refs.length ? await Promise.all([loadInnovations("dars"), loadInnovations("le-dernier-soleil")]).catch(() => null) : null;
  const resolvedRefs = refs.map((ref) => ({ ref, item: (ref.project === "dars" ? bases?.[0] : bases?.[1])?.file.items.find((i) => i.id === ref.id) ?? null }));
  const flagged = resolvedRefs.slice(0, 4);
  const psgNews = briefing?.psg.news ?? [];
  const criticalAlerts = briefing?.technology.securityAlerts.filter((a) => a.severity === "critical" || a.severity === "high") ?? [];

  // Résumé du briefing : quelques éléments par rubrique, chacun relié à son détail.
  const digest = buildDigest(briefing, {
    edition: archiveDate,
    psgNext: providerNext,
    psgLast: providerLast,
    psgLastResult: providerResult,
    schedule: schedule.length
      ? { events: schedule, source: fromAgenda ? "agenda" : usesHabit ? "habituel" : "briefing", date: plan ? edition.today : date, isToday: Boolean(plan) }
      : null,
    weather: weather ? { location: weather.location, temperature: weather.current.temperature, label: weather.current.label, min: weather.today.min, max: weather.today.max } : null,
    innovations: resolvedRefs.map(({ ref, item }) => ({ project: ref.project, id: ref.id, name: item?.name ?? null, note: ref.note, isNew: ref.isNew })),
    isFriday,
    liveShabbat,
  });

  // Position d'origine de chaque bloc, remplacée par la taille choisie quand l'accueil est personnalisé (/reglages#accueil).
  const origin: Partial<Record<HomeBlockId, string>> = {
    planning: "md:col-span-2 xl:col-span-4",
    reveil: "xl:col-span-4",
    meteo: "xl:col-span-4",
    mails: "xl:col-span-4",
    actions: "xl:col-span-4",
    transports: "md:col-span-2 xl:col-span-4",
    resume: "md:col-span-2 xl:col-span-12",
    une: "md:col-span-2 xl:col-span-8 xl:min-h-[520px]",
    psg: "md:col-span-2 xl:col-span-4",
    actus: "md:col-span-2 xl:col-span-7",
    tech: "xl:col-span-5",
    jeux: "md:col-span-2 xl:col-span-7",
    innovations: "xl:col-span-5",
    chabbat: "md:col-span-2 xl:col-span-12",
    motivation: "xl:col-span-6",
    anecdote: "xl:col-span-6",
  };
  const place = (id: HomeBlockId, className: string) => {
    const size = layout?.blocks.find((b) => b.id === id)?.size;
    return `${className} ${size ? SIZE_CLASS[size] : (origin[id] ?? "")}`.trim();
  };

  // Le résumé ne répète pas ce que les cartes de la journée montrent déjà ; une carte masquée y revient.
  const hidden = new Set(layout?.blocks.filter((b) => b.hidden).map((b) => b.id));
  const shownAbove = new Set<string>((["planning", "transports", "meteo", "mails"] as const).filter((id) => !hidden.has(id)));

  const blocks: Record<HomeBlockId, React.ReactNode> = {
    resume: (
      <div className={place("resume", "min-w-0")}><BriefingDigest groups={digest.filter((g) => !shownAbove.has(g.id))} /></div>
    ),
    planning: !schedule.length ? (
      <EmptyCard index={1} tone="planning" icon={<CalendarDays size={17} />} title="Planning" href={link("/planning")} status="Rien de prévu" className={place("planning", "")}>Aucun événement connu pour cette journée.</EmptyCard>
    ) : (
      <Card index={1} tone="planning" className={place("planning", "pb-5")}>
        <CardHeader icon={<CalendarDays size={17} />} title="Planning" href={link("/planning")} meta={fromAgenda ? <Chip color="var(--ok)">{agendaSync ? `MyGES, synchronisé à ${formatTime(agendaSync)}` : "Agenda"}</Chip> : usesHabit ? <span className="text-warn">Habituel, non confirmé</span> : <FreshnessChip checkedAt={briefing?.freshness.schedule} />} />
        <div className="px-5 pt-4">
          <ScheduleTimeline events={schedule} date={plan ? edition.today : date} isToday={Boolean(plan)} compact />
          <p className="mt-3 text-[12px] text-fg3">Source : {fromAgenda ? (agendaSync ? `agenda, MyGES synchronisé à ${formatTime(agendaSync)}` : "agenda DAILY") : usesHabit ? "planning habituel, non confirmé" : "briefing"}</p>
        </div>
      </Card>
    ),
    reveil: archiveDate ? null : <WakeCard today={todayPlan} tomorrow={tomorrowPlan} now={now} className={place("reveil", "")} />,
    actions: archiveDate ? null : <PriorityCard actions={priorities} className={place("actions", "")} />,
    mails: !emails.length ? (
      <EmptyCard index={2} tone="mails" icon={<Mail size={17} />} title="Mails importants" href={link("/mails")} status={mailCheck.verified ? "Rien à signaler" : "Non vérifiés"} className={place("mails", "")}>
        {mailCheck.verified ? "Boîte vérifiée : aucun mail important." : briefing ? "Ce briefing ne dit pas que la boîte a été vérifiée : l'absence de mail n'est pas confirmée." : "Les mails sont sélectionnés dans le briefing."}
      </EmptyCard>
    ) : (
      <Card index={2} tone="mails" className={place("mails", "pb-4")}>
        <CardHeader icon={<Mail size={17} />} title="Mails importants" href={link("/mails")} meta={openEmails.length ? <Chip>{openEmails.length} à suivre</Chip> : null} />
        <div className="space-y-1 px-3 pt-3">
          {emails.slice(0, 3).map((email) => (
              <Link key={email.id} href={deepLink("/mails", { params: { id: email.id }, edition: archiveDate, hash: anchorId.mail(email.id) })}className={`pressable hover-fill flex items-start gap-3 rounded-[var(--radius-xs)] px-2 py-2 ${email.state === "resolved" ? "opacity-60" : ""}`}>
                <span className="dot mt-[7px]" style={{ color: EMAIL_STATE[email.state].color }} title={EMAIL_STATE[email.state].label} />
                <span className="min-w-0">
                  <span className="block min-w-0 break-words text-[14.5px] font-semibold">{email.subject}</span>
                  <span className="block min-w-0 break-words text-[13px] text-fg2">{email.from} · {EMAIL_STATE[email.state].label}{email.state !== "resolved" && email.deadline ? ` · échéance ${email.deadline}` : ""}</span>
                </span>
              </Link>
            ))}
        </div>
      </Card>
    ),
    meteo: !weather ? (
      <EmptyCard index={3} tone="weather" icon={<CloudSun size={17} />} title="Météo" href="/meteo" status={archiveDate ? "Non archivée" : "Indisponible"} className={place("meteo", "")}>
        {archiveDate ? "Les prévisions ne sont affichées que pour aujourd'hui." : "Le service météo ne répond pas. Aucune valeur n'est affichée plutôt qu'une valeur fausse."}
      </EmptyCard>
    ) : (
      <Card index={3} tone="weather" className={place("meteo", "relative overflow-hidden pb-4")}>
            <div className="absolute inset-0 opacity-55" style={{ background: weatherBackdrop(weather.current.condition, weather.current.isDay) }} aria-hidden />
            <div className="on-photo relative">
              <Link href="/meteo" className="pressable block px-5 pt-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="muted text-[14px] font-medium">{weather.location}</div>
                    <div className="num display text-[64px] leading-none">{weather.current.temperature}°</div>
                  </div>
                  <div className="text-right">
                    <WeatherIcon condition={weather.current.condition} isDay={weather.current.isDay} size={38} className="ml-auto" />
                    <div className="mt-1 text-[14px] font-medium">{weather.current.label}</div>
                    <div className="muted num text-[13px]">Max {weather.today.max}° · Min {weather.today.min}°</div>
                  </div>
                </div>
              </Link>
              <div className="mt-2 px-3"><HourlyStrip weather={weather} count={10} /></div>
              {briefing?.weather?.advice ? <p className="muted mx-5 mt-2 border-t border-white/15 pt-2.5 text-[13.5px]">{briefing.weather.advice}</p> : null}
            </div>
      </Card>
    ),
    transports: (
      <Card index={4} tone="transport" className={place("transports", "pb-5")}>
        <CardHeader icon={<TrainFront size={17} />} title="Ligne 8" href={link("/transports")} meta={<FreshnessChip checkedAt={transport?.checkedAt} freshMinutes={60} staleMinutes={240} />} />
        <div className="px-5 pt-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 flex-none place-items-center rounded-full text-[15px] font-bold text-[#1a1024]" style={{ background: "#CEADD2" }} aria-label="Métro ligne 8">8</span>
            <div className="min-w-0">
              <div className="font-semibold" style={{ color: `color-mix(in srgb, ${tStatus.color} 80%, var(--fg))` }}>{tStatus.label}</div>
              <div className="min-w-0 break-words text-[13px] text-fg2">{!transport ? "Aucune vérification dans ce briefing." : tripImpact.length ? `${tripImpact.length} perturbation${tripImpact.length > 1 ? "s" : ""} sur ton trajet` : transport.disruptions.length ? "Ton trajet n'est pas touché" : (transport.summary ?? "Rien à signaler sur ton trajet")}</div>
            </div>
          </div>
          {commute ? <div className="mt-4"><CommuteSummary initial={commute} /></div> : null}
          <div className="mt-5"><Line8Map transport={transport} trip={tripOf(commute?.legs)} compact /></div>
        </div>
      </Card>
    ),
    une: headline && briefing ? (
        <ArticleHero article={headline.article} section={headline.section} date={briefing.date} priority className={place("une", "")} />
      ) : (
        <EmptyCard index={5} tone="news" icon={<Newspaper size={17} />} title="À la une" href={link("/actus")} status="Pas encore d'actualités" className={place("une", "")}>Le briefing du matin est publié chaque jour vers 8 h. Les actualités apparaîtront ici dès sa publication.</EmptyCard>
      ),
    psg: !providerNext && !providerLast && !nextMatch && !lastMatch && !unavailable.length && !psgNews.length ? (
      <EmptyCard index={6} tone="psg" icon={<Shield size={17} />} title="PSG" href={link("/psg")} status="Pas d'information" className={place("psg", "")}>Résultats, calendrier et infirmerie arrivent avec le briefing.</EmptyCard>
    ) : (
      <Card index={6} tone="psg" className={place("psg", "pb-4")}>
        <CardHeader icon={<Shield size={17} />} title="PSG" href={link("/psg")} meta={unavailable.length ? <Chip color="var(--warn)">{unavailable.length} à l'infirmerie</Chip> : null} />
        <div className="space-y-2.5 px-4 pt-3">
          {providerNext ? <ProviderMatchCard match={providerNext} inset /> : nextMatch ? <MatchCard match={nextMatch} compact /> : null}
          {providerLast ? <ProviderMatchCard match={providerLast} result={providerResult} inset /> : lastMatch ? <MatchCard match={lastMatch} compact /> : null}
          {lastDivergence ? <p className="px-1 text-[12px] text-fg3">{lastDivergence}</p> : null}
          {!providerNext && !providerLast && !nextMatch && !lastMatch && unavailable[0] ? <InjuryCard injury={unavailable[0]} compact /> : null}
          {!providerNext && !providerLast && !nextMatch && !lastMatch && !unavailable.length && psgNews[0] && briefing ? (
            <div className="-mx-2">{psgNews.slice(0, 2).map((a) => <ArticleRow key={a.id} article={a} section="psg" date={briefing.date} />)}</div>
          ) : null}
        </div>
      </Card>
    ),
    actus: !news.length || !briefing ? (
      <EmptyCard index={7} tone="news" icon={<Newspaper size={17} />} title="Actualités" href={link("/actus")} status="Aucune autre actualité" className={place("actus", "")} />
    ) : (
      <Card index={7} tone="news" className={place("actus", "pb-3")}>
        <CardHeader icon={<Newspaper size={17} />} title="Actualités" href={link("/actus")} meta={<FreshnessChip checkedAt={briefing?.freshness.news} freshMinutes={360} staleMinutes={1440} />} />
        <div className="px-3 pt-2">
          {news.map((a) => <ArticleRow key={a.article.id} article={a.article} section={a.section} date={briefing.date} />)}
        </div>
      </Card>
    ),
    tech: !tech.length || !briefing ? (
      <EmptyCard index={8} tone="tech" icon={<Cpu size={17} />} title="Tech & IA" href={link("/tech")} status="Aucune actualité" className={place("tech", "")} />
    ) : (
      <Card index={8} tone="tech" className={place("tech", "pb-3")}>
        <CardHeader icon={<Cpu size={17} />} title="Tech & IA" href={link("/tech")} meta={criticalAlerts.length ? <span data-tone="security"><Chip>{criticalAlerts.length} alerte{criticalAlerts.length > 1 ? "s" : ""} de sécurité</Chip></span> : null} />
        <div className="px-3 pt-2">
          {tech.map((a) => <ArticleRow key={a.article.id} article={a.article} section={a.section} date={briefing.date} />)}
        </div>
      </Card>
    ),
    jeux: !games.length || !briefing ? (
      <EmptyCard index={9} tone="gaming" icon={<Gamepad2 size={17} />} title="Jeux vidéo" href={link("/jeux")} status="Aucune actualité" className={place("jeux", "")} />
    ) : (
      <Card index={9} tone="gaming" className={place("jeux", "pb-3")}>
        <CardHeader icon={<Gamepad2 size={17} />} title="Jeux vidéo" href={link("/jeux")} meta={<FreshnessChip checkedAt={briefing?.freshness.gaming} freshMinutes={720} staleMinutes={2880} />} />
        <div className="px-3 pt-2">
          {games.map((a) => <ArticleRow key={a.article.id} article={a.article} section={a.section} date={briefing.date} />)}
        </div>
      </Card>
    ),
    innovations: !flagged.length ? (
      <EmptyCard index={9} tone="innovation" icon={<FlaskConical size={17} />} title="Innovations" href="/innovations" status="Rien de nouveau" className={place("innovations", "")}>Aucune découverte pertinente n&apos;est signalée dans ce briefing. La base complète reste consultable.</EmptyCard>
    ) : (
      <Card index={9} tone="innovation" className={place("innovations", "pb-4")}>
        <CardHeader icon={<FlaskConical size={17} />} title="Innovations" href="/innovations" meta={refs.length ? <Chip>{refs.length} signalée{refs.length > 1 ? "s" : ""}</Chip> : null} />
        <div className="space-y-2 px-4 pt-3">
          {flagged.map(({ ref, item }) => (
              <Link key={`${ref.project}-${ref.id}`} href={deepLink(PROJECT_META[ref.project].href, { params: { fiche: ref.id } })} data-tone={PROJECT_META[ref.project].tone} className="pressable well block px-3.5 py-2.5">
                <span className="flex items-center justify-between gap-2">
                  <span className="min-w-0 break-words font-semibold">{item?.name ?? ref.id}</span>
                  <Chip>{PROJECT_META[ref.project].short}</Chip>
                </span>
                <span className="mt-0.5 block text-[13px] text-fg2">{ref.note ?? item?.useCase ?? "Fiche introuvable dans la base."}</span>
                {item ? <span className="mt-1 block text-[12px] text-fg3">Priorité {PRIORITY_META[item.priority].label.toLowerCase()} · {STATUS_META[item.status].label}</span> : <span className="mt-1 block text-[12px] text-warn">Fiche introuvable dans la base</span>}
              </Link>
            ))}
        </div>
      </Card>
    ),
    chabbat: isFriday && (briefing?.shabbat || liveShabbat) ? (
        <div className={place("chabbat", "")}>
          <ShabbatCard shabbat={briefing?.shabbat ?? null} live={liveShabbat} compact />
        </div>
      ) : null,
    motivation: !briefing?.motivation ? (
      <EmptyCard index={10} tone="motivation" icon={<Sparkles size={17} />} title="Pour bien démarrer" status="Avec le briefing" className={place("motivation", "")}>La motivation du jour arrive avec le briefing.</EmptyCard>
    ) : (
      <Card index={10} tone="motivation" tinted className={place("motivation", "p-5 md:p-6")}>
        <div className="flex items-center gap-2 text-[15px]" style={{ color: "var(--tone)" }}><Sparkles size={17} aria-hidden /><h2 className="title">Pour bien démarrer</h2></div>
            <p className="editorial mt-3 text-[23px] !leading-snug md:text-[27px]">{briefing.motivation.text}</p>
            {briefing.motivation.tip ? <p className="well mt-4 px-4 py-3 text-[14.5px]"><span className="font-semibold">Le conseil du jour. </span>{briefing.motivation.tip}</p> : null}
      </Card>
    ),
    anecdote: !briefing?.anecdote ? (
      <EmptyCard index={11} tone="tech" icon={<Lightbulb size={17} />} title="Le saviez-vous" status="Avec le briefing" className={place("anecdote", "")}>L&apos;anecdote informatique du jour arrive avec le briefing.</EmptyCard>
    ) : (
      <Card index={11} tone="tech" className={place("anecdote", "p-5 md:p-6")}>
        <div className="flex items-center gap-2 text-[15px]" style={{ color: "var(--tone)" }}><Lightbulb size={17} aria-hidden /><h2 className="title">Le saviez-vous</h2></div>
            <h3 className="title mt-3 text-[19px]">{briefing.anecdote.title}{briefing.anecdote.year ? <span className="num ml-2 text-[14px] font-medium text-fg3">{briefing.anecdote.year}</span> : null}</h3>
            <p className="mt-1.5 text-[15px] text-fg2">{briefing.anecdote.text}</p>
            <div className="mt-3"><SourceLink source={briefing.anecdote.source} /></div>
        {briefing?.joke ? <p className="mt-4 border-t border-line pt-3 text-[14.5px] italic text-fg2">{briefing.joke.text}</p> : null}
      </Card>
    ),
  };

  const hero = (
      <Card index={0} className="overflow-hidden p-4 md:p-7" label="Briefing du jour">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="text-[13.5px] first-letter:uppercase text-fg2 md:text-[15px]">{formatLongDate(archiveDate ?? edition.today)}</p>
            {/* Une salutation courte devient le titre ; une phrase plus longue (note de l'éditeur) passe en sous-titre. */}
            <h1 className="display mt-0.5 text-[29px] md:mt-1 md:text-[56px]">{greeting && greeting.length <= 48 ? greeting : (process.env.DAILY_OWNER_NAME ? `${defaultGreeting()} ${process.env.DAILY_OWNER_NAME}` : defaultGreeting())}</h1>
            {greeting && greeting.length > 48 ? <p className="mt-1.5 max-w-2xl text-[14.5px] leading-snug text-fg2 md:mt-2 md:text-[15.5px] md:leading-normal">{greeting}</p> : null}
          </div>
          {/* Sur téléphone, l'heure est déjà dans la barre d'état : la place sert au contenu. */}
          <BigClock className="display hidden text-[64px] text-fg2 md:inline" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 md:mt-5">
          {edition.storeError ? (
            <Chip color="var(--bad)"><TriangleAlert size={12} aria-hidden />{edition.storeError}</Chip>
          ) : !briefing ? (
            <Chip color="var(--fg-3)">Aucun briefing publié pour l'instant</Chip>
          ) : archiveDate ? (
            <Chip color="var(--info)">Édition archivée</Chip>
          ) : edition.isToday ? (
            <Chip color="var(--ok)"><span className="dot pulse-dot !size-[6px]" />Briefing publié à {formatTime(briefing.publishedAt ?? briefing.generatedAt)}</Chip>
          ) : (
            <Chip color="var(--warn)"><TriangleAlert size={12} aria-hidden />Briefing du jour pas encore publié : édition du {formatLongDate(briefing.date)}</Chip>
          )}
          {briefing ? <Link href={link("/ecouter")} className="pressable inline-flex min-h-9 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[13.5px] font-semibold text-white"><Headphones size={15} aria-hidden />Écouter</Link> : null}
          {briefing ? <span className="hidden text-[13px] text-fg3 md:inline">Généré {formatDateTime(briefing.generatedAt)}, modifié {formatDateTime(briefing.updatedAt)}</span> : null}
          {edition.loaded?.appliedUpdates.length ? <Chip color="var(--accent)">{edition.loaded.appliedUpdates.length} actualisation{edition.loaded.appliedUpdates.length > 1 ? "s" : ""} dans la journée</Chip> : null}
        </div>
        {edition.failures.length || edition.loaded?.rejectedUpdates.length ? (
          <div role="alert" className="mt-4 rounded-[var(--radius-sm)] px-4 py-3 text-[13.5px]" style={{ background: "color-mix(in srgb, var(--bad) 13%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--bad) 34%, transparent)" }}>
            <div className="font-semibold">Une publication a échoué : les nouvelles données ne sont pas affichées.</div>
            <ul className="mt-1 list-disc pl-5 text-fg2">
              {edition.failures.slice(0, 2).map((f) => <li key={f.date}>Briefing du {f.date} refusé : {f.errors[0]}{f.errors.length > 1 ? ` (+ ${f.errors.length - 1})` : ""}</li>)}
              {edition.loaded?.rejectedUpdates.slice(0, 2).map((u) => <li key={u.name}>Actualisation {u.name} refusée : {u.errors[0]}</li>)}
            </ul>
            <Link href="/admin" className="mt-1.5 inline-block font-medium underline underline-offset-2">Voir et corriger dans Publication</Link>
          </div>
        ) : edition.loaded?.removed.length ? (
          <p className="mt-3 text-[13px] text-fg3">{edition.loaded.removed.length} élément{edition.loaded.removed.length > 1 ? "s" : ""} mal rempli{edition.loaded.removed.length > 1 ? "s" : ""} non affiché{edition.loaded.removed.length > 1 ? "s" : ""}. <Link href="/admin" className="font-medium underline underline-offset-2">Voir lesquels</Link></p>
        ) : null}
      </Card>
  );

  if (layout) {
    return (
      <div className="space-y-3 pt-1 xl:space-y-4" {...proof}>
        {hero}
        <div className="grid grid-flow-row-dense grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12 xl:gap-4">
          {layout.blocks.filter((b) => !b.hidden).map((b) => <Fragment key={b.id}>{blocks[b.id]}</Fragment>)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-1 xl:space-y-4" {...proof}>
      {hero}
      {/* D'abord ma journée, ensuite les nouvelles, puis les découvertes. */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12 xl:gap-4">
        {HOME_IDS.map((id) => <Fragment key={id}>{blocks[id]}</Fragment>)}
      </div>
    </div>
  );
}
