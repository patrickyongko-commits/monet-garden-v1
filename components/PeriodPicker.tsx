'use client'
import { useMemo, useState } from 'react'

const pad = (n: number) => String(n).padStart(2, '0')
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}` }
export const monthRange = (m: string): [string, string] => {
  const [y, mo] = m.split('-').map(Number)
  return [`${m}-01`, `${m}-${pad(new Date(y, mo, 0).getDate())}`]
}
export const monthLabel = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString('en-MY', { month: 'long', year: 'numeric' })
export const defaultPeriod = (): [string, string] => monthRange(thisMonth())
export function periodLabel(from: string, to: string) {
  if (!from && !to) return 'All Dates'
  const m = from.slice(0, 7)
  if (from && to && monthRange(m)[0] === from && monthRange(m)[1] === to) return monthLabel(m)
  const f = (s: string) => s ? new Date(s + 'T00:00:00').toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '…'
  return `${f(from)} – ${f(to)}`
}

// Month dropdown (current month first, then past months that have records),
// plus "Custom Dates" with From / To, and optionally "All Dates".
export default function PeriodPicker({ dates, from, to, onChange, allowAll = false, label = 'Period', id }: {
  dates: (string | null | undefined)[]; from: string; to: string; onChange: (from: string, to: string) => void; allowAll?: boolean; label?: string; id?: string
}) {
  const months = useMemo(() => {
    const set = new Set<string>([thisMonth()])
    dates.forEach(d => { if (d && d.length >= 7) set.add(d.slice(0, 7)) })
    return [...set].sort().reverse()
  }, [dates])
  const asMonth = months.find(m => { const [a, b] = monthRange(m); return a === from && b === to })
  const [custom, setCustom] = useState(false)
  const value = custom ? 'custom' : asMonth ? asMonth : (!from && !to && allowAll) ? 'all' : 'custom'
  const selId = id || 'period-' + label.replace(/\W+/g, '-').toLowerCase()
  return (
    <div className="periodPicker">
      <label className="field"><span>{label}</span>
        <select id={selId} value={value} onChange={e => {
          const v = e.target.value
          if (v === 'custom') { setCustom(true); if (!from && !to) { const [a, b] = defaultPeriod(); onChange(a, b) } return }
          setCustom(false)
          if (v === 'all') onChange('', '')
          else { const [a, b] = monthRange(v); onChange(a, b) }
        }}>
          {months.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
          {allowAll && <option value="all">All Dates</option>}
          <option value="custom">Custom Dates…</option>
        </select>
      </label>
      {value === 'custom' && <>
        <label className="field"><span>From</span><input type="date" value={from} max={to || undefined} onChange={e => onChange(e.target.value, to)} /></label>
        <label className="field"><span>To</span><input type="date" value={to} min={from || undefined} onChange={e => onChange(from, e.target.value)} /></label>
      </>}
    </div>
  )
}
