"use client";

import Link from "next/link";
import { Bell, ChevronRight, CircleCheck, Database, GraduationCap, Info, LogOut, Monitor, Palette, Plug, Smartphone, UploadCloud } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { AppearancePanel } from "@/components/glass/AppearancePanel";
import { Card, CardHeader, Chip } from "@/components/ui/Card";

export type SettingsInfo = {
  storeKind: "fs" | "github";
  /** null si le stockage n'a pas répondu. */
  editionCount: number | null;
  latestEdition: string | null;
  storeError: string | null;
  /** 0 = conservation illimitée. */
  retentionDays: number;
  schemaVersion: string;
};

const STORE_LABEL: Record<SettingsInfo["storeKind"], { name: string; hint: string }> = {
  github: { name: "Dépôt GitHub privé", hint: "Chaque publication crée une version dans le dépôt : l'historique complet est conservé." },
  fs: { name: "Fichiers locaux", hint: "Les briefings sont lus et écrits dans le dossier de données de cette machine." },
};

function subscribeStandalone(callback: () => void): () => void {
  const query = window.matchMedia("(display-mode: standalone)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="mt-2.5 space-y-2">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-3 text-[14px] text-fg2">
          <span className="num grid size-6 flex-none place-items-center rounded-full bg-fill2 text-[12.5px] font-semibold text-fg">{i + 1}</span>
          <span className="min-w-0 pt-px">{item}</span>
        </li>
      ))}
    </ol>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="flex-none text-[14px] text-fg2">{label}</dt>
      <dd className="num min-w-0 text-right text-[14px] font-medium">{children}</dd>
    </div>
  );
}

