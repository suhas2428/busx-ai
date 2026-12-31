/** The front of a bus. Its windscreen holds a voice, and its headlights are the two ends of a route. */
export function LogoMark({ className = "size-10" }: { className?: string }) {
  const bars = [7, 13, 19, 13, 7];
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <path d="M12 16a10 10 0 0 1 10-10h20a10 10 0 0 1 10 10v30a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6z" fill="none" stroke="currentColor" strokeWidth="4" />
      <path d="M6 22v10M58 22v10M20 52v6M44 52v6" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <g stroke="var(--accent-ink)" strokeWidth="3.6" strokeLinecap="round">{bars.map((h, i) => <path key={i} d={`M${20 + i * 6} ${24 - h / 2}v${h}`} />)}</g>
      <path d="M22 43h20" stroke="currentColor" strokeWidth="2.5" strokeDasharray="1 5" strokeLinecap="round" />
      <circle cx="20" cy="43" r="3.4" fill="var(--accent-ink)" /><circle cx="44" cy="43" r="3.4" fill="var(--accent-ink)" />
    </svg>
  );
}
export function Logo({ className = "" }: { className?: string }) {
  return <span className={`inline-flex items-center gap-2.5 ${className}`}><LogoMark className="size-9" /><span className="text-[1.45rem] leading-none font-bold tracking-tight [font-stretch:80%]">BUSX AI</span></span>;
}
