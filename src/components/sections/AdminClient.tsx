"use client";

import { CircleAlert, CircleCheck, FileJson, History, Info, PenLine, RotateCcw, ShieldCheck, UploadCloud } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Card, CardHeader, Chip, Empty } from "@/components/ui/Card";
import { qualityReport } from "@/lib/quality";
import type { Briefing } from "@/lib/schema/briefing";
import { formatDateTime, formatLongDate } from "@/lib/time";

/* ---------- Appels API (même origine, session du navigateur) ---------- */

type ApiResult = { ok: boolean; status: number; data: unknown };
type Feedback = { tone: "ok" | "info" | "bad"; title: string; details?: string[] };
type VersionInfo = { version: string; date: string; message: string };
type PublishOk = { ok: true; status: "created" | "updated" | "unchanged"; date: string; updatedAt: string; file: string; seen: { visible: boolean; reason: string | null } | null };

const MAX_CHARS = 2_000_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function call(url: string, method: "GET" | "POST" | "PATCH", body?: string): Promise<ApiResult> {
  try {
    const response = await fetch(url, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
      body,
    });
    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

/** Message d'échec lisible. N'est jamais appelé pour annoncer un succès. */
function failure(result: ApiResult, fallback: string): Feedback {
  const data = record(result.data);
  const details = strings(data?.details);
  if (result.status === 0) return { tone: "bad", title: "Le serveur n'a pas répondu. Vérifie ta connexion puis réessaie." };
  if (result.status === 401) return { tone: "bad", title: "Session expirée : reconnecte-toi puis réessaie.", details };
  if (result.status === 429) return { tone: "bad", title: "Trop de requêtes : patiente une minute avant de réessayer." };
  const message = typeof data?.error === "string" ? data.error : fallback;
  return { tone: "bad", title: `${message} (code ${result.status})`, details };
}

function publishOk(result: ApiResult): PublishOk | null {
  const data = record(result.data);
  if (!result.ok || !data || data.ok !== true) return null;
  if (data.status !== "created" && data.status !== "updated" && data.status !== "unchanged") return null;
  if (typeof data.date !== "string" || typeof data.updatedAt !== "string") return null;
  const proof = record(data.publication);
  const reason = record(proof?.controle)?.raison;
  const seen = proof ? { visible: proof.visible === true, reason: typeof reason === "string" ? reason : null } : null;
  return { ok: true, status: data.status, date: data.date, updatedAt: data.updatedAt, file: typeof data.file === "string" ? data.file : "", seen };
}

/** Ajoute au message ce qui a été constaté en ouvrant la page, sans jamais le déduire de l'enregistrement. */
function withProof(feedback: Feedback, { seen }: PublishOk): Feedback {
  if (!seen) return feedback;
  if (seen.visible) return { ...feedback, details: ["Contrôle fait : cette version s'affiche sur le site.", ...(feedback.details ?? [])] };
  return { ...feedback, tone: "info", details: [`Enregistrée, mais pas encore constatée à l'écran${seen.reason ? ` : ${seen.reason}` : ""}.`, ...(feedback.details ?? [])] };
}

function parseLocal(text: string): { ok: true; data: unknown } | { ok: false; error: string } {
  if (!text.trim()) return { ok: false, error: "Le contenu est vide." };
  if (text.length > MAX_CHARS) return { ok: false, error: "Le contenu dépasse 2 Mo, la limite acceptée par le serveur." };
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch (error) {
    return { ok: false, error: `JSON illisible : ${error instanceof Error ? error.message : "syntaxe invalide"}` };
  }
}

function editionLabel(date: string): string {
  return DATE_RE.test(date) ? formatLongDate(date) : date;
}

/* ---------- Briques d'interface ---------- */

const AREA = "block w-full resize-y rounded-[var(--radius-sm)] bg-fill p-3.5 font-mono text-[16px] leading-relaxed text-fg shadow-[inset_0_0_0_1px_var(--line)] outline-none placeholder:text-fg3 focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] md:text-[13px]";
const FIELD = "h-11 w-full min-w-0 rounded-[var(--radius-xs)] bg-fill px-3.5 text-[16px] text-fg shadow-[inset_0_0_0_1px_var(--line)] outline-none placeholder:text-fg3 focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] md:text-[15px]";
const PRIMARY = "pressable inline-flex h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 text-[15px] font-semibold text-white disabled:opacity-45";
const SECONDARY = "pressable inline-flex h-11 items-center justify-center gap-2 rounded-full bg-fill2 px-5 text-[15px] font-medium text-fg disabled:opacity-45";

const TONE_COLOR: Record<Feedback["tone"], string> = { ok: "var(--ok)", info: "var(--info)", bad: "var(--bad)" };

function Notice({ feedback }: { feedback: Feedback }) {
  const Icon = feedback.tone === "ok" ? CircleCheck : feedback.tone === "info" ? Info : CircleAlert;
  return (
    <div role={feedback.tone === "bad" ? "alert" : "status"} className="well px-4 py-3.5" style={{ boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${TONE_COLOR[feedback.tone]} 45%, transparent)` }}>
      <p className="flex items-start gap-2 text-[14.5px] font-semibold">
        <Icon size={17} className="mt-0.5 flex-none" style={{ color: TONE_COLOR[feedback.tone] }} aria-hidden />
        <span className="min-w-0 break-words">{feedback.title}</span>
      </p>
      {feedback.details?.length ? (
        <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto pl-[25px] text-[13.5px] text-fg2">
          {feedback.details.map((detail, i) => <li key={i} className="list-disc break-words">{detail}</li>)}
        </ul>
      ) : null}
    </div>
  );
}

/* ---------- Prévisualisation ---------- */

function Preview({ briefing }: { briefing: Briefing }) {
  const articles = [
    ...briefing.news.world.map((a) => ({ a, section: "Monde" })),
    ...briefing.news.france.map((a) => ({ a, section: "France" })),
    ...briefing.news.paris.map((a) => ({ a, section: "Paris" })),
    ...briefing.technology.articles.map((a) => ({ a, section: "Tech & IA" })),
    ...briefing.psg.news.map((a) => ({ a, section: "PSG" })),
  ];
  const lead = articles.find((x) => x.a.id === briefing.headlineArticleId) ?? articles.find((x) => x.a.importance === "lead") ?? articles[0] ?? null;
  const counts: Array<[string, number]> = [
    ["Planning", briefing.schedule.length],
    ["Mails", briefing.importantEmails.length],
    ["Monde", briefing.news.world.length],
    ["France", briefing.news.france.length],
    ["Paris", briefing.news.paris.length],
    ["Tech & IA", briefing.technology.articles.length],
    ["Alertes de sécurité", briefing.technology.securityAlerts.length],
    ["PSG, articles", briefing.psg.news.length],
    ["PSG, matchs", briefing.psg.matches.length],
    ["PSG, blessures", briefing.psg.injuries.length],
    ["Projets GitHub", briefing.github?.repositories.length ?? 0],
  ];
  const present: Array<[string, boolean]> = [
    ["Météo", Boolean(briefing.weather)],
    ["Transports", Boolean(briefing.transport)],
    ["Chabbat", Boolean(briefing.shabbat)],
    ["Motivation", Boolean(briefing.motivation)],
    ["Anecdote", Boolean(briefing.anecdote)],
  ];
  return (
    <section aria-label="Prévisualisation du briefing validé" className="well px-4 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="title text-[16px] first-letter:uppercase">{editionLabel(briefing.date)}</h3>
        <Chip color={briefing.status === "draft" ? "var(--warn)" : "var(--ok)"}>{briefing.status === "draft" ? "Brouillon" : "Publié"}</Chip>
        {briefing.demo ? <Chip color="var(--warn)">Données de démonstration</Chip> : null}
      </div>
      <p className="num mt-1 text-[12.5px] text-fg3">Mise à jour le {formatDateTime(briefing.updatedAt)} · schéma {briefing.schemaVersion}</p>

      <dl className="num mt-3.5 grid grid-cols-2 gap-x-5 gap-y-1.5 text-[13.5px] sm:grid-cols-3">
        {counts.map(([label, n]) => (
          <div key={label} className="flex items-baseline justify-between gap-2">
            <dt className={`min-w-0 truncate ${n ? "text-fg2" : "text-fg3"}`}>{label}</dt>
            <dd className={`flex-none font-semibold ${n ? "" : "text-fg3"}`}>{n}</dd>
          </div>
        ))}
      </dl>
      {(() => {
        const issues = qualityReport(briefing);
        if (!issues.length) return <p className="mt-3 text-[13px] text-ok">Contrôle de qualité : rien à signaler.</p>;
        return (
          <div className="mt-3.5">
            <h4 className="text-[13.5px] font-semibold">Contrôle de qualité ({issues.length})</h4>
            <p className="text-[12.5px] text-fg3">Le briefing est valide ; ces points le rendent plus pauvre à l'écran.</p>
            <ul className="mt-1.5 space-y-1 text-[13px]">
              {issues.map((q, i) => (
                <li key={i} className="flex gap-2"><span className="dot mt-[7px] !size-[6px]" style={{ color: q.level === "warning" ? "var(--warn)" : "var(--fg-3)" }} /><span><span className="font-medium">{q.section}</span> : {q.message}</span></li>
              ))}
            </ul>
          </div>
        );
      })()}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {present.map(([label, yes]) => <Chip key={label} color={yes ? "var(--ok)" : "var(--fg-3)"}>{label} : {yes ? "présent" : "absent"}</Chip>)}
      </div>

      <div className="mt-4 border-t border-line pt-3.5">
        <div className="label">À la une</div>
        {lead ? (
          <>
            <p className="editorial mt-1 text-[19px]">{lead.a.title}</p>
            <p className="mt-1 text-[13.5px] text-fg2">{lead.a.summary}</p>
          </>
        ) : (
          <p className="mt-1 text-[13.5px] text-fg3">Aucun article dans ce briefing.</p>
        )}
      </div>
      {articles.length > 1 ? (
        <div className="mt-3.5">
          <div className="label">Premiers titres</div>
          <ul className="mt-1.5 space-y-1.5 text-[14px]">
            {articles.filter((x) => x !== lead).slice(0, 6).map((x) => (
              <li key={`${x.section}-${x.a.id}`} className="flex items-baseline gap-2">
                <span className="w-[74px] flex-none truncate text-[12.5px] text-fg3">{x.section}</span>
                <span className="min-w-0">{x.a.title}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/* ---------- 1. Import manuel ---------- */

type Validation = { state: "idle" } | { state: "invalid"; feedback: Feedback } | { state: "valid"; text: string; briefing: Briefing };

function ImportPanel({ onPublished }: { onPublished: (date: string) => void }) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<"validate" | "publish" | null>(null);
  const [validation, setValidation] = useState<Validation>({ state: "idle" });
  const [published, setPublished] = useState<Feedback | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const areaId = useId();

  const validated = validation.state === "valid" && validation.text === text ? validation : null;
  const stale = validation.state === "valid" && validation.text !== text;

  async function readFile(file: File | undefined) {
    if (!file) return;
    setPublished(null);
    if (!/\.json$/i.test(file.name) && file.type !== "application/json") {
      setValidation({ state: "invalid", feedback: { tone: "bad", title: "Seuls les fichiers .json sont acceptés." } });
      return;
    }
    if (file.size > MAX_CHARS) {
      setValidation({ state: "invalid", feedback: { tone: "bad", title: "Ce fichier dépasse 2 Mo, la limite acceptée par le serveur." } });
      return;
    }
    try {
      setText(await file.text());
      setFileName(file.name);
      setValidation({ state: "idle" });
    } catch {
      setValidation({ state: "invalid", feedback: { tone: "bad", title: "Impossible de lire ce fichier." } });
    }
  }

  async function validate() {
    setPublished(null);
    const local = parseLocal(text);
    if (!local.ok) {
      setValidation({ state: "invalid", feedback: { tone: "bad", title: local.error } });
      return;
    }
    const sent = text;
    setBusy("validate");
    const result = await call("/api/v1/validate", "POST", sent);
    setBusy(null);
    const data = record(result.data);
    const briefing = record(data?.briefing);
    if (result.ok && data?.valid === true && briefing) {
      setValidation({ state: "valid", text: sent, briefing: briefing as unknown as Briefing });
    } else if (result.ok && data?.valid === false) {
      const errors = strings(data.errors);
      setValidation({ state: "invalid", feedback: { tone: "bad", title: `Briefing refusé : ${errors.length > 1 ? `${errors.length} erreurs` : "une erreur"} à corriger`, details: errors } });
    } else {
      setValidation({ state: "invalid", feedback: failure(result, "Validation impossible") });
    }
  }

  async function publish() {
    if (!validated) return;
    setBusy("publish");
    setPublished(null);
    const result = await call("/api/v1/briefings", "POST", validated.text);
    setBusy(null);
    const done = publishOk(result);
    if (!done) {
      setPublished(failure(result, "Publication refusée"));
      return;
    }
    const label = editionLabel(done.date);
    setPublished(withProof(
      done.status === "created"
        ? { tone: "ok", title: `Édition du ${label} créée.`, details: done.file ? [`Fichier écrit : ${done.file}`] : undefined }
        : done.status === "updated"
          ? { tone: "ok", title: `Édition du ${label} mise à jour.`, details: ["La version précédente reste disponible dans l'historique.", ...(done.file ? [`Fichier écrit : ${done.file}`] : [])] }
          : { tone: "info", title: `Aucun changement : ce contenu est déjà celui de l'édition du ${label}.`, details: ["Rien n'a été écrit et aucune nouvelle version n'a été créée."] },
      done,
    ));
    onPublished(done.date);
  }

  return (
    <Card className="pb-5" label="Import manuel">
      <CardHeader icon={<UploadCloud size={17} />} title="Import manuel" />
      <p className="px-5 pt-1 text-[13px] text-fg3">Dépose le fichier d'un briefing complet ou colle son contenu, valide-le, vérifie l'aperçu, puis publie.</p>

      <div className="space-y-3.5 px-4 pt-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void readFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-col items-center gap-2.5 rounded-[var(--radius-sm)] border border-dashed px-4 py-5 text-center transition-colors ${dragging ? "border-accent bg-fill2" : "border-line bg-fill"}`}
        >
          <FileJson size={24} className="text-fg3" aria-hidden />
          <p className="text-[14px] text-fg2">{fileName ? <>Fichier chargé : <strong className="break-all font-semibold text-fg">{fileName}</strong></> : "Glisse un fichier .json ici"}</p>
          <button type="button" onClick={() => fileRef.current?.click()} className={`${SECONDARY} !h-10 !px-4 !text-[14px]`}>Choisir un fichier</button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choisir un fichier de briefing au format JSON"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              void readFile(file);
            }}
          />
        </div>

        <div>
          <label htmlFor={areaId} className="label mb-1.5 flex items-center gap-1.5"><PenLine size={13} aria-hidden />Contenu du briefing, modifiable avant validation</label>
          <textarea
            id={areaId}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setPublished(null);
            }}
            rows={12}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder={'{ "schemaVersion": "1.0", "date": "AAAA-MM-JJ", … }'}
            className={AREA}
          />
          <p className="num mt-1 px-1 text-[12.5px] text-fg3">{text.length.toLocaleString("fr-FR")} caractères sur 2 000 000 au plus</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={validate} disabled={busy !== null || !text.trim()} className={validated ? SECONDARY : PRIMARY}>
            <ShieldCheck size={16} aria-hidden />{busy === "validate" ? "Validation en cours" : validated ? "Revalider" : "Valider"}
          </button>
          <button type="button" onClick={publish} disabled={busy !== null || !validated} className={validated ? PRIMARY : SECONDARY}>
            <UploadCloud size={16} aria-hidden />{busy === "publish" ? "Publication en cours" : "Publier"}
          </button>
          {text ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                setText("");
                setFileName(null);
                setValidation({ state: "idle" });
                setPublished(null);
              }}
              className={`${SECONDARY} !bg-transparent !px-3 text-fg2`}
            >
              Effacer
            </button>
          ) : null}
        </div>
        {!validated && !stale && validation.state === "idle" ? <p className="px-1 text-[12.5px] text-fg3">La publication n'est possible qu'après une validation réussie du contenu affiché.</p> : null}

        {stale ? <Notice feedback={{ tone: "info", title: "Le contenu a été modifié depuis la dernière validation : revalide-le avant de publier." }} /> : null}
        {validation.state === "invalid" ? (
          <>
            <Notice feedback={validation.feedback} />
            <p className="px-1 text-[12.5px] text-fg3">Corrige le contenu directement dans la zone de texte ci-dessus, puis relance la validation.</p>
          </>
        ) : null}
        {validated ? (
          <>
            <Notice feedback={{ tone: "ok", title: "Briefing valide. Rien n'est encore publié." }} />
            <Preview briefing={validated.briefing} />
          </>
        ) : null}
        {published ? <Notice feedback={published} /> : null}
      </div>
    </Card>
  );
}