export function SettingsClient({ info }: { info: SettingsInfo }) {
  const installed = useSyncExternalStore(subscribeStandalone, isStandalone, () => false);
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const store = STORE_LABEL[info.storeKind];

  async function logout() {
    setLeaving(true);
    setLogoutError(null);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      // Rechargement complet voulu : il vide le cache de navigation, qui contient des pages privées.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    } catch {
      setLeaving(false);
      setLogoutError("La déconnexion n'a pas abouti. Vérifie ta connexion puis réessaie.");
    }
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <Card className="pb-5" label="Apparence">
        <CardHeader icon={<Palette size={17} />} title="Apparence" />
        <p className="px-5 pt-1 text-[13px] text-fg3">Thème, fond d'écran, couleurs et matière du verre. Ces réglages suivent sur tous tes appareils.</p>
        <div className="px-5 pt-5"><AppearancePanel /></div>
      </Card>

      <div className="space-y-4">
        <Card className="pb-5" index={1} label="Installation">
          <CardHeader icon={<Smartphone size={17} />} title="Installation">
            {installed ? <Chip color="var(--ok)"><CircleCheck size={12} aria-hidden />Installée sur cet appareil</Chip> : null}
          </CardHeader>
          <p className="px-5 pt-1 text-[13px] text-fg3">Installée, DAILY s'ouvre en plein écran depuis son icône, comme une application.</p>
          <div className="mt-4 space-y-3 px-4">
            <section className="well px-4 py-3.5">
              <h3 className="title flex items-center gap-2 text-[15px]"><Smartphone size={16} className="text-fg3" aria-hidden />Sur iPhone ou iPad</h3>
              <Steps
                items={[
                  <>Ouvre DAILY dans <strong className="font-semibold text-fg">Safari</strong>.</>,
                  <>Touche le bouton <strong className="font-semibold text-fg">Partager</strong> (le carré avec une flèche vers le haut).</>,
                  <>Fais défiler puis choisis <strong className="font-semibold text-fg">Sur l'écran d'accueil</strong>.</>,
                  <>Confirme avec <strong className="font-semibold text-fg">Ajouter</strong>. L'icône DAILY apparaît sur l'écran d'accueil.</>,
                ]}
              />
            </section>
            <section className="well px-4 py-3.5">
              <h3 className="title flex items-center gap-2 text-[15px]"><Monitor size={16} className="text-fg3" aria-hidden />Sur ordinateur</h3>
              <Steps
                items={[
                  <>Avec <strong className="font-semibold text-fg">Chrome</strong> ou <strong className="font-semibold text-fg">Edge</strong> : clique sur l'icône d'installation à droite de la barre d'adresse, ou ouvre le menu puis <strong className="font-semibold text-fg">Installer DAILY</strong>.</>,
                  <>Avec <strong className="font-semibold text-fg">Safari sur Mac</strong> : menu Fichier puis <strong className="font-semibold text-fg">Ajouter au Dock</strong>.</>,
                  <>DAILY s'ouvre ensuite dans sa propre fenêtre, sans barre d'adresse.</>,
                ]}
              />
            </section>
          </div>
        </Card>

        <Card className="pb-4" index={2} label="Notifications">
          <CardHeader icon={<Bell size={17} />} title="Notifications" />
          <p className="px-5 pt-1 text-[13px] text-fg3">Appareils, catégories, heures silencieuses, Chabbat et rappels.</p>
          <div className="mt-3 px-4">
            <Link href="/reglages/notifications" className="pressable hover-fill well flex items-center justify-between gap-3 px-4 py-3.5 text-[15px] font-medium">
              <span>Régler les notifications</span>
              <ChevronRight size={17} className="flex-none text-fg3" aria-hidden />
            </Link>
          </div>
        </Card>

        <Card className="pb-4" index={2} label="Intégrations">
          <CardHeader icon={<Plug size={17} />} title="Intégrations" />
          <p className="px-5 pt-1 text-[13px] text-fg3">Services externes reliés à DAILY, en lecture seule.</p>
          <div className="mt-3 px-4">
            <Link href="/reglages/integrations/myges" className="pressable hover-fill well flex items-center justify-between gap-3 px-4 py-3.5 text-[15px] font-medium">
              <span className="inline-flex items-center gap-2"><GraduationCap size={16} className="text-fg3" aria-hidden />MyGES : cours, notes et absences</span>
              <ChevronRight size={17} className="flex-none text-fg3" aria-hidden />
            </Link>
            <Link href="/reglages/integrations" className="pressable hover-fill well mt-2 flex items-center justify-between gap-3 px-4 py-3.5 text-[15px] font-medium">
              <span className="inline-flex items-center gap-2"><Plug size={16} className="text-fg3" aria-hidden />État des services : diagnostic et synchronisation</span>
              <ChevronRight size={17} className="flex-none text-fg3" aria-hidden />
            </Link>
          </div>
        </Card>

        <Card className="pb-4" index={2} label="Publication">
          <CardHeader icon={<UploadCloud size={17} />} title="Publication" />
          <p className="px-5 pt-1 text-[13px] text-fg3">Les briefings sont publiés automatiquement. L'administration sert d'accès de secours pour importer, corriger ou restaurer une édition à la main.</p>
          <div className="mt-3 px-4">
            <div className="well px-4 py-1">
              <dl className="divide-y divide-line">
                <Row label="Stockage"><span className="inline-flex items-center gap-1.5"><Database size={14} className="text-fg3" aria-hidden />{store.name}</span></Row>
                <Row label="Éditions disponibles">{info.editionCount === null ? <span className="text-bad">Indisponible</span> : info.editionCount}</Row>
                {info.latestEdition ? <Row label="Dernière édition"><span className="inline-block first-letter:uppercase">{info.latestEdition}</span></Row> : null}
                <Row label="Conservation">{info.retentionDays ? `${info.retentionDays} jours` : "Illimitée"}</Row>
              </dl>
            </div>
            <p className="mt-2 px-1 text-[12.5px] text-fg3">{store.hint}</p>
            {info.storeError ? <p role="alert" className="mt-2 px-1 text-[13px] text-bad">{info.storeError}</p> : null}
            <Link href="/admin" className="pressable hover-fill well mt-3 flex items-center justify-between gap-3 px-4 py-3.5 text-[15px] font-medium">
              <span>Ouvrir l'administration</span>
              <ChevronRight size={17} className="flex-none text-fg3" aria-hidden />
            </Link>
          </div>
        </Card>

        <Card className="pb-5" index={3} label="Session">
          <CardHeader icon={<LogOut size={17} />} title="Session" />
          <p className="px-5 pt-1 text-[13px] text-fg3">Tu es connecté sur cet appareil. Se déconnecter ferme la session ici, sans toucher à tes autres appareils.</p>
          <div className="px-4 pt-3.5">
            <button type="button" onClick={logout} disabled={leaving} className="pressable well inline-flex h-12 w-full items-center justify-center gap-2 text-[15px] font-semibold text-bad disabled:opacity-60">
              <LogOut size={16} aria-hidden />{leaving ? "Déconnexion en cours" : "Se déconnecter"}
            </button>
            {logoutError ? <p role="alert" className="mt-2 px-1 text-[13px] text-bad">{logoutError}</p> : null}
          </div>
        </Card>

        <Card className="pb-4" index={4} label="À propos">
          <CardHeader icon={<Info size={17} />} title="À propos" />
          <div className="mt-2 px-4">
            <div className="well px-4 py-1">
              <dl className="divide-y divide-line">
                <Row label="Application">DAILY, journal numérique personnel</Row>
                <Row label="Version du schéma de briefing">{info.schemaVersion}</Row>
              </dl>
            </div>
            <p className="mt-2 px-1 text-[12.5px] text-fg3">Site privé : aucune page n'est indexée par les moteurs de recherche et rien n'est accessible sans connexion.</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
