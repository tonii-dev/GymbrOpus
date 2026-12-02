import { useId, useRef, useState } from 'react'

const GRID = '#26405A'
const AXIS_TEXT = '#7F93A3'

function niceTicks(min: number, max: number, count = 4) {
  if (min === max) { min -= 1; max += 1 }
  const span = max - min
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const out: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1000) / 1000)
  return out
}

const fmt = (v: number) => v.toLocaleString('it-IT', { maximumFractionDigits: 1 })

/** single-series line with crosshair tooltip */
export function LineChart({ points, unit, height = 180, color = '#C98F0A', label }: { points: { x: number; y: number; label: string }[]; unit: string; height?: number; color?: string; label: string }) {
  const W = 340
  const H = height
  const pad = { l: 40, r: 14, t: 14, b: 26 }
  const [hover, setHover] = useState<number | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const gid = useId()
  const ys = points.map((p) => p.y)
  const ticks = niceTicks(Math.min(...ys) * 0.97, Math.max(...ys) * 1.02)
  const y0 = ticks[0]
  const y1 = ticks[ticks.length - 1]
  const n = points.length
  const sx = (i: number) => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : (i / (n - 1)) * (W - pad.l - pad.r))
  const sy = (v: number) => pad.t + (1 - (v - y0) / (y1 - y0)) * (H - pad.t - pad.b)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(p.y).toFixed(1)}`).join('')
  const area = `${path}L${sx(n - 1)},${H - pad.b}L${sx(0)},${H - pad.b}Z`
  const onMove = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    let best = 0
    points.forEach((_, i) => { if (Math.abs(sx(i) - x) < Math.abs(sx(best) - x)) best = i })
    setHover(best)
  }
  const h = hover ?? n - 1
  const tipX = Math.min(Math.max(sx(h), 70), W - 70)
  return (
    <figure className="m-0">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="w-full touch-none select-none" role="img" aria-label={label} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.16" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} stroke={GRID} strokeWidth="1" />
            <text x={pad.l - 6} y={sy(t) + 4} textAnchor="end" fontSize="10.5" fill={AXIS_TEXT} className="tnum">{fmt(t)}</text>
          </g>
        ))}
        {n > 1 && <path d={area} fill={`url(#${gid})`} />}
        <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <line x1={sx(h)} x2={sx(h)} y1={pad.t} y2={H - pad.b} stroke="#5E778C" strokeWidth="1" opacity={hover === null ? 0 : 1} />
        {points.map((p, i) => (
          <circle key={i} cx={sx(i)} cy={sy(p.y)} r={i === h ? 5 : 3.2} fill={color} stroke="#182938" strokeWidth="2" />
        ))}
        <text x={pad.l} y={H - 8} fontSize="10.5" fill={AXIS_TEXT}>{points[0]?.label}</text>
        {n > 1 && <text x={W - pad.r} y={H - 8} fontSize="10.5" fill={AXIS_TEXT} textAnchor="end">{points[n - 1].label}</text>}
        <g transform={`translate(${tipX},${Math.max(pad.t + 2, sy(points[h].y) - 40)})`}>
          <rect x="-62" y="0" width="124" height="30" rx="7" fill="#0F1B26" stroke="#36536E" />
          <text x="0" y="13" textAnchor="middle" fontSize="11" fill="#E8EEF1" fontWeight="700" className="tnum">{fmt(points[h].y)} {unit}</text>
          <text x="0" y="25" textAnchor="middle" fontSize="9.5" fill="#A9BAC6">{points[h].label}</text>
        </g>
      </svg>
    </figure>
  )
}

