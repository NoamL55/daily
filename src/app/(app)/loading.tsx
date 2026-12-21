export default function Loading() {
  return (
    <div className="grid gap-3 pt-2 md:grid-cols-2 xl:grid-cols-12" aria-busy="true" aria-label="Chargement du briefing">
      <div className="glass h-[220px] md:col-span-2 xl:col-span-8"><div className="skeleton m-5 h-8 w-2/3" /><div className="skeleton mx-5 h-4 w-1/3" /></div>
      <div className="glass h-[220px] xl:col-span-4" />
      <div className="glass h-[420px] md:col-span-2 xl:col-span-8" />
      <div className="glass h-[420px] xl:col-span-4" />
    </div>
  );
}
