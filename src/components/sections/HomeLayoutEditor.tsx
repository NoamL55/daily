"use client";

import { Reorder, useDragControls } from "motion/react";
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, LayoutDashboard, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { DEFAULT_HOME, HOME_BLOCKS, type HomeLayout, type HomeSize } from "@/lib/home-layout";

type Block = HomeLayout["blocks"][number];
const SIZES: Array<[HomeSize, string]> = [["S", "Petit"], ["M", "Moyen"], ["L", "Grand"]];
const icon = "pressable grid size-10 flex-none place-items-center rounded-full disabled:opacity-30";

function Item({ block, first, last, disabled, move, change }: { block: Block; first: boolean; last: boolean; disabled: boolean; move: (by: -1 | 1) => void; change: (b: Partial<Block>) => void }) {
  const drag = useDragControls();
  const { label } = HOME_BLOCKS[block.id];
  return (
    <Reorder.Item value={block.id} dragListener={false} dragControls={drag} className="well flex flex-wrap items-center gap-x-1 gap-y-1 px-2 py-1.5">
      <span onPointerDown={(e) => { if (!disabled) drag.start(e); }} className="grid size-10 flex-none cursor-grab touch-none place-items-center text-fg3 active:cursor-grabbing" aria-hidden><GripVertical size={17} /></span>
      <span className={`min-w-0 flex-1 text-[14.5px] font-medium ${block.hidden ? "text-fg3 line-through" : ""}`}>{label}</span>
      <button type="button" className={icon} disabled={disabled || first} aria-label={`Monter ${label}`} onClick={() => move(-1)}><ArrowUp size={17} /></button>
      <button type="button" className={icon} disabled={disabled || last} aria-label={`Descendre ${label}`} onClick={() => move(1)}><ArrowDown size={17} /></button>
      <button type="button" className={icon} disabled={disabled} aria-pressed={!block.hidden} aria-label={`Afficher ${label}`} onClick={() => change({ hidden: !block.hidden })}>{block.hidden ? <EyeOff size={17} className="text-fg3" /> : <Eye size={17} />}</button>
      <span className="flex w-full justify-end gap-1 pb-0.5 sm:w-auto" role="group" aria-label={`Taille de ${label}`}>
        {SIZES.map(([size, text]) => (
          <button key={size} type="button" disabled={disabled || block.hidden} aria-pressed={block.size === size} onClick={() => change({ size })} className={`pressable min-h-9 rounded-full px-3 text-[12.5px] font-semibold disabled:opacity-40 ${block.size === size ? "bg-accent text-white" : "bg-fill2 text-fg2"}`}>{text}</button>
        ))}
      </span>
    </Reorder.Item>
  );
}

/** Ordre (glisser ou flèches), taille et visibilité des blocs de l'accueil. Chaque changement est enregistré. */
export function HomeLayoutEditor({ initial, writable }: { initial: HomeLayout | null; writable: boolean }) {
  const router = useRouter();
  const [blocks, setBlocks] = useState<Block[]>((initial ?? DEFAULT_HOME).blocks);
  const [custom, setCustom] = useState(initial !== null);
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function send(next: Block[] | null) {
    const res = await fetch("/api/v1/home-layout", next ? { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ blocks: next }), keepalive: true } : { method: "DELETE" }).catch(() => null);
    setStatus(res?.ok ? (next ? "Enregistré." : "Mise en page d'origine rétablie.") : "Enregistrement impossible. Réessaie.");
    if (res?.ok) router.refresh();
  }
  function update(next: Block[]) {
    setBlocks(next);
    setCustom(true);
    setStatus("Enregistrement…");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void send(next), 500);
  }
  const move = (i: number, by: -1 | 1) => {
    const next = [...blocks];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    update(next);
  };

  return (
    <Card className="mt-3 scroll-mt-24 pb-5" label="Accueil">
      <span id="accueil" className="block scroll-mt-24" />
      <CardHeader icon={<LayoutDashboard size={17} />} title="Accueil" />
      <p className="px-5 pt-2 text-[14px] text-fg2">Glisse un bloc ou utilise les flèches. La taille compte sur grand écran ; sur téléphone, les blocs s&apos;empilent dans cet ordre.</p>
      <Reorder.Group axis="y" values={blocks.map((b) => b.id)} onReorder={(ids) => update(ids.map((id) => blocks.find((b) => b.id === id)!))} className="mt-3 space-y-1.5 px-4">
        {blocks.map((b, i) => <Item key={b.id} block={b} first={i === 0} last={i === blocks.length - 1} disabled={!writable} move={(by) => move(i, by)} change={(patch) => update(blocks.map((x) => (x.id === b.id ? { ...x, ...patch } : x)))} />)}
      </Reorder.Group>
      <div className="mt-3 flex flex-wrap items-center gap-3 px-5">
        <button type="button" disabled={!writable || !custom} onClick={() => { if (timer.current) clearTimeout(timer.current); setBlocks(DEFAULT_HOME.blocks); setCustom(false); void send(null); }} className="pressable inline-flex min-h-11 items-center gap-2 rounded-full bg-fill2 px-4 text-[14px] font-semibold disabled:opacity-50"><RotateCcw size={16} aria-hidden />Mise en page d&apos;origine</button>
        <span role="status" className="text-[13px] text-fg3">{writable ? status : "Base de données à configurer."}</span>
      </div>
    </Card>
  );
}
