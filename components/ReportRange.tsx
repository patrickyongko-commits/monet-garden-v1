'use client'
import type { ReactNode } from 'react'

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const bounds = (offset: number) => {
  const n = new Date()
  return [local(new Date(n.getFullYear(), n.getMonth() + offset, 1)), local(new Date(n.getFullYear(), n.getMonth() + offset + 1, 0))]
}

// One reporting-period control for every report page:
// quick periods as a segmented control, then From / To and any extra filters.
export default function ReportRange({
  from, to, setFrom, setTo, allowAll = false, title = 'Reporting Period', sub, children, summary, actions,
}: {
  from: string; to: string; setFrom: (v: string) => void; setTo: (v: string) => void
  allowAll?: boolean; title?: string; sub?: string; children?: ReactNode; summary?: ReactNode; actions?: ReactNode
}) {
  const [thisFirst, thisLast] = bounds(0)
  const [lastFirst, lastLast] = bounds(-1)
  const today = local(new Date())
  const active =
    from === thisFirst && (to === today || to === thisLast) ? 'this'
      : from === lastFirst && to === lastLast ? 'last'
      : !from && !to ? 'all'
      : 'custom'
  const options: [string, string, () => void][] = [
    ['this', 'This Month', () => { setFrom(thisFirst); setTo(today) }],
    ['last', 'Last Month', () => { setFrom(lastFirst); setTo(lastLast) }],
  ]
  if (allowAll) options.push(['all', 'All Dates', () => { setFrom(''); setTo('') }])

  return (
    <section className="card reportRangeCard">
      <div className="reportRangeHead">
        <div>
          <h2>{title}</h2>
          {sub && <div className="sub">{sub}</div>}
        </div>
        <div className="segmented" role="group" aria-label="Quick period">
          {options.map(([key, label, pick]) => (
            <button key={key} type="button" className={active === key ? 'on' : ''} aria-pressed={active === key} onClick={pick}>{label}</button>
          ))}
          <button type="button" className={active === 'custom' ? 'on' : ''} aria-pressed={active === 'custom'} disabled={active !== 'custom'} tabIndex={-1}>Custom</button>
        </div>
      </div>
      <div className="reportRangeFields">
        <label className="field"><span>From</span><input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} /></label>
        <label className="field"><span>To</span><input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} /></label>
        {children}
      </div>
      {summary && <div className="reportRangeSummary">{summary}</div>}
      {actions && <div className="reportRangeActions">{actions}</div>}
    </section>
  )
}
