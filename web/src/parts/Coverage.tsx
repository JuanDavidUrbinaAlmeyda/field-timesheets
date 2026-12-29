/** Where the signal reaches, drawn like the contours of a site plan. Beyond the last one, the work goes on. */
const X = 250;
const Y = 520;

function contour(radius: number) {
  const points = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    const r = radius * (1 + 0.09 * Math.sin(3 * a + 0.6) + 0.05 * Math.sin(5 * a + 2));
    return `${(X + r * Math.cos(a)).toFixed(1)} ${(Y + r * 0.82 * Math.sin(a)).toFixed(1)}`;
  });
  return `M${points.join('L')}Z`;
}

const RINGS = [70, 130, 195, 265];

function PaperSheet({ x, y, filled }: { x: number; y: number; filled: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="66" height="84" rx="4" className="fill-deep stroke-spark" strokeWidth="2.5" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M13 ${20 + i * 15}H53`} strokeWidth="6" className={i < filled ? 'stroke-spark' : 'stroke-white/25'} />
      ))}
    </g>
  );
}

export function Coverage() {
  return (
    <svg viewBox="0 0 760 900" preserveAspectRatio="xMidYMid slice" className="h-full w-full" fill="none">
      {RINGS.map((r, i) => (
        <path key={r} d={contour(r)} className="reach stroke-on-deep-soft" strokeOpacity={0.85 - i * 0.18} strokeWidth="2" style={{ animationDelay: `${i * 90}ms` }} strokeDasharray={i === RINGS.length - 1 ? '10 8' : undefined} />
      ))}
      <g className="stroke-white" strokeWidth="3" strokeLinejoin="round">
        <path d="M250 440L226 548M250 440L274 548M242 476L262 494L236 512L270 530L226 548H274" />
        <circle cx="250" cy="432" r="7" className="fill-spark" stroke="none" />
      </g>
      <path d="M585 372C520 380 490 410 470 440" className="stroke-spark" strokeWidth="2.5" strokeDasharray="3 9" strokeLinecap="round" />
      <PaperSheet x={594} y={318} filled={4} />
      <PaperSheet x={640} y={540} filled={2} />
      <PaperSheet x={560} y={690} filled={3} />
    </svg>
  );
}
