"use client";

import { RotateCw } from "lucide-react";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="glass mx-auto mt-10 max-w-md p-7 text-center" role="alert">
      <h1 className="display text-[26px]">Cette page n'a pas pu s'afficher</h1>
      <p className="mt-2 text-fg2">Le briefing reste intact. Réessaie ; si le problème continue, vérifie ta connexion.</p>
      <button type="button" onClick={reset} className="pressable mt-5 inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 font-semibold text-white"><RotateCw size={16} aria-hidden />Réessayer</button>
    </div>
  );
}
