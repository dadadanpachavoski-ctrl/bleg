import { CRUST_BINS, CelestialBody } from '../sim/types';

interface CrustRingTelemetryProps {
  body: CelestialBody;
  tempHistory: number[];
}

export function CrustRingTelemetry({ body, tempHistory }: CrustRingTelemetryProps) {
  // Build 48-sample polar crust cross-section path from the 96-bin viscoelastic buffer
  const samples = 48;
  const cx = 36;
  const cy = 36;
  const baseR = 23;

  const pts: string[] = [];
  const hotArcs: Array<{ x1: number; y1: number; x2: number; y2: number; heat: number }> = [];

  for (let i = 0; i < samples; i++) {
    const bin = Math.floor((i / samples) * CRUST_BINS) % CRUST_BINS;
    const disp = body.crustPlastic[bin] + body.crustElastic[bin];
    const r = baseR + Math.max(-9, Math.min(6, disp * 34));
    const ang = (i / samples) * Math.PI * 2 + body.rotation;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);

    const hVal = body.crustHeat[bin];
    if (hVal > 0.08) {
      hotArcs.push({
        x1: cx + Math.cos(ang) * (r - 1.5),
        y1: cy + Math.sin(ang) * (r - 1.5),
        x2: cx + Math.cos(ang) * (r + 3.5),
        y2: cy + Math.sin(ang) * (r + 3.5),
        heat: Math.min(1, hVal),
      });
    }
  }
  const ringPath = `${pts.join(' ')} Z`;

  // Build thermal history sparkline
  const sw = 156;
  const sh = 32;
  let sparkPath = '';
  let minT = Infinity;
  let maxT = -Infinity;
  for (let i = 0; i < tempHistory.length; i++) {
    if (tempHistory[i] < minT) minT = tempHistory[i];
    if (tempHistory[i] > maxT) maxT = tempHistory[i];
  }
  const span = Math.max(25, maxT - minT);
  if (tempHistory.length >= 2) {
    const parts: string[] = [];
    for (let i = 0; i < tempHistory.length; i++) {
      const x = (i / (tempHistory.length - 1)) * sw;
      const y = sh - 4 - ((tempHistory[i] - minT) / span) * (sh - 8);
      parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    sparkPath = parts.join(' ');
  }

  return (
    <div className="pt-2 mt-1 border-t border-slate-800/80 flex items-center gap-3">
      {/* Live 96-bin Viscoelastic Crust Profile */}
      <div className="shrink-0">
        <svg width="72" height="72" viewBox="0 0 72 72" aria-label="Crust cross section">
          <circle
            cx={cx}
            cy={cy}
            r={baseR}
            fill="none"
            stroke="rgba(148, 163, 184, 0.16)"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
          <circle
            cx={cx}
            cy={cy}
            r={baseR * 0.62}
            fill="none"
            stroke="rgba(56, 189, 248, 0.12)"
            strokeWidth="1"
          />
          <path
            d={ringPath}
            fill="rgba(56, 189, 248, 0.10)"
            stroke="#38bdf8"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          {hotArcs.map((h, idx) => (
            <line
              key={idx}
              x1={h.x1}
              y1={h.y1}
              x2={h.x2}
              y2={h.y2}
              stroke="#fb923c"
              strokeWidth="1.6"
              strokeOpacity={0.35 + h.heat * 0.65}
              strokeLinecap="round"
            />
          ))}
          <circle cx={cx} cy={cy} r="2" fill="#38bdf8" fillOpacity="0.6" />
        </svg>
      </div>

      {/* Live Thermal Trend Sparkline */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
          <span>Thermal Trend</span>
          <span className="font-mono-tech text-slate-300">
            {tempHistory.length >= 2 ? `${Math.round(minT)}–${Math.round(maxT)} K` : 'Sampling'}
          </span>
        </div>
        <div className="h-[36px] rounded-md bg-slate-950/75 border border-slate-800/80 px-1.5 flex items-center">
          {sparkPath ? (
            <svg width="100%" height={sh} viewBox={`0 0 ${sw} ${sh}`} preserveAspectRatio="none">
              <path
                d={sparkPath}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <span className="text-[10px] font-mono-tech text-slate-500">Collecting samples...</span>
          )}
        </div>
        <div className="text-[10px] text-slate-500 mt-1">
          Crust Ring · 96-bin · {body.craters.length} 3D craters
        </div>
      </div>
    </div>
  );
}
