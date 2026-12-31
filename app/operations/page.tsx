'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase as db } from '@/lib/supabase'
import { addDays, daysBetween, pretty, ymd } from '@/lib/marketing'
import Shell from '@/components/Shell'
import BannerMedia from '@/components/BannerMedia'
import DayPicker, { dayLabel } from '@/components/DayPicker'
import { changedFields, useConfirm, type FieldValue } from '@/components/ConfirmDialog'

type Done = { id: string; done_on: string }
type Task = { id: string; name: string; every_days: number; start_date: string; log: Done[] }
type Draft = { id: string | null; name: string; every: string; start: string; hasLog: boolean }

const everyLabel = (n: number) => n === 1 ? 'Every day' : `Every ${n} days`
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
// The next due day counts from the last time the task was really done, not from the day it was planned.
const dueOf = (t: Pick<Task, 'every_days' | 'start_date' | 'log'>) => t.log[0] ? addDays(t.log[0].done_on, t.every_days) : t.start_date
const fields = (d: Draft): FieldValue[] => [['Task', d.name.trim()], ['Repeat', everyLabel(Number(d.every)), d.every], ['First Due', dayLabel(d.start), d.start]]
const isMissingTable = (e: { code?: string }) => e.code === 'PGRST205' || e.code === '42P01'

