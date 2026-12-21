"use client";

import { Timer } from "lucide-react";
import { MAX_BROADCAST_DELAY, useBroadcastDelay } from "./delay";

/** Réglage « Décalage de diffusion » : curseur 0–120 s enregistré sur cet appareil. */
export function BroadcastDelay() {
  const { delay, setDelay } = useBroadcastDelay();
  return (
    <div className="well px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="broadcast-delay" className="title flex items-center gap-2 text-[14.5px]">
          <Timer size={16} style={{ color: "var(--tone)" }} aria-hidden /> Décalage de diffusion
        </label>
        <output htmlFor="broadcast-delay" className="num text-[14px] font-semibold">{delay === 0 ? "Aucun" : `${delay} s`}</output>
      </div>
      <input
        id="broadcast-delay"
        type="range"
        min={0}
        max={MAX_BROADCAST_DELAY}
        step={5}
        value={delay}
        onChange={(e) => setDelay(Number(e.currentTarget.value))}
        className="mt-3 w-full"
        style={{ accentColor: "var(--tone)" }}
        aria-describedby="broadcast-delay-help"
      />
      <p id="broadcast-delay-help" className="mt-2 text-[12.5px] text-fg3">
        La télévision et le streaming ont souvent 30 s à 1 min de retard sur le terrain. Réglez ici ce retard : les événements du Match Center (buts, cartons…) s&apos;afficheront avec ce décalage pour ne pas vous gâcher l&apos;action. Réglage enregistré sur cet appareil.
      </p>
    </div>
  );
}
