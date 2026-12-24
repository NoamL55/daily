import Link from "next/link";
import { ChevronDown, Inbox, MailCheck, MailX, ShieldCheck } from "lucide-react";
import { EMAIL_STATE, EmailItem, sortEmails } from "@/components/sections/Emails";
import { Card, CardHeader, Chip, Empty, PageTitle } from "@/components/ui/Card";
import { DataStateBadge } from "@/components/ui/DataStateBadge";
import { emailsCheck } from "@/lib/data-state";
import { withEdition } from "@/lib/nav";
import { pageEdition, type PageSearch } from "@/lib/page";
import type { Email } from "@/lib/schema/briefing";
import { formatLongDate } from "@/lib/time";

export const metadata = { title: "Mails" };

type State = Email["state"];
const STATES = Object.keys(EMAIL_STATE) as State[];

export default async function Page({ searchParams }: { searchParams: PageSearch }) {
  const { briefing, archiveDate, params } = await pageEdition(searchParams);
  const raw = typeof params.etat === "string" ? params.etat : null;
  const filter = raw && (STATES as string[]).includes(raw) ? (raw as State) : null;
  const link = (state: State | null) => withEdition(state ? `/mails?etat=${state}` : "/mails", archiveDate);

  if (!briefing) {
    return (
      <div data-tone="mails">
        <PageTitle title="Mails" subtitle="Les messages importants repérés par le briefing" tone="mails" />
        <Card tone="mails">
          <Empty icon={<MailX size={26} />} title="Aucun briefing publié">
            {archiveDate ? "Aucune édition n'existe pour cette date." : "La sélection de mails apparaîtra ici dès la publication du briefing."}
          </Empty>
        </Card>
      </div>
    );
  }

  const emails = sortEmails(briefing.importantEmails);
  // « Aucun mail » n'est affirmé que si le briefing date une vérification réelle de la boîte.
  const check = emailsCheck(briefing);
  const counts = Object.fromEntries(STATES.map((s) => [s, emails.filter((e) => e.state === s).length])) as Record<State, number>;
  const toHandle = counts.urgent + counts.action;
  const open = emails.filter((e) => e.state !== "resolved" && (!filter || e.state === filter));
  const resolved = emails.filter((e) => e.state === "resolved");
  const showOpen = filter !== "resolved";
  // Mail ouvert depuis le résumé du briefing (/mails?id=…#mail-…) : mis en évidence, et la section des résolus se déplie s'il y est.
  const selectedId = typeof params.id === "string" && emails.some((e) => e.id === params.id) ? params.id : null;
  const selectedResolved = selectedId ? resolved.some((e) => e.id === selectedId) : false;

  return (
    <div data-tone="mails">
      <PageTitle title="Mails" subtitle={`Messages importants du ${formatLongDate(briefing.date)}`} tone="mails">
        {archiveDate ? <Chip color="var(--warn)">Édition archivée</Chip> : null}
        <DataStateBadge state={check.state} checkedAt={check.checkedAt} />
      </PageTitle>

      <div className="grid gap-3 xl:grid-cols-12">
        <Card tone="mails" tinted className="xl:col-span-4" index={0}>
          <div className="flex h-full flex-col p-5">
            <div className="text-[13px] text-fg2">À traiter</div>
            <div className="display num mt-1 text-[76px]" style={{ color: toHandle ? undefined : "var(--fg-2)" }}>{toHandle}</div>
            <p className="text-[14px] text-fg2">
              {emails.length === 0
                ? check.verified
                  ? "Aucun mail important lors de la dernière vérification."
                  : "Boîte mail non vérifiée : le briefing ne dit pas qu'elle a été consultée."
                : toHandle
                  ? `${counts.urgent} urgent${counts.urgent > 1 ? "s" : ""} et ${counts.action} avec une action à mener, sur ${emails.length} message${emails.length > 1 ? "s" : ""}.`
                  : `Rien d'urgent parmi ${emails.length} message${emails.length > 1 ? "s" : ""}.`}
            </p>
            <p className="mt-auto flex items-start gap-2 pt-5 text-[12.5px] text-fg3">
              <ShieldCheck size={15} className="mt-px flex-none" aria-hidden />
              DAILY ne lit pas Gmail, n&apos;envoie et ne supprime rien : cette liste vient uniquement du briefing publié.
            </p>
          </div>
        </Card>

        <Card tone="mails" className="xl:col-span-8" index={1} label="Filtrer par état">
          <CardHeader title="Par état" meta={filter ? <Link href={link(null)} className="pressable rounded-full bg-fill2 px-3 py-1 text-[12.5px] font-medium text-fg">Tout afficher</Link> : undefined} />
          <nav aria-label="Filtrer les mails par état" className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3 md:p-5 lg:grid-cols-5">
            {STATES.map((state) => {
              const meta = EMAIL_STATE[state];
              const selected = filter === state;
              return (
                <Link
                  key={state}
                  href={link(selected ? null : state)}
                  aria-current={selected ? "true" : undefined}
                  className={`well pressable hover-fill block min-w-0 px-3.5 py-3 ${state === "urgent" ? "col-span-2 sm:col-span-1" : ""}`}
                  style={selected ? { background: `color-mix(in srgb, ${meta.color} 20%, transparent)`, boxShadow: `inset 0 0 0 1.5px color-mix(in srgb, ${meta.color} 65%, transparent)` } : undefined}
                >
                  <span className="flex items-center gap-1.5 text-[12.5px] text-fg2"><span className="dot !size-[7px]" style={{ color: meta.color }} /><span className="min-w-0 break-words">{meta.label}</span></span>
                  <span className={`num mt-1 block text-[30px] font-semibold tracking-tight ${counts[state] ? "" : "text-fg3"}`}>{counts[state]}</span>
                </Link>
              );
            })}
          </nav>
        </Card>

        {showOpen ? (
          <Card tone="mails" className="xl:col-span-12" index={2}>
            <CardHeader icon={<Inbox size={17} />} title={filter ? EMAIL_STATE[filter].label : "En cours"} meta={<span className="num">{open.length}</span>} />
            <div className="p-4 md:p-5">
              {open.length ? (
                <div className="grid items-start gap-2.5 lg:grid-cols-2">
                  {open.map((email) => <EmailItem key={email.id} email={email} selected={email.id === selectedId} />)}
                </div>
              ) : (
                <Empty icon={<MailCheck size={26} />} title={filter ? "Aucun mail dans cet état" : emails.length ? "Tout est réglé" : check.verified ? "Aucun mail important" : "Mails non vérifiés"}>
                  {filter ? "Le briefing ne contient aucun message correspondant à ce filtre." : emails.length ? "Tous les messages du briefing sont résolus." : check.verified ? "La boîte a été vérifiée et ne contient aucun message à suivre." : "Aucune vérification de la boîte mail n'est datée dans ce briefing : l'absence de mail n'est pas confirmée."}
                </Empty>
              )}
            </div>
          </Card>
        ) : null}

        {resolved.length && (!filter || filter === "resolved") ? (
          <details className="glass materialize group xl:col-span-12" data-tone="mails" open={filter === "resolved" || selectedResolved}>
            <summary className="pressable flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2"><MailCheck size={17} style={{ color: "var(--ok)" }} aria-hidden /><span className="title text-[15px]">Résolus</span><span className="num text-[13px] text-fg3">{resolved.length}</span></span>
              <ChevronDown size={18} className="text-fg3 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="grid items-start gap-2.5 px-4 pb-4 md:px-5 md:pb-5 lg:grid-cols-2">
              {resolved.map((email) => <EmailItem key={email.id} email={email} selected={email.id === selectedId} />)}
            </div>
          </details>
        ) : null}
      </div>
    </div>
  );
}
