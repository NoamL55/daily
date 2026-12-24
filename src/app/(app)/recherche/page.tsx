import type { Metadata } from "next";
import Link from "next/link";
import { CircleAlert, Search, SearchX } from "lucide-react";
import { Card, Chip, Empty, PageTitle } from "@/components/ui/Card";
import { requireSession } from "@/lib/auth/guard";
import type { PageSearch } from "@/lib/page";
import { SEARCH_SECTIONS, highlightParts, isSearchSection, searchIndex, type SearchOutcome, type SearchResult, type SearchSection } from "@/lib/search";
import { StoreError } from "@/lib/store";
import { formatLongDate } from "@/lib/time";

export const metadata: Metadata = { title: "Recherche" };

const LIMIT = 80;
const FIELD = "h-11 w-full min-w-0 rounded-[var(--radius-xs)] bg-fill px-3.5 text-[16px] text-fg shadow-[inset_0_0_0_1px_var(--line)] md:text-[15px] outline-none placeholder:text-fg3 focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]";

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 200) ?? "";
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

/** Terme recherché mis en évidence par simple découpage de la chaîne : aucun HTML n'est interprété. */
function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((part, i) =>
        part.hit ? (
          <mark key={i} className="rounded-[5px] px-[3px] py-px font-semibold text-fg" style={{ background: "color-mix(in srgb, var(--gold) 34%, transparent)" }}>
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}

function ResultRow({ result, query }: { result: SearchResult; query: string }) {
  const meta = SEARCH_SECTIONS[result.section];
  return (
    <li data-tone={meta.tone} className="hover-fill relative rounded-[var(--radius-sm)] px-3 py-3">
      <Chip>{meta.label}</Chip>
      <h3 className="mt-1.5 text-[16px] font-semibold leading-snug">
        <Link href={result.href} className="after:absolute after:inset-0">
          <Highlighted text={result.title} query={query} />
        </Link>
      </h3>
      {result.excerpt ? (
        <p className="clamp-3 mt-1 text-[14px] text-fg2">
          <Highlighted text={result.excerpt} query={query} />
        </p>
      ) : null}
    </li>
  );
}

export default async function RecherchePage({ searchParams }: { searchParams: PageSearch }) {
  await requireSession();
  const params = await searchParams;
  const q = first(params.q);
  const rawSection = first(params.rubrique);
  const section: SearchSection | "" = isSearchSection(rawSection) ? rawSection : "";
  const source = first(params.source);
  const active = Boolean(q || section || source);

  let outcome: SearchOutcome | null = null;
  let failure: string | null = null;
  try {
    outcome = await searchIndex({ q, section, source, limit: LIMIT });
  } catch (error) {
    failure = error instanceof StoreError ? error.message : "Stockage des briefings indisponible";
  }

  const groups = new Map<string, SearchResult[]>();
  for (const result of outcome?.results ?? []) {
    const list = groups.get(result.date);
    if (list) list.push(result);
    else groups.set(result.date, [result]);
  }
  const dates = [...groups.keys()].sort((a, b) => (a < b ? 1 : -1));
  const shown = outcome?.results.length ?? 0;

  return (
    <div>
      <PageTitle title="Recherche" subtitle="Retrouve un article, un mail, un match, une fiche de projet ou un résumé de cours." />

      <Card className="p-4 md:p-5" label="Critères de recherche">
        <form action="/recherche" method="get" role="search" className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
          <div className="min-w-0">
            <label htmlFor="recherche-q" className="label mb-1.5 block">Mots recherchés</label>
            <input id="recherche-q" name="q" type="search" defaultValue={q} maxLength={200} placeholder="Par exemple : budget, Dembélé, facture" autoComplete="off" enterKeyHint="search" className={FIELD} />
          </div>
          <div className="min-w-0">
            <label htmlFor="recherche-rubrique" className="label mb-1.5 block">Rubrique</label>
            <select id="recherche-rubrique" name="rubrique" defaultValue={section} className={FIELD}>
              <option value="">Toutes les rubriques</option>
              {(Object.keys(SEARCH_SECTIONS) as SearchSection[]).map((key) => (
                <option key={key} value={key}>{SEARCH_SECTIONS[key].label}</option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="recherche-source" className="label mb-1.5 block">Source</label>
            <input id="recherche-source" name="source" type="text" defaultValue={source} maxLength={200} list="recherche-sources" placeholder="Toutes les sources" autoComplete="off" className={FIELD} />
            <datalist id="recherche-sources">
              {(outcome?.sources ?? []).slice(0, 300).map((name) => <option key={name} value={name} />)}
            </datalist>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="pressable inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-accent px-5 text-[15px] font-semibold text-white md:flex-none">
              <Search size={16} aria-hidden />Rechercher
            </button>
            {active ? <Link href="/recherche" className="pressable inline-flex h-11 flex-none items-center rounded-full bg-fill2 px-4 text-[14px] font-medium">Effacer</Link> : null}
          </div>
        </form>
        <p className="mt-3 text-[12.5px] text-fg3">La casse et les accents sont ignorés. Tous les mots saisis doivent figurer dans le résultat.</p>
      </Card>

      <div className="mt-4" aria-live="polite">
        {failure ? (
          <Card>
            <Empty icon={<CircleAlert size={26} />} title="Recherche impossible pour le moment">{failure}</Empty>
          </Card>
        ) : !outcome || outcome.editions === 0 ? (
          <Card>
            <Empty icon={<Search size={26} />} title="Aucune édition à parcourir">La recherche fonctionnera dès qu'un premier briefing aura été publié.</Empty>
          </Card>
        ) : !active ? (
          <Card>
            <Empty icon={<Search size={26} />} title="Que cherches-tu ?">
              Saisis un ou plusieurs mots, ou choisis une rubrique ou une source pour la parcourir. {plural(outcome.editions, "édition est disponible", "éditions sont disponibles")}.
            </Empty>
          </Card>
        ) : outcome.total === 0 ? (
          <Card>
            <Empty icon={<SearchX size={26} />} title="Aucun résultat">
              Rien ne correspond à ces critères dans {plural(outcome.editions, "édition", "éditions")}. Essaie avec moins de mots, une autre orthographe ou sans filtre.
            </Empty>
          </Card>
        ) : (
          <>
            <p className="num mb-3 px-1 text-[14px] text-fg2" role="status">
              <strong className="font-semibold text-fg">{plural(outcome.total, "résultat", "résultats")}</strong> dans {plural(dates.length, "édition", "éditions")}
              {outcome.total > shown ? `, les ${shown} plus pertinents sont affichés` : ""}
            </p>
            <div className="space-y-4">
              {dates.map((date, index) => {
                const list = groups.get(date) ?? [];
                return (
                  <Card key={date} index={Math.min(index, 8)} className="p-2 md:p-3">
                    <header className="flex items-center justify-between gap-3 px-3 pb-1 pt-2">
                      <h2 className="title min-w-0 break-words text-[15px] first-letter:uppercase">
                        <Link href={`/?d=${date}`} className="pressable rounded-lg">{formatLongDate(date)}</Link>
                      </h2>
                      <span className="num flex-none text-[12.5px] text-fg3">{plural(list.length, "résultat", "résultats")}</span>
                    </header>
                    <ul>
                      {list.map((result, i) => <ResultRow key={`${result.section}-${result.href}-${i}`} result={result} query={q} />)}
                    </ul>
                  </Card>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
