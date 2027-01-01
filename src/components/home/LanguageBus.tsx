/** A bus whose windows each hold a letter from an Indian script: one bus, every language. */
const WINDOWS = ["अ", "அ", "అ", "ಅ", "അ", "অ", "અ"];
export function LanguageBus({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 520 200" className={className} aria-hidden="true" focusable="false">
      <path d="M0 178H520" stroke="var(--edge)" strokeWidth="4" strokeLinecap="round" strokeDasharray="34 22" />
      <path d="M46 44a20 20 0 0 1 20-20H436c20 0 31 10 36 27l14 50c2 7 3 12 3 19v24a10 10 0 0 1-10 10H56a10 10 0 0 1-10-10z" fill="var(--accent)" />
      <path d="M46 112H489v8H46z" fill="var(--bg)" opacity="0.85" />
      {WINDOWS.map((w, i) => (
        <g key={w}>
          <rect x={60 + i * 50} y="42" width="44" height="54" rx="7" fill="var(--bg)" />
          <text x={82 + i * 50} y="79" textAnchor="middle" fontSize="27" fontWeight="650" fill="#fff">{w}</text>
        </g>
      ))}
      <path d="M414 42h22c9 0 14 4 17 13l12 41h-44a7 7 0 0 1-7-7z" fill="var(--bg)" />
      <rect x="470" y="128" width="16" height="9" rx="4" fill="#fff" />
      {[128, 394].map((x) => <g key={x}><circle cx={x} cy="154" r="25" fill="var(--bg)" /><circle cx={x} cy="154" r="17" fill="none" stroke="#fff" strokeWidth="6" /></g>)}
    </svg>
  );
}