/* ---------- 2. Actualisation partielle ---------- */

function PatchPanel({ defaultDate, today }: { defaultDate: string; today: string }) {
  const [date, setDate] = useState(defaultDate);
  const [fragment, setFragment] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const ids = useId();

  async function send() {
    setFeedback(null);
    if (!DATE_RE.test(date)) {
      setFeedback({ tone: "bad", title: "Choisis la date de l'édition à actualiser." });
      return;
    }
    const local = parseLocal(fragment);
    if (!local.ok) {
      setFeedback({ tone: "bad", title: local.error });
      return;
    }
    const patch = record(local.data);
    if (!patch) {
      setFeedback({ tone: "bad", title: "Le fragment doit être un objet JSON contenant les rubriques à modifier.", details: ['Exemple : { "transport": { … } }'] });
      return;
    }
    const body = note.trim() ? { ...patch, _note: note.trim().slice(0, 300) } : patch;
    setBusy(true);
    const result = await call(`/api/v1/briefings/${encodeURIComponent(date)}`, "PATCH", JSON.stringify(body));
    setBusy(false);
    const done = publishOk(result);
    if (!done) {
      setFeedback(failure(result, "Actualisation refusée"));
      return;
    }
    const label = editionLabel(done.date);
    setFeedback(withProof(
      done.status === "unchanged"
        ? { tone: "info", title: `Aucun changement : cette actualisation a déjà été appliquée à l'édition du ${label}.` }
        : { tone: "ok", title: `Actualisation appliquée à l'édition du ${label}.`, details: ["Les autres rubriques n'ont pas été touchées.", ...(done.file ? [`Fichier écrit : ${done.file}`] : [])] },
      done,
    ));
  }

  return (
    <Card className="pb-5" index={1} label="Actualisation partielle">
      <CardHeader icon={<PenLine size={17} />} title="Actualisation partielle" />
      <p className="px-5 pt-1 text-[13px] text-fg3">Modifie seulement certaines rubriques d'une édition déjà publiée. Le fragment est fusionné puis validé par le serveur avant d'être enregistré.</p>
      <div className="space-y-3.5 px-4 pt-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
          <div className="min-w-0">
            <label htmlFor={`${ids}-date`} className="label mb-1.5 block">Édition</label>
            <input id={`${ids}-date`} type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={FIELD} />
          </div>
          <div className="min-w-0">
            <label htmlFor={`${ids}-note`} className="label mb-1.5 block">Motif, facultatif</label>
            <input id={`${ids}-note`} type="text" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Par exemple : reprise du trafic sur la ligne 8" className={FIELD} />
          </div>
        </div>
        <div>
          <label htmlFor={`${ids}-fragment`} className="label mb-1.5 block">Fragment JSON</label>
          <textarea id={`${ids}-fragment`} value={fragment} onChange={(e) => setFragment(e.target.value)} rows={7} spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder={'{ "transport": { "line": "8", "status": "normal", "checkedAt": "…" } }'} className={AREA} />
        </div>
        <button type="button" onClick={send} disabled={busy || !fragment.trim()} className={PRIMARY}>{busy ? "Envoi en cours" : "Appliquer l'actualisation"}</button>
        {feedback ? <Notice feedback={feedback} /> : null}
      </div>
    </Card>
  );
}