export default function Operations() {
  const [today, setToday] = useState(() => ymd(new Date()))
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [tableReady, setTableReady] = useState(true)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [opened, setOpened] = useState<Draft | null>(null)
  const [formError, setFormError] = useState('')
  const { ask, confirmChange, dialog } = useConfirm()

  const load = useCallback(async () => {
    setToday(ymd(new Date()))
    const { data, error } = await db.from('operations_tasks').select('id,name,every_days,start_date').is('deleted_at', null).order('created_at')
    if (error) { if (isMissingTable(error)) setTableReady(false); else setMsg(error.message); setLoading(false); return }
    // The last few times for each task: enough for the due day and the short history.
    const logs = await Promise.all((data || []).map(t => db.from('operations_log').select('id,done_on').eq('task_id', t.id).order('done_on', { ascending: false }).limit(10)))
    const failed = logs.find(l => l.error)?.error
    if (failed) { setMsg(failed.message); setLoading(false); return }
    setTableReady(true)
    setTasks((data || []).map((t, i) => ({ ...t, log: (logs[i].data || []) as Done[] })))
    setLoading(false)
  }, [])
  // Several phones share this list, so refresh it whenever someone comes back to the page.
  useEffect(() => {
    void load()
    const onShow = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  async function save(run: () => PromiseLike<{ error: { message: string; code?: string } | null }>, done: string) {
    setBusy(true); setMsg('')
    const { error } = await run()
    // 23505: another phone already ticked this task today, which is the result we wanted.
    const ok = !error || error.code === '23505'
    if (ok) await load()
    setMsg(ok ? done : error!.message)
    setBusy(false)
    return ok
  }
  async function markDone(t: Task) {
    const day = ymd(new Date())
    if (!await confirmChange(t.name, [{ label: 'Done', from: t.log[0] ? pretty(t.log[0].done_on) : 'Not yet', to: `Today, ${pretty(day)}` }, { label: 'Next Due', from: pretty(dueOf(t)), to: pretty(addDays(day, t.every_days)) }])) return
    await save(() => db.from('operations_log').insert({ task_id: t.id, done_on: day }), `${t.name} is done. Next due ${pretty(addDays(day, t.every_days))}.`)
  }
  async function undo(t: Task) {
    const back = dueOf({ ...t, log: t.log.slice(1) })
    if (!await confirmChange(t.name, [{ label: 'Done Today', from: 'Yes', to: 'No' }, { label: 'Next Due', from: pretty(dueOf(t)), to: pretty(back) }])) return
    await save(() => db.from('operations_log').delete().eq('id', t.log[0].id), `${t.name} is back on the list.`)
  }
  async function remove(d: Draft) {
    if (await ask({ title: 'Delete task?', text: `“${opened?.name}” will be removed from the list for everyone.`, actions: [{ value: 'delete', label: 'Delete Task', kind: 'danger' }], cancelLabel: 'Cancel' }) !== 'delete') return
    if (await save(() => db.from('operations_tasks').update({ deleted_at: new Date().toISOString() }).eq('id', d.id!), `${opened?.name} deleted.`)) setDraft(null)
  }

  function open(t?: Task) {
    const d: Draft = t ? { id: t.id, name: t.name, every: String(t.every_days), start: t.start_date, hasLog: !!t.log.length } : { id: null, name: '', every: '2', start: today, hasLog: false }
    setDraft(d); setOpened(d); setFormError('')
  }
  async function close() {
    if (draft && opened && changedFields(fields(opened), fields(draft)).length && await ask({ title: 'Discard changes?', text: 'This task has not been saved.', actions: [{ value: 'discard', label: 'Discard', kind: 'danger' }], cancelLabel: 'Keep Editing' }) !== 'discard') return
    setDraft(null)
  }
  async function submit() {
    if (!draft || !opened) return
    const name = draft.name.trim(), every = Number(draft.every)
    if (!name) { setFormError('Enter the task name.'); return }
    if (!Number.isInteger(every) || every < 1 || every > 365) { setFormError('Repeat must be a whole number from 1 to 365 days.'); return }
    const row = { name, every_days: every, start_date: draft.start }
    if (draft.id) {
      const changes = changedFields(fields(opened), fields(draft))
      if (!changes.length) { setDraft(null); return }
      if (!await confirmChange(opened.name, changes)) return
    }
    const ok = await save(() => draft.id ? db.from('operations_tasks').update(row).eq('id', draft.id) : db.from('operations_tasks').insert(row), `${name} saved.`)
    if (ok) setDraft(null); else setFormError('The task could not be saved. Please try again.')
  }

  const list = tasks.map(t => { const due = dueOf(t); return { t, due, left: daysBetween(today, due), doneToday: t.log[0]?.done_on === today } }).sort((a, b) => a.due.localeCompare(b.due))
  const overdue = list.filter(x => x.left < 0).length
  const next = list.find(x => x.left > 0)

  return <Shell active="Operations">
    <div className="top pageBanner"><BannerMedia focus="center 45%" page="operations" />
      <div><div className="title">Operations</div><div className="sub">Daily shop tasks, and when each one is due again.</div></div>
      <div className="bannerActions"><button className="primary" onClick={() => open()} disabled={!tableReady || loading}>+ New Task</button><Link className="btn bannerAside" href="/">← Dashboard</Link></div>
    </div>
    {msg && <div className="msg" role="status">{msg}</div>}
    {!tableReady ? <div className="mkSetup"><strong>One-time setup needed.</strong> Run the Operations SQL once in Supabase, then refresh this page.</div> : <>
      <section className="mkKpis opKpis">
        <div><span>Due Today</span><b>{loading ? '—' : list.filter(x => x.left === 0).length}</b><small>{overdue ? `Plus ${overdue} overdue` : 'Nothing overdue'}</small></div>
        <div><span>Done Today</span><b>{loading ? '—' : list.filter(x => x.doneToday).length}</b><small>{next ? `Next: ${next.t.name}, ${pretty(next.due)}` : 'Nothing coming up'}</small></div>
      </section>
      <section className="card mkCard">
        <div className="mkIntro"><h2>Tasks</h2><p className="sub">Tap Mark Done after finishing a task. The next due day counts from the day it was done.</p></div>
        {loading ? <div className="emptyState">Loading tasks…</div> : list.length ? <div className="mkList">{list.map(({ t, due, left, doneToday }) => <article key={t.id} className={`opRow ${left <= 0 ? 'isDue' : ''}`}>
          <div className="mkWho"><strong>{t.name}</strong><span>{everyLabel(t.every_days)}</span></div>
          <div className="mkWhen"><b className={left < 0 ? 'opLate' : ''}>{left < 0 ? `Overdue by ${days(-left)}` : left === 0 ? 'Due Today' : `Due in ${days(left)}`}</b><span>{pretty(due)}</span></div>
          <div className="opLast">{doneToday ? <span className="mkStatus is-booked">Done Today</span> : <span>Last done: {t.log[0] ? pretty(t.log[0].done_on) : 'not yet'}</span>}
            {t.log.length > 1 && <details><summary>History</summary>{t.log.map(l => <span key={l.id}>{pretty(l.done_on, true)}</span>)}</details>}</div>
          <div className="mkActions">{doneToday ? <button className="btn" disabled={busy} onClick={() => undo(t)}>Undo</button> : <button className={left <= 0 ? 'primary' : 'btn'} disabled={busy} onClick={() => markDone(t)}>Mark Done</button>}<button className="btn" disabled={busy} aria-label={`Edit ${t.name}`} onClick={() => open(t)}>Edit</button></div>
        </article>)}</div> : <div className="emptyState">No tasks yet. Tap + New Task to add the first one.</div>}
      </section>
    </>}
    {draft && <div className="modalBackdrop" onMouseDown={e => { if (e.target === e.currentTarget) void close() }} onKeyDown={e => { if (e.key === 'Escape' && !(e.target as Element).closest('dialog')) void close() }}>
      <form className="modal card smallModal" role="dialog" aria-modal="true" aria-labelledby="opTitle" noValidate onSubmit={e => { e.preventDefault(); void submit() }}>
        <div className="modalHead"><h2 id="opTitle">{draft.id ? 'Edit Task' : 'New Task'}</h2><button type="button" aria-label="Close" onClick={() => void close()}>✕</button></div>
        <div className="form">
          <div className="field full"><label>Task Name</label><input autoFocus={!draft.id} value={draft.name} maxLength={80} placeholder="e.g. 换水" onChange={e => setDraft({ ...draft, name: e.target.value })} /></div>
          <div className="field full"><label>Repeat Every (Days)</label><input inputMode="numeric" value={draft.every} onChange={e => setDraft({ ...draft, every: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
            <div className="segmented opEvery" role="group" aria-label="Quick choice">{[1, 2, 3, 7].map(n => <button type="button" key={n} className={draft.every === String(n) ? 'on' : ''} aria-pressed={draft.every === String(n)} onClick={() => setDraft({ ...draft, every: String(n) })}>{days(n)}</button>)}</div></div>
          {!draft.hasLog && <div className="field full"><span className="opFieldName">First Due: {dayLabel(draft.start)}</span><DayPicker value={draft.start} label="First due day" onPick={start => setDraft({ ...draft, start })} /></div>}
        </div>
        {formError && <div className="msg" role="alert">{formError}</div>}
        <div className="modalActions">{draft.id && <button type="button" className="danger" disabled={busy} onClick={() => remove(draft)}>Delete</button>}<button type="button" className="btn" onClick={() => void close()}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save Task'}</button></div>
      </form>
    </div>}
    {dialog}
  </Shell>
}
