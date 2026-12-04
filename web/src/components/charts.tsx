export function BarChart({ data, label }: { data: { label: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value)), W = 640, H = 180, bw = 40, gap = (W - bw * data.length) / (data.length + 1);
  return (
    <svg viewBox={`0 0 ${W} ${H + 26}`} className="w-full" role="img" aria-label={label}>
      {[0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1="0" x2={W} y1={H - H * f} y2={H - H * f} className="stroke-line" strokeDasharray="4 6" />)}
      {data.map((d, i) => { const h = Math.round((d.value / max) * H), x = gap + i * (bw + gap), last = i === data.length - 1;
        return <g key={i}><rect x={x} y={H - h} width={bw} height={Math.max(h, 3)} rx={8} className={last ? "fill-accent" : "fill-blue/70"} /><text x={x + bw / 2} y={H + 18} textAnchor="middle" fontSize="12" className="fill-muted">{d.label}</text></g>; })}
    </svg>
  );
}

export function LineChart({ data, label, unit = "kg" }: { data: { label: string; value: number }[]; label: string; unit?: string }) {
  if (data.length < 2) return <p className="py-8 text-center text-muted">Log this exercise on at least two different days to see a trend.</p>;
  const W = 640, H = 200, P = 36, vals = data.map((d) => d.value), min = Math.min(...vals), max = Math.max(...vals), span = Math.max(1, max - min);
  const pt = (i: number, v: number) => [P + (i * (W - P * 2)) / (data.length - 1), H - P - ((v - min) / span) * (H - P * 2)] as const;
  const line = data.map((d, i) => pt(i, d.value).join(",")).join(" ");
  const area = `${P},${H - P} ${line} ${W - P},${H - P}`;
  return (
    <svg viewBox={`0 0 ${W} ${H + 10}`} className="w-full" role="img" aria-label={label}>
      <polygon points={area} className="fill-accent/15" />
      <polyline fill="none" className="stroke-accent" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" points={line} />
      {data.map((d, i) => { const [x, y] = pt(i, d.value); return <circle key={i} cx={x} cy={y} r={i === data.length - 1 ? 6 : 4} className={i === data.length - 1 ? "fill-pop" : "fill-accent"} />; })}
      <text x={P} y={H + 4} fontSize="12" className="fill-muted">{data[0].label}</text>
      <text x={W - P} y={H + 4} fontSize="12" className="fill-muted" textAnchor="end">{data[data.length - 1].label}</text>
      <text x={P} y={16} fontSize="12" className="fill-muted">{max} {unit}</text>
      <text x={P} y={H - P + 16} fontSize="12" className="fill-muted">{min} {unit}</text>
    </svg>
  );
}
