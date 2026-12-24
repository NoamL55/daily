import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LogoMark } from "@/components/glass/Logo";
import { SESSION_COOKIE, authConfigured, verifySessionToken } from "@/lib/auth/session";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connexion" };

/** Seule suite admise après la connexion : l'autorisation du connecteur. Toute autre valeur ramène à l'accueil. */
const nextOf = (value: string | string[] | undefined) => (typeof value === "string" && /^\/oauth\/authorize\?[^\\\s]*$/.test(value) ? value : "/");

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = nextOf((await searchParams).suite);
  if (await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value)) redirect(next);
  return (
    <main className="grid min-h-dvh place-items-center px-4 pb-[calc(24px+var(--safe-bottom))] pt-[calc(24px+var(--safe-top))]">
      <div className="glass materialize w-full max-w-[400px] p-7 text-center">
        <div className="mx-auto mb-4 w-fit drop-shadow-[0_12px_30px_rgb(59_130_255/0.45)]"><LogoMark size={76} /></div>
        <h1 className="display text-[34px] tracking-[0.1em]">DAILY</h1>
        <p className="mt-1 text-fg2">Ton journal du jour, rien que pour toi.</p>
        {authConfigured() ? <LoginForm next={next} /> : <p role="alert" className="well mt-6 px-4 py-3 text-left text-[14px] text-warn">La connexion n'est pas encore configurée sur ce déploiement. Renseigne DAILY_PASSWORD_HASH et DAILY_SESSION_SECRET (voir DEPLOYMENT.md).</p>}
      </div>
    </main>
  );
}
