import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center p-4">
      <div className="glass max-w-md p-7 text-center">
        <h1 className="display text-[28px]">Page introuvable</h1>
        <p className="mt-2 text-fg2">Cette page n'existe pas ou cette édition n'est plus disponible.</p>
        <Link href="/" className="pressable mt-5 inline-flex rounded-full bg-accent px-5 py-2.5 font-semibold text-white">Revenir au briefing du jour</Link>
      </div>
    </div>
  );
}
