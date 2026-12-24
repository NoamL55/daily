import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LogoMark } from "@/components/glass/Logo";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";
import { isDesktopRedirect } from "@/lib/oauth/clients";
import { checkAuthorize, SCOPES } from "@/lib/oauth/server";
import { publicOrigin } from "@/lib/public-origin";
import { ConsentForm } from "./ConsentForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Autoriser ChatGPT" };

/** Le propriétaire, connecté à DAILY, accepte ou refuse la connexion demandée par ChatGPT. */
export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = Object.fromEntries(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const check = await checkAuthorize(raw, publicOrigin());
  if (check.ok && !(await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value))) redirect(`/login?suite=${encodeURIComponent(`/oauth/authorize?${new URLSearchParams(raw)}`)}`);
  return (
    <main className="grid min-h-dvh place-items-center px-4 pb-[calc(24px+var(--safe-bottom))] pt-[calc(24px+var(--safe-top))]">
      <div className="glass materialize w-full max-w-[440px] p-7">
        <div className="mx-auto mb-4 w-fit"><LogoMark size={60} /></div>
        {check.ok ? (
          <>
            <h1 className="title text-center text-[24px]">Autoriser ChatGPT à publier dans DAILY ?</h1>
            <ul className="well mt-5 list-disc space-y-1.5 py-3.5 pl-8 pr-4 text-[14.5px]">
              {check.request.scopes.map((s) => <li key={s}>{SCOPES[s]}</li>)}
            </ul>
            <p className="mt-3 text-[13.5px] text-fg2">Il ne verra ni ton agenda, ni tes notes, ni tes trajets, et ne pourra rien effacer : chaque version reste dans l&apos;historique. Cette connexion ne coupe pas celle de l&apos;autre ChatGPT (cloud ou ordinateur). Tu peux couper chaque accès dans Réglages, Administration.</p>
            {isDesktopRedirect(check.request.redirectUri) ? <p className="well mt-3 px-4 py-3 text-[13.5px]">Demande faite par une application de <strong>cet ordinateur</strong>. Accepte seulement si tu viens de cliquer sur la connexion dans l&apos;application ChatGPT.</p> : null}
            <ConsentForm params={raw} />
          </>
        ) : (
          <>
            <h1 className="title text-center text-[24px]">Demande refusée</h1>
            <p role="alert" className="mt-3 text-center text-[15px] text-fg2">{check.error} Relance la connexion depuis ChatGPT.</p>
          </>
        )}
      </div>
    </main>
  );
}
