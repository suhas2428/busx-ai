/** Labelled bars in a real table, so the numbers are readable with or without the picture. */
export function Bars({ title, unit, rows, empty }: { title: string; unit: string; rows: { label: string; count: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="card p-5">
      {rows.length ? (
        <table className="w-full"><caption className="mb-3 text-left text-[1.15rem] font-bold">{title}</caption><thead className="sr-only"><tr><th>Name</th><th>{unit}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.label}><th scope="row" className="w-2/5 py-1.5 pr-3 text-left font-medium">{r.label}</th><td className="py-1.5"><div className="flex items-center gap-2.5"><span aria-hidden className="h-3.5 rounded-r bg-blue" style={{ width: `${(r.count / max) * 78}%`, minWidth: 3 }} /><span className="font-semibold tabular-nums">{r.count}</span></div></td></tr>)}</tbody></table>
      ) : <><h2 className="mb-1 text-[1.15rem]">{title}</h2><p className="text-soft">{empty}</p></>}
    </section>
  );
}
export function Tile({ label, value, note }: { label: string; value: string; note?: string }) { return <div className="card p-5"><dt className="text-soft">{label}</dt><dd className="text-[1.9rem] leading-tight font-bold">{value}</dd>{note && <dd className="text-[0.93rem] text-soft">{note}</dd>}</div>; }
export function Table({ caption, head, children }: { caption: string; head: string[]; children: React.ReactNode }) {
  return <div className="card overflow-x-auto" tabIndex={0} role="region" aria-label={caption}><table className="w-full min-w-[44rem] text-left"><caption className="sr-only">{caption}</caption><thead><tr className="border-b border-line">{head.map((h) => <th key={h} scope="col" className="p-3.5 text-[0.93rem] font-semibold text-soft">{h}</th>)}</tr></thead><tbody className="[&>tr]:border-b [&>tr]:border-line [&>tr:last-child]:border-0 [&_td]:p-3.5 [&_td]:align-top [&_th]:p-3.5 [&_th]:align-top">{children}</tbody></table></div>;
}
