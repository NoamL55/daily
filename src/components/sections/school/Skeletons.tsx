/**
 * Squelettes de chargement de l'espace école : même emplacement et même hauteur minimale que la carte
 * qu'ils remplacent, pour que l'arrivée des données ne décale rien.
 */
export function CardSkeleton({ className = "", lines = 3, label }: { className?: string; lines?: number; label: string }) {
  return (
    <div className={`glass pb-4 ${className}`} aria-busy="true" aria-label={`Chargement : ${label}`}>
      <div className="flex items-center gap-2 px-5 pt-4">
        <span className="skeleton size-[17px] flex-none rounded-full" />
        <span className="skeleton h-4 w-32" />
      </div>
      <div className="space-y-2 px-4 pt-3">
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} className="skeleton h-11" style={{ width: `${100 - i * 9}%` }} />
        ))}
      </div>
    </div>
  );
}

/** Bandeau d'état MyGES en attente. */
export function BannerSkeleton() {
  return <div className="well mb-3 h-[62px] px-4 py-3" aria-busy="true" aria-label="Chargement : état MyGES"><div className="skeleton h-5 w-2/3 max-w-[420px]" /></div>;
}

/** Panneau « En ce moment / Ensuite » du planning en attente (même gabarit que NowPanel). */
export function NowSkeleton() {
  return (
    <div className="mb-3 grid gap-2 md:grid-cols-2" aria-busy="true" aria-label="Chargement : en ce moment">
      <div className="well h-[74px] px-4 py-3"><div className="skeleton h-4 w-24" /><div className="skeleton mt-2 h-5 w-2/3" /></div>
      <div className="well h-[74px] px-4 py-3"><div className="skeleton h-4 w-24" /><div className="skeleton mt-2 h-5 w-2/3" /></div>
    </div>
  );
}
