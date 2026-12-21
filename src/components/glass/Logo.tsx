/** Logo DAILY : un « D » dont la panse est un soleil levant. Une barre dorée, un demi-disque. */
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} role="img" aria-label="DAILY">
      <defs>
        <linearGradient id="daily-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent, #3b82ff)" />
          <stop offset="1" stopColor="var(--accent-2, #a56bff)" />
        </linearGradient>
        <linearGradient id="daily-shine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".38" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="17" fill="url(#daily-bg)" />
      <rect width="64" height="64" rx="17" fill="url(#daily-shine)" />
      <rect x="17" y="16" width="7.5" height="32" rx="3.75" fill="#ffd36b" />
      <path d="M30 16a16 16 0 0 1 0 32Z" fill="#fff" />
    </svg>
  );
}

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="text-[19px] font-bold tracking-[0.14em] text-fg">DAILY</span>
    </span>
  );
}
