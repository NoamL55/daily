import { AlertTriangle, Info, OctagonAlert, PlayCircle, Quote } from "lucide-react";
import { ChartEngine } from "@/components/charts/ChartEngine";
import { Photo } from "@/components/ui/Photo";
import type { Block, ImageRef } from "@/lib/schema/briefing";

/** Texte enrichi minimal et sûr : **gras** et [lien](https://…). Aucun HTML n'est interprété. */
export function RichText({ text }: { text: string }) {
  const nodes: React.ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = re.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[1]) nodes.push(<strong key={key++} className="font-semibold">{match[1]}</strong>);
    else nodes.push(<a key={key++} href={match[3]} target="_blank" rel="noopener noreferrer">{match[2]}</a>);
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <>{nodes}</>;
}

export function Paragraphs({ text, className = "prose-daily" }: { text: string; className?: string }) {
  return (
    <div className={className}>
      {text.split(/\n{2,}/).map((p, i) => <p key={i}><RichText text={p.trim()} /></p>)}
    </div>
  );
}

function Caption({ image }: { image: ImageRef }) {
  const parts = [image.caption, image.credit ? `Crédit : ${image.credit}` : null, image.license].filter(Boolean);
  if (!parts.length) return null;
  return (
    <figcaption className="mt-2 text-[12.5px] text-fg3">
      {parts.join(" — ")}
      {image.source && /^https:\/\//.test(image.source) ? <> — <a className="underline underline-offset-2" href={image.source} target="_blank" rel="noopener noreferrer">source</a></> : null}
    </figcaption>
  );
}

function youtubeId(url: string): string | null {
  const m = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/.exec(url);
  return m ? m[1] : null;
}

export function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "text":
      return <Paragraphs text={block.text} />;
    case "image":
      return (
        <figure>
          <Photo image={block.image} credit={false} className="aspect-[16/9] rounded-[var(--radius-sm)]" />
          <Caption image={block.image} />
        </figure>
      );
    case "gallery":
      return (
        <div className="scroll-x no-scrollbar -mx-1 flex gap-3 px-1" role="group" aria-label="Galerie de photographies">
          {block.images.map((image, i) => (
            <figure key={i} className="w-[78%] flex-none sm:w-[46%]">
              <Photo image={image} credit={false} className="aspect-[4/3] rounded-[var(--radius-sm)]" />
              <Caption image={image} />
            </figure>
          ))}
        </div>
      );
    case "chart":
      return <ChartEngine chart={block.chart} />;
    case "table":
      return (
        <figure className="well overflow-x-auto p-4">
          <table className="w-full text-left text-[14px]">
            {block.caption ? <caption className="title mb-2 text-left text-[15px]">{block.caption}</caption> : null}
            <thead><tr>{block.columns.map((c, i) => <th key={i} scope="col" className="border-b border-line px-2 py-2 text-[12.5px] font-medium text-fg3 first:pl-0">{c}</th>)}</tr></thead>
            <tbody>{block.rows.map((row, r) => <tr key={r} className="border-b border-line last:border-0">{row.map((cell, c) => <td key={c} className={`num px-2 py-2 first:pl-0 ${c === 0 ? "font-medium" : "text-fg2"}`}>{cell ?? "–"}</td>)}</tr>)}</tbody>
          </table>
          {block.source ? <div className="mt-2 text-[12px] text-fg3">Source : {block.source.name}</div> : null}
        </figure>
      );
    case "quote":
      return (
        <blockquote className="relative pl-6">
          <Quote size={18} className="absolute left-0 top-1" style={{ color: "var(--tone)" }} aria-hidden />
          <p className="editorial text-[22px] !leading-snug md:text-[26px]">« {block.text} »</p>
          <footer className="mt-2 text-[13.5px] text-fg2">{block.author}{block.role ? <span className="text-fg3">, {block.role}</span> : null}</footer>
        </blockquote>
      );
    case "stat":
      return (
        <div className="well inline-flex min-w-[180px] flex-col px-5 py-4">
          <span className="num display text-[40px]" style={{ color: "var(--tone)" }}>{block.value}{block.unit ? <span className="ml-1 text-[18px] text-fg2">{block.unit}</span> : null}</span>
          <span className="text-[14px] text-fg2">{block.label}</span>
          {block.delta ? <span className="text-[12.5px] text-fg3">{block.delta}</span> : null}
          {block.source ? <span className="mt-1 text-[12px] text-fg3">Source : {block.source.name}</span> : null}
        </div>
      );
    case "video": {
      const id = youtubeId(block.url);
      return id ? (
        <figure>
          <div className="aspect-video overflow-hidden rounded-[var(--radius-sm)] bg-black">
            <iframe src={`https://www.youtube-nocookie.com/embed/${id}`} title={block.title} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation" className="size-full" />
          </div>
          <figcaption className="mt-2 text-[12.5px] text-fg3">{block.title}</figcaption>
        </figure>
      ) : (
        <a href={block.url} target="_blank" rel="noopener noreferrer" className="pressable well flex items-center gap-3 px-4 py-3.5">
          <PlayCircle size={28} style={{ color: "var(--tone)" }} aria-hidden />
          <span className="min-w-0"><span className="block min-w-0 break-words font-medium">{block.title}</span><span className="block text-[12.5px] text-fg3">Ouvrir la vidéo{block.provider ? ` sur ${block.provider}` : ""}</span></span>
        </a>
      );
    }
    case "alert": {
      const color = block.level === "critical" ? "var(--bad)" : block.level === "warning" ? "var(--warn)" : "var(--info)";
      const Icon = block.level === "critical" ? OctagonAlert : block.level === "warning" ? AlertTriangle : Info;
      return (
        <div role="note" className="flex gap-3 rounded-[var(--radius-sm)] px-4 py-3.5" style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 36%, transparent)` }}>
          <Icon size={19} className="mt-0.5 flex-none" style={{ color }} aria-hidden />
          <div><div className="font-semibold">{block.title}</div>{block.text ? <p className="mt-0.5 text-[14px] text-fg2">{block.text}</p> : null}</div>
        </div>
      );
    }
    case "timeline":
      return (
        <div>
          {block.title ? <h3 className="title mb-3 text-[17px]">{block.title}</h3> : null}
          <ol className="relative space-y-4 pl-5 before:absolute before:bottom-1 before:left-[5px] before:top-1 before:w-px before:bg-line">
            {block.events.map((event, i) => (
              <li key={i} className="relative">
                <span className="absolute -left-5 top-1.5 size-[11px] rounded-full" style={{ background: "var(--tone)", boxShadow: "0 0 0 3px color-mix(in srgb, var(--tone) 25%, transparent)" }} aria-hidden />
                <div className="num text-[12.5px] text-fg3">{event.date}</div>
                <div className="font-medium">{event.title}</div>
                {event.text ? <p className="text-[14px] text-fg2">{event.text}</p> : null}
              </li>
            ))}
          </ol>
        </div>
      );
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return <Tag className={`prose-daily space-y-1.5 pl-5 ${block.ordered ? "list-decimal" : "list-disc"}`}>{block.items.map((item, i) => <li key={i}><RichText text={item} /></li>)}</Tag>;
    }
  }
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  return <div className="space-y-6">{blocks.map((block, i) => <BlockView key={i} block={block} />)}</div>;
}
