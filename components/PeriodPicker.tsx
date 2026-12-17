'use client'
import { useState } from 'react'

const pad = (n: number) => String(n).padStart(2, '0')
const monthKey = (offset = 0) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}` }
export const monthRange = (m: string): [string, string] => {
  const [y, mo] = m.split('-').map(Number)
  return [`${m}-01`, `${m}-${pad(new Date(y, mo, 0).getDate())}`]
}
export const monthLabel = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString('en-MY', { month: 'long', year: 'numeric' })
export const defaultPeriod = (): [string, string] => monthRange(monthKey(0))
export function periodLabel(from: string, to: string) {
  if (!from && !to) return 'All Dates'
  const m = from.slice(0, 7)
  if (from && to && monthRange(m)[0] === from && monthRange(m)[1] === to) return monthLabel(m)
  const f = (s: string) => s ? new Date(s + 'T00:00:00').toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '…'
  return `${f(from)} – ${f(to)}`
}

// One click: This Month · Last Month · (All Dates) · Custom Dates (From / To).
export default function PeriodPicker({ from, to, onChange, allowAll = false, label = 'Period' }: {
  dates?: (string | null | undefined)[]; from: string; to: string; onChange: (from: string, to: string) => void; allowAll?: boolean; label?: string; id?: string
}) {
  const [thisA, thisB] = monthRange(monthKey(0))
  const [lastA, lastB] = monthRange(monthKey(-1))
  const [custom, setCustom] = useState(false)
  const active = custom ? 'custom'
    : from === thisA && to === thisB ? 'this'
    : from === lastA && to === lastB ? 'last'
    : (!from && !to && allowAll) ? 'all' : 'custom'
  const opts: [string, string, () => void][] = [
    ['this', 'This Month', () => { setCustom(false); onChange(thisA, thisB) }],
    ['last', 'Last Month', () => { setCustom(false); onChange(lastA, lastB) }],
  ]
  if (allowAll) opts.push(['all', 'All Dates', () => { setCustom(false); onChange('', '') }])
  opts.push(['custom', 'Custom Dates', () => { setCustom(true); if (!from && !to) onChange(thisA, thisB) }])
  return (
    <div className="periodPicker">
      <div className="field"><span>{label}</span>
        <div className="segmented periodSeg" role="group" aria-label={label}>
          {opts.map(([k, l, pick]) => <button key={k} type="button" className={active === k ? 'on' : ''} aria-pressed={active === k} onClick={pick}>{l}</button>)}
        </div>
      </div>
      {active === 'custom' && <>
        <label className="field"><span>From</span><input type="date" value={from} max={to || undefined} onChange={e => onChange(e.target.value, to)} /></label>
        <label className="field"><span>To</span><input type="date" value={to} min={from || undefined} onChange={e => onChange(from, e.target.value)} /></label>
      </>}
    </div>
  )
}