/* ---------- 3. Historique et restauration ---------- */

function HistoryPanel({ editions }: { editions: string[] }) {
  const [chosen, setDate] = useState("");
  const date = chosen && editions.includes(chosen) ? chosen : (editions[0] ?? "");
  const [loadedDate, setLoadedDate] = useState<string | null>(null);
  const [versions, setVersions] = useState<VersionInfo[]>([]);
  const [busy, setBusy] = useState<"load" | "restore" | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const selectId = useId();

  async function load(target: string, keepFeedback = false): Promise<void> {
    if (!target) return;
    setBusy("load");
    setConfirming(null);
    if (!keepFeedback) setFeedback(null);
    const result = await call(`/api/v1/briefings/${encodeURIComponent(target)}/history`, "GET");
    setBusy(null);
    const data = record(result.data);
    if (!result.ok || !data || !Array.isArray(data.versions)) {
      setLoadedDate(null);
      setVersions([]);
      setFeedback(failure(result, "Historique indisponible"));
      return;
    }
    const list: VersionInfo[] = [];
    for (const item of data.versions) {
      const v = record(item);
      if (v && typeof v.version === "string") list.push({ version: v.version, date: typeof v.date === "string" ? v.date : "", message: typeof v.message === "string" ? v.message : "" });
    }
    setVersions(list);
    setLoadedDate(target);
  }

  async function restore(version: string) {
    if (!loadedDate) return;
    setBusy("restore");
    setFeedback(null);
    const result = await call(`/api/v1/briefings/${encodeURIComponent(loadedDate)}/history`, "POST", JSON.stringify({ version }));
    setBusy(null);
    setConfirming(null);
    const done = publishOk(result);
    if (!done) {
      setFeedback(failure(result, "Restauration refusée"));
      return;
    }
    setFeedback({ tone: "ok", title: `Version restaurée : elle est désormais l'édition du ${editionLabel(done.date)}.`, details: ["La version remplacée reste disponible dans l'historique."] });
    await load(loadedDate, true);
  }

  return (
    <Card className="pb-5" index={2} label="Historique et restauration">
      <CardHeader icon={<History size={17} />} title="Historique et restauration" />
      <p className="px-5 pt-1 text-[13px] text-fg3">Retrouve les versions successives d'une édition et reviens à l'une d'elles en cas d'erreur de publication.</p>
      {editions.length === 0 ? (
        <Empty icon={<History size={26} />} title="Aucune édition publiée">L'historique sera disponible après la première publication.</Empty>
      ) : (
        <div className="space-y-3.5 px-4 pt-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="min-w-0">
              <label htmlFor={selectId} className="label mb-1.5 block">Édition</label>
              <select id={selectId} value={date} onChange={(e) => setDate(e.target.value)} className={FIELD}>
                {editions.map((d) => <option key={d} value={d}>{editionLabel(d)}</option>)}
              </select>
            </div>
            <button type="button" onClick={() => void load(date)} disabled={busy !== null || !date} className={SECONDARY}>{busy === "load" ? "Chargement" : "Charger l'historique"}</button>
          </div>

          {feedback ? <Notice feedback={feedback} /> : null}

          {loadedDate ? (
            versions.length === 0 ? (
              <p className="well px-4 py-3.5 text-[14px] text-fg2">Aucune version antérieure n'est enregistrée pour l'édition du {editionLabel(loadedDate)}.</p>
            ) : (
              <div>
                <p className="num mb-2 px-1 text-[13px] text-fg3">{versions.length} {versions.length > 1 ? "versions" : "version"} pour l'édition du {editionLabel(loadedDate)}</p>
                <ul className="space-y-2">
                  {versions.map((v) => (
                    <li key={v.version} className="well px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                        <div className="min-w-0 flex-1 basis-[220px]">
                          <p className="num text-[14.5px] font-semibold">{v.date ? formatDateTime(v.date) : "Date inconnue"}</p>
                          {v.message ? <p className="mt-0.5 break-words text-[13px] text-fg2">{v.message}</p> : null}
                          <p className="mt-0.5 truncate font-mono text-[11.5px] text-fg3" title={v.version}>{v.version.slice(0, 40)}</p>
                        </div>
                        {confirming === v.version ? (
                          <div className="flex flex-none flex-wrap items-center gap-2">
                            <button type="button" onClick={() => void restore(v.version)} disabled={busy !== null} className={`${PRIMARY} !h-10 !bg-warn !px-4 !text-[14px] !text-black`}>{busy === "restore" ? "Restauration" : "Confirmer la restauration"}</button>
                            <button type="button" onClick={() => setConfirming(null)} disabled={busy !== null} className={`${SECONDARY} !h-10 !px-4 !text-[14px]`}>Annuler</button>
                          </div>
                        ) : (
                          <button type="button" onClick={() => setConfirming(v.version)} disabled={busy !== null} className={`${SECONDARY} !h-10 flex-none !px-4 !text-[14px]`}><RotateCcw size={14} aria-hidden />Restaurer</button>
                        )}
                      </div>
                      {confirming === v.version ? <p role="alert" className="mt-2 text-[13px] text-warn">Cette version remplacera l'édition actuellement en ligne, et les actualisations partielles antérieures ne s'appliqueront plus.</p> : null}
                    </li>
                  ))}
                </ul>
              </div>
            )
          ) : null}
        </div>
      )}
    </Card>
  );
}

/* ---------- Page ---------- */

export function AdminClient({ editions, today, storeLabel }: { editions: string[]; today: string; storeLabel: string }) {
  // Une publication réussie peut créer une édition : elle doit apparaître dans l'historique sans recharger la page.
  const [extra, setExtra] = useState<string[]>([]);
  const all = [...new Set([...extra, ...editions])].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 px-2 text-[13px] text-fg3">
        <ShieldCheck size={15} className="mt-0.5 flex-none" aria-hidden />
        <span>Accès de secours réservé au propriétaire. Stockage utilisé : {storeLabel}. Le contenu est toujours revalidé par le serveur, et tout ce qui ressemble à un secret est refusé.</span>
      </p>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <ImportPanel onPublished={(date) => setExtra((list) => (list.includes(date) || !DATE_RE.test(date) ? list : [date, ...list]))} />
        <div className="space-y-4">
          <PatchPanel defaultDate={all[0] ?? today} today={today} />
          <HistoryPanel editions={all} />
        </div>
      </div>
    </div>
  );
}
