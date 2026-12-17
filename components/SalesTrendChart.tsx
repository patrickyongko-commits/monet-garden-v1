'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatRM } from '@/lib/format'

export type TrendRow = { month: string; florist: number; delivery: number }

type Props = {
  rows: TrendRow[]            // months to plot, oldest first
  currentMonth: string        // 'YYYY-MM' of today
  dayOfMonth: number          // today's day number
  daysInMonth: number         // days in the current month
}

const PAD_R = 18, PAD_T = 16, PAD_B = 34
const kpiRM = (v: number) => 'RM ' + Math.round(v).toLocaleString('en-MY')
const monthName = (m: string, style: 'short' | 'long' = 'short') =>
  new Date(m + '-01T00:00:00').toLocaleDateString('en-MY', { month: style, ...(style === 'long' ? { year: 'numeric' } : {}) })
const kLabel = (v: number) => (v >= 1000 ? `RM ${Math.round(v / 1000)}k` : `RM ${Math.round(v)}`)

// Smooth line through points without overshooting the data (monotone cubic, Fritsch–Carlson),
// so a peak is drawn exactly at the month's value and never above or below it.
function smoothPath(pts: [number, number][]) {
  const n = pts.length
  if (n < 2) return n ? `M${pts[0][0]},${pts[0][1]}` : ''
  const dx: number[] = [], m: number[] = [], t: number[] = new Array(n).fill(0)
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i] }
  t[0] = m[0]; t[n - 1] = m[n - 2]
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i])
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3
    d += ` C${pts[i][0] + h},${pts[i][1] + t[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - t[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`
  }
  return d
}

// Axis top that gives four round steps (RM 5k, 10k, 15k, 20k …).
function niceTop(max: number) {
  const raw = max / 4, mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 2.5, 5, 10].map(f => f * mag).find(s => s >= raw) || 10 * mag
  return step * 4
}