/** per-rep columns: concentric velocity, partials hatched */
export function RepColumns({ values, partial, target, unit, color, height = 92, label, maxV }: { values: number[]; partial?: boolean[]; target?: number; unit: string; color: string; height?: number; label: string; maxV?: number }) {
  const W = 320
  const H = height
  const pad = { l: 4, r: 4, t: 16, b: 14 }
  const n = Math.max(values.length, 8)
  const slot = (W - pad.l - pad.r) / n
  const bw = Math.min(24, slot - 4)
  const max = maxV ?? Math.max(target ?? 0, ...values, 0.01) * 1.1
  const sy = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b)
  const [hover, setHover] = useState<number | null>(null)
  const pid = useId()
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none" role="img" aria-label={label}>
      <defs>
        <pattern id={pid} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="#36536E" />
          <line x1="0" y1="0" x2="0" y2="5" stroke="#7F93A3" strokeWidth="2" />
        </pattern>
      </defs>
      <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke={GRID} />
      {target !== undefined && (
        <g>
          <line x1={pad.l} x2={W - pad.r} y1={sy(target)} y2={sy(target)} stroke="#E8EEF1" strokeWidth="1" strokeOpacity="0.45" />
          <text x={W - pad.r} y={sy(target) - 4} textAnchor="end" fontSize="10" fill="#A9BAC6">obiettivo {fmt(target)} {unit}</text>
        </g>
      )}
      {values.map((v, i) => {
        const x = pad.l + i * slot + (slot - bw) / 2
        const y = sy(Math.max(0, v))
        const h = H - pad.b - y
        const r = Math.min(4, h / 2)
        const d = `M${x},${H - pad.b}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${H - pad.b}Z`
        return (
          <g key={i} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
            <rect x={pad.l + i * slot} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
            <path d={d} fill={partial?.[i] ? `url(#${pid})` : color} className="pop" />
            <text x={x + bw / 2} y={H - 2} textAnchor="middle" fontSize="9.5" fill={AXIS_TEXT}>{i + 1}</text>
            {(hover === i || i === values.length - 1) && (
              <text x={x + bw / 2} y={y - 4} textAnchor="middle" fontSize="10.5" fill="#E8EEF1" fontWeight="700" className="tnum">{fmt(v)}</text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

/** weekly hard sets per muscle with the productive band shaded */
export function MuscleBars({ rows, band = [10, 20], label }: { rows: { name: string; v: number }[]; band?: [number, number]; label: string }) {
  const max = Math.max(band[1] * 1.25, ...rows.map((r) => r.v))
  const W = 340
  const rowH = 30
  const nameW = 128
  const H = rows.length * rowH + 18
  const sx = (v: number) => nameW + (v / max) * (W - nameW - 34)
  const [hover, setHover] = useState<number | null>(null)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none" role="img" aria-label={label}>
      <rect x={sx(band[0])} y={0} width={sx(band[1]) - sx(band[0])} height={H - 18} fill="#E8EEF1" opacity="0.06" />
      <line x1={sx(band[0])} x2={sx(band[0])} y1={0} y2={H - 18} stroke="#36536E" />
      <line x1={sx(band[1])} x2={sx(band[1])} y1={0} y2={H - 18} stroke="#36536E" />
      <text x={sx(band[0])} y={H - 4} fontSize="10" fill={AXIS_TEXT} textAnchor="middle">{band[0]}</text>
      <text x={sx(band[1])} y={H - 4} fontSize="10" fill={AXIS_TEXT} textAnchor="middle">{band[1]}</text>
      {rows.map((r, i) => {
        const y = i * rowH + 8
        const w = Math.max(0, sx(r.v) - nameW)
        const rr = Math.min(4, w / 2)
        const d = w > 0 ? `M${nameW},${y}H${nameW + w - rr}Q${nameW + w},${y} ${nameW + w},${y + rr}V${y + 14 - rr}Q${nameW + w},${y + 14} ${nameW + w - rr},${y + 14}H${nameW}Z` : ''
        return (
          <g key={r.name} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} opacity={hover === null || hover === i ? 1 : 0.55}>
            <text x={0} y={y + 11} fontSize="12" fill="#E8EEF1">{r.name}</text>
            {d && <path d={d} fill="#C98F0A" />}
            <text x={nameW + w + 6} y={y + 11} fontSize="11.5" fill="#E8EEF1" fontWeight="700" className="tnum">{fmt(r.v)}</text>
          </g>
        )
      })}
    </svg>
  )
}

/** session-over-session strength change, diverging around 0 */
export function DeltaColumns({ items, label }: { items: { label: string; v: number }[]; label: string }) {
  const W = 340
  const H = 140
  const pad = { l: 8, r: 8, t: 18, b: 18 }
  const m = Math.max(0.03, ...items.map((i) => Math.abs(i.v)))
  const mid = pad.t + (H - pad.t - pad.b) / 2
  const sy = (v: number) => mid - (v / m) * ((H - pad.t - pad.b) / 2)
  const n = Math.max(items.length, 10)
  const slot = (W - pad.l - pad.r) / n
  const bw = Math.min(22, slot - 4)
  const [hover, setHover] = useState<number | null>(null)
  const pct = (v: number) => `${v > 0 ? '+' : ''}${(v * 100).toLocaleString('it-IT', { maximumFractionDigits: 1 })}%`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none" role="img" aria-label={label}>
      <line x1={pad.l} x2={W - pad.r} y1={mid} y2={mid} stroke="#5E778C" />
      {items.map((it, i) => {
        const x = pad.l + i * slot + (slot - bw) / 2
        const y = sy(it.v)
        const top = Math.min(y, mid)
        const h = Math.max(1, Math.abs(y - mid))
        const show = hover === i || i === items.length - 1
        return (
          <g key={i} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
            <rect x={pad.l + i * slot} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
            <rect x={x} y={top} width={bw} height={h} rx={Math.min(4, h / 2)} fill={it.v >= 0 ? '#C98F0A' : '#35A9C6'} />
            {show && (
              <g>
                <text x={x + bw / 2} y={it.v >= 0 ? top - 5 : top + h + 12} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#E8EEF1" className="tnum">{pct(it.v)}</text>
                <text x={x + bw / 2} y={H - 3} textAnchor="middle" fontSize="9.5" fill={AXIS_TEXT}>{it.label}</text>
              </g>
            )}
          </g>
        )
      })}
    </svg>
  )
}