export default function SalesTrendChart({ rows, currentMonth, dayOfMonth, daysInMonth }: Props) {
  const [view, setView] = useState<'channel' | 'total'>('channel')
  const [hover, setHover] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  // Draw at the real on-screen width so labels stay 12px on a phone instead of shrinking with the picture.
  const [W, setW] = useState(900)
  useEffect(() => {
    const el = wrapRef.current; if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(el); return () => ro.disconnect()
  }, [])
  const H = W < 560 ? 230 : 280
  const PAD_L = W < 560 ? 46 : 56

  const data = useMemo(() => rows.map(r => ({ ...r, total: r.florist + r.delivery })), [rows])
  const lastIsCurrent = data.length > 0 && data[data.length - 1].month === currentMonth && dayOfMonth < daysInMonth
  // Pace: this month's sales so far, spread over the whole month. Shown only as a clearly-marked estimate.
  const pace = lastIsCurrent && dayOfMonth > 0 ? (data[data.length - 1].total / dayOfMonth) * daysInMonth : null

  const plotN = data.length + (view === 'total' && pace !== null ? 1 : 0)
  const maxV = Math.max(1, ...data.map(d => (view === 'total' ? d.total : Math.max(d.florist, d.delivery))), view === 'total' && pace ? pace : 0)
  const niceMax = niceTop(maxV * 1.05)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => f * niceMax)
  const x = (i: number) => (plotN <= 1 ? (PAD_L + W - PAD_R) / 2 : PAD_L + (i / (plotN - 1)) * (W - PAD_L - PAD_R))
  const y = (v: number) => PAD_T + (1 - v / niceMax) * (H - PAD_T - PAD_B)
  const base = y(0)

  const series = view === 'channel'
    ? [{ key: 'florist' as const, label: 'Florist Sales', cls: 'wine', area: true }, { key: 'delivery' as const, label: 'Outstation Sales', cls: 'gold', area: false }]
    : [{ key: 'total' as const, label: 'Total Sales', cls: 'wine', area: true }]

  function pathsFor(key: 'florist' | 'delivery' | 'total') {
    const pts = data.map((d, i) => [x(i), y(d[key])] as [number, number])
    const solidPts = lastIsCurrent ? pts.slice(0, -1) : pts
    const solid = smoothPath(solidPts)
    const last = pts[pts.length - 1]
    const dashed = lastIsCurrent && pts.length >= 2 ? `M${pts[pts.length - 2][0]},${pts[pts.length - 2][1]} L${last[0]},${last[1]}` : ''
    // The area follows exactly what is drawn: the smooth part, then the straight dashed segment.
    const top = solidPts.length >= 2 ? solid : solidPts.length ? `M${solidPts[0][0]},${solidPts[0][1]}` : ''
    const area = pts.length >= 2 ? `${top}${lastIsCurrent ? ` L${last[0]},${last[1]}` : ''} L${last[0]},${base} L${pts[0][0]},${base} Z` : ''
    return { pts, solid, dashed, area }
  }

  // KPIs
  const ytd = data.reduce((n, d) => n + d.total, 0)
  const best = data.reduce<null | (typeof data)[number]>((b, d) => (!b || d.total > b.total ? d : b), null)

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const r = svgRef.current?.getBoundingClientRect(); if (!r) return
    const px = ((e.clientX - r.left) / r.width) * W
    let idx = 0, bestD = Infinity
    for (let i = 0; i < data.length; i++) { const d = Math.abs(x(i) - px); if (d < bestD) { bestD = d; idx = i } }
    setHover(idx)
  }

  const h = hover !== null ? data[hover] : null
  const prev = hover !== null && hover > 0 ? data[hover - 1] : null
  const change = h && prev && prev.total > 0 && !(lastIsCurrent && hover === data.length - 1) ? ((h.total - prev.total) / prev.total) * 100 : null

  return <div className="trend2">
    <div className="trend2Kpis">
      <div><span>Sales in View</span><b>{kpiRM(ytd)}</b><small>Florist + outstation</small></div>
      <div><span>Best Month</span><b>{best ? kpiRM(best.total) : '—'}</b><small>{best ? monthName(best.month, 'long') : 'No sales yet'}</small></div>
      {lastIsCurrent && <div><span>{monthName(currentMonth, 'long').split(' ')[0]} so far</span><b>{kpiRM(data[data.length - 1].total)}</b><small>1–{dayOfMonth} {monthName(currentMonth)}</small></div>}
      {pace !== null && <div><span>Month-end pace</span><b>≈ {kpiRM(Math.round(pace / 100) * 100)}</b><small>Estimate if the daily rate holds</small></div>}
    </div>

    <div className="trend2Bar">
      <div className="trend2Legend">
        {series.map(s => <span key={s.key}><i className={`sw ${s.cls}`} />{s.label}</span>)}
        {view === 'total' && pace !== null && <span><i className="sw pace" />Month-end pace (estimate)</span>}
      </div>
      <div className="segmented" role="group" aria-label="Chart view">
        <button type="button" className={view === 'channel' ? 'on' : ''} aria-pressed={view === 'channel'} onClick={() => setView('channel')}>By Channel</button>
        <button type="button" className={view === 'total' ? 'on' : ''} aria-pressed={view === 'total'} onClick={() => setView('total')}>Total</button>
      </div>
    </div>

    <div className="trend2Plot" ref={wrapRef}>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Monthly sales: ${data.map(d => `${monthName(d.month)} ${formatRM(d.total)}`).join(', ')}`}
        onMouseMove={onMove} onMouseLeave={() => setHover(null)} onTouchStart={e => { const t = e.touches[0]; onMove({ clientX: t.clientX } as any) }}>
        {ticks.map(t => <g key={t}><line x1={PAD_L} x2={W - PAD_R} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} /><text x={PAD_L - 8} y={y(t) + 4} textAnchor="end" className="tick">{kLabel(t)}</text></g>)}
        {series.map(s => { const p = pathsFor(s.key); return <g key={s.key} className={`s ${s.cls}`}>
          {s.area && <path d={p.area} className="area" />}
          <path d={p.solid} className="line" />
          {p.dashed && <path d={p.dashed} className="line dashed" />}
          {p.pts.map(([px, py], i) => <circle key={i} cx={px} cy={py} r={hover === i ? 6 : 4} className="dot" />)}
        </g> })}
        {view === 'total' && pace !== null && data.length > 0 && <g className="s pace">
          <path d={`M${x(data.length - 1)},${y(data[data.length - 1].total)} L${x(data.length)},${y(pace)}`} className="line dotted" />
          <circle cx={x(data.length)} cy={y(pace)} r={5} className="hollow" />
        </g>}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD_T} y2={base} className="cross" />}
        {data.map((d, i) => <text key={d.month} x={x(i)} y={H - 10} textAnchor={i === data.length - 1 && !(view === 'total' && pace !== null) ? 'end' : i === 0 ? 'start' : 'middle'} className="tick">{monthName(d.month)}{lastIsCurrent && i === data.length - 1 && W >= 560 ? ' (so far)' : ''}</text>)}
        {view === 'total' && pace !== null && <text x={x(data.length)} y={H - 10} textAnchor="end" className="tick">Pace</text>}
      </svg>
      {h && hover !== null && <div className="trend2Tip" style={{ left: `${Math.min(W - (W < 560 ? 88 : 104), Math.max(W < 560 ? 88 : 104, x(hover)))}px` }}>
        <b>{monthName(h.month, 'long')}{lastIsCurrent && hover === data.length - 1 ? ` · 1–${dayOfMonth}` : ''}</b>
        <span><i className="sw wine" />Florist <em>{formatRM(h.florist)}</em></span>
        <span><i className="sw gold" />Outstation <em>{formatRM(h.delivery)}</em></span>
        <span className="tot">Total <em>{formatRM(h.total)}</em></span>
        {change !== null && <span className={change >= 0 ? 'up' : 'down'}>{change >= 0 ? '+' : ''}{change.toFixed(1)}% vs {monthName(prev!.month)}</span>}
      </div>}
    </div>
    {lastIsCurrent && <p className="trend2Note">Dashed line = this month so far (1–{dayOfMonth} {monthName(currentMonth)}).{view === 'total' && pace !== null ? ' Hollow point = estimate, not actual sales.' : ''}</p>}
    {!data.length && <div className="emptyState">No sales in this period yet.</div>}
  </div>
}
