'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { formatRM } from '@/lib/format'
import Shell from '@/components/Shell'
import BannerMedia from '@/components/BannerMedia'
import { RECURRING, buildReview, defaultReviewTemplate, type ReviewLang, addDays, customerKey, daysBetween, festivalsFor, norm, pretty, templates, waLink, waNumber, ymd, type Festival } from '@/lib/marketing'

const db = supabase
type Order = { id: string; order_date: string; collection_date: string | null; customer_name: string | null; customer_phone: string | null; occasion: string | null; order_type: string | null; other_item_type: string | null; amount: number | null; quantity?: number | null; status: string; customer_source: string | null }
type Follow = { follow_key: string; status: 'contacted' | 'booked' | 'skipped'; note?: string | null; updated_at?: string }
type Tab = 'occasions' | 'reviews' | 'winback' | 'festivals' | 'top' | 'channels'

const itemOf = (o: Order) => o.order_type === 'Others' ? (o.other_item_type || 'flowers') : (o.order_type || 'flowers')
const dateOf = (o: Order) => (o.collection_date || o.order_date || '').slice(0, 10)
const firstName = (n?: string | null) => norm(n).replace(/^(mr|mrs|ms|miss|dr)\.?\s+/i, '') || 'there'
const statusText: Record<string, string> = { contacted: 'Contacted', booked: 'Booked', skipped: 'Skipped' }
const REVIEW_KEY = 'setting:review_url'
const REVIEW_TPL_KEY = 'setting:review_template'

export default function Marketing() {
  const today = ymd(new Date())
  const [orders, setOrders] = useState<Order[]>([])
  const [follows, setFollows] = useState<Record<string, Follow>>({})
  const [tableReady, setTableReady] = useState(true)
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState('')
  const [tab, setTab] = useState<Tab>('occasions')
  const [showDone, setShowDone] = useState(false)
  const [winbackDays, setWinbackDays] = useState(90)
  const [openFestival, setOpenFestival] = useState<string | null>(null)
  const [reviewUrl, setReviewUrl] = useState('')
  const [reviewDraft, setReviewDraft] = useState('')
  const [reviewLang, setReviewLang] = useState<ReviewLang>('en')
  const [tplSaved, setTplSaved] = useState('')
  const [tplDraft, setTplDraft] = useState('')
  const [showTpl, setShowTpl] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [queue, setQueue] = useState<{ key: string; phone: string | null; name: string | null; text: string }[] | null>(null)
  const [qi, setQi] = useState(0)
  useEffect(() => { const l = localStorage.getItem('mg:reviewLang'); if (l === 'en' || l === 'zh' || l === 'both') setReviewLang(l) }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const since = addDays(today, -800)
      const rows: Order[] = []
      for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from('orders').select('id,order_date,collection_date,customer_name,customer_phone,occasion,order_type,other_item_type,amount,quantity,status,customer_source').is('deleted_at', null).gte('order_date', since).order('order_date', { ascending: true }).range(from, from + 999)
        if (error) { if (alive) setMsg(error.message); break }
        rows.push(...((data || []) as Order[]))
        if (!data || data.length < 1000) break
      }
      const { data: f, error: fErr } = await db.from('marketing_followups').select('*')
      if (!alive) return
      setOrders(rows)
      if (fErr) setTableReady(false)
      else {
        const map: Record<string, Follow> = {}
        ;(f || []).forEach((x: any) => { map[x.follow_key] = x })
        setFollows(map)
        const url = (f || []).find((x: any) => x.follow_key === REVIEW_KEY)?.note || ''
        setReviewUrl(url); setReviewDraft(url)
        const tpl = (f || []).find((x: any) => x.follow_key === REVIEW_TPL_KEY)?.note || ''
        setTplSaved(tpl); setTplDraft(tpl)
      }
      setLoading(false)
    })()
    return () => { alive = false }
  }, [today])

  // Walk-in CASH SALE orders without a phone are not a real customer to follow up.
  const live = useMemo(() => orders.filter(o => o.status !== 'cancelled' && (o.customer_name || o.customer_phone) && !(norm(o.customer_name).toUpperCase() === 'CASH SALE' && !o.customer_phone)), [orders])
  const byCustomer = useMemo(() => {
    const m = new Map<string, Order[]>()
    live.forEach(o => { const k = customerKey(o); if (!m.has(k)) m.set(k, []); m.get(k)!.push(o) })
    return m
  }, [live])

  async function setStatus(key: string, status: Follow['status'] | null, meta: { kind: string; name?: string | null; phone?: string | null }) {
    if (!tableReady) { setMsg('Follow-up tracking is not set up yet. Run the setup SQL once, then statuses will save for the whole team.'); return }
    const prev = follows[key]
    if (status === null) {
      setFollows(f => { const c = { ...f }; delete c[key]; return c })
      const { error } = await db.from('marketing_followups').delete().eq('follow_key', key)
      if (error) { setMsg(error.message); if (prev) setFollows(f => ({ ...f, [key]: prev })) }
      return
    }
    setFollows(f => ({ ...f, [key]: { follow_key: key, status } }))
    const { data: { user } } = await db.auth.getUser()
    const { error } = await db.from('marketing_followups').upsert({ follow_key: key, kind: meta.kind, customer_name: meta.name || null, customer_phone: meta.phone || null, status, updated_at: new Date().toISOString(), updated_by: user?.id || null })
    if (error) { setMsg(error.message); setFollows(f => { const c = { ...f }; if (prev) c[key] = prev; else delete c[key]; return c }) }
  }
  async function saveReviewUrl() {
    const url = reviewDraft.trim()
    if (!tableReady) { setMsg('Run the setup SQL first, then the review link can be saved.'); return }
    const { error } = await db.from('marketing_followups').upsert({ follow_key: REVIEW_KEY, kind: 'setting', status: 'booked', note: url, updated_at: new Date().toISOString() })
    if (error) setMsg(error.message); else { setReviewUrl(url); setMsg('Google review link saved.') }
  }
  function pickLang(l: ReviewLang) { setReviewLang(l); localStorage.setItem('mg:reviewLang', l) }
  const activeTemplate = tplSaved || defaultReviewTemplate(reviewLang)
  const reviewText = (o: Order) => buildReview(activeTemplate, firstName(o.customer_name), itemOf(o), reviewUrl)
  async function saveTemplate(text: string) {
    if (!tableReady) { setMsg('Run the setup SQL first, then the message can be saved.'); return }
    const t = text.trim()
    if (!t) {
      const { error } = await db.from('marketing_followups').delete().eq('follow_key', REVIEW_TPL_KEY)
      if (error) setMsg(error.message); else { setTplSaved(''); setTplDraft(''); setMsg('Back to the standard message.') }
      return
    }
    const { error } = await db.from('marketing_followups').upsert({ follow_key: REVIEW_TPL_KEY, kind: 'setting', status: 'booked', note: t, updated_at: new Date().toISOString() })
    if (error) setMsg(error.message); else { setTplSaved(t); setMsg('Your message is saved.') }
  }
  function startQueue() {
    const list = reviewsShown.filter(x => picked.has(x.key) && waNumber(x.order.customer_phone)).map(x => ({ key: x.key, phone: x.order.customer_phone, name: x.order.customer_name, text: reviewText(x.order) }))
    if (!list.length) { setMsg('Tick at least one customer who has a phone number.'); return }
    setQueue(list); setQi(0)
  }
  function sendQueued() {
    if (!queue) return
    const cur = queue[qi]
    window.open(waLink(cur.phone || '', cur.text), 'mg_whatsapp')
    if (!follows[cur.key]) void setStatus(cur.key, 'contacted', { kind: 'review', name: cur.name, phone: cur.phone })
    setPicked(p => { const n = new Set(p); n.delete(cur.key); return n })
    setQi(qi + 1)
  }
  function sendWhatsApp(key: string, phone: string | null, text: string, meta: { kind: string; name?: string | null }) {
    if (!waNumber(phone)) { setMsg('This customer has no phone number.'); return }
    window.open(waLink(phone || '', text), '_blank', 'noopener')
    if (!follows[key]) void setStatus(key, 'contacted', { ...meta, phone })
  }

  // 1. Occasion follow-ups: birthdays, anniversaries and weddings come round again each year.
  const occasionDates = useMemo(() => {
    const seen = new Map<string, any>()
    live.filter(o => RECURRING.includes(norm(o.occasion))).forEach(o => {
      const base = dateOf(o); if (!base) return
      const occ = norm(o.occasion)
      const mmdd = base.slice(5) === '02-29' ? '02-28' : base.slice(5)
      let due = `${new Date().getFullYear()}-${mmdd}`
      if (daysBetween(today, due) < -7 || due <= base) due = `${Number(due.slice(0, 4)) + 1}-${mmdd}`
      const k = `${customerKey(o)}|${occ}|${mmdd}`
      const prev = seen.get(k)
      if (!prev || prev.base < base) seen.set(k, { key: `occasion:${customerKey(o)}:${occ}:${due}`, order: o, occ, base, due, days: daysBetween(today, due) })
    })
    return [...seen.values()].map(x => {
      const reordered = (byCustomer.get(customerKey(x.order)) || []).some(o => o.id !== x.order.id && o.order_date >= addDays(x.due, -30) && o.order_date <= addDays(x.due, 3))
      return { ...x, reordered }
    }).sort((a, b) => a.due.localeCompare(b.due))
  }, [live, byCustomer, today])
  const occasionsDue = occasionDates.filter(x => x.days <= 30)
  const occasionsShown = occasionsDue.filter(x => showDone || (!follows[x.key] && !x.reordered))

  // 2. Thank-you & review requests: orders completed or collected in the last 7 days.
  const reviewList = useMemo(() => {
    const seen = new Set<string>()
    return live.filter(o => o.status === 'delivered_collected' && dateOf(o) <= today && dateOf(o) >= addDays(today, -7))
      .sort((a, b) => dateOf(b).localeCompare(dateOf(a)))
      .filter(o => { const k = customerKey(o); if (seen.has(k)) return false; seen.add(k); return true })
      .map(o => ({ key: `review:${o.id}`, order: o }))
  }, [live, today])
  const reviewsShown = reviewList.filter(x => showDone || !follows[x.key])

  // 3. Win-back: regulars (2+ orders) who have not ordered for a while.
  const winback = useMemo(() => [...byCustomer.values()].filter(list => list.length >= 2).map(list => {
    const sorted = [...list].sort((a, b) => a.order_date.localeCompare(b.order_date))
    const last = sorted[sorted.length - 1]
    return { key: `winback:${customerKey(last)}:${last.order_date}`, last, count: list.length, total: list.reduce((s, o) => s + Number(o.amount || 0), 0), quiet: daysBetween(last.order_date, today) }
  }).filter(x => x.quiet >= winbackDays && x.quiet <= 400).sort((a, b) => b.total - a.total), [byCustomer, today, winbackDays])
  const winbackShown = winback.filter(x => showDone || !follows[x.key])

  // 4. Festivals in the next 4 months, with last year's numbers and who to invite.
  const festivals = useMemo(() => {
    const y = new Date().getFullYear()
    const all = [...festivalsFor(y), ...festivalsFor(y + 1)].filter(f => f.date >= today && daysBetween(today, f.date) <= 120)
    return all.map(f => {
      const last = festivalsFor(Number(f.date.slice(0, 4)) - 1).find(x => x.key === f.key) as Festival | undefined
      const inWindow = (o: Order, fest?: Festival) => !!fest && ((dateOf(o) >= addDays(fest.date, -7) && dateOf(o) <= fest.date) || (!!fest.occasion && norm(o.occasion) === fest.occasion && dateOf(o).slice(0, 4) === fest.date.slice(0, 4)))
      const lastOrders = live.filter(o => inWindow(o, last))
      const booked = live.filter(o => inWindow(o, f))
      const items = new Map<string, number>(); lastOrders.forEach(o => items.set(itemOf(o), (items.get(itemOf(o)) || 0) + Number(o.quantity ?? 1)))
      const invite = new Map<string, Order>(); lastOrders.forEach(o => invite.set(customerKey(o), o))
      return { f, last, days: daysBetween(today, f.date), lastCount: lastOrders.length, lastSales: lastOrders.reduce((s, o) => s + Number(o.amount || 0), 0), topItems: [...items.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3), bookedCount: booked.length, bookedSales: booked.reduce((s, o) => s + Number(o.amount || 0), 0), invite: [...invite.values()] }
    })
  }, [live, today])

  // 5. Top customers over the last 12 months.
  const top = useMemo(() => {
    const since = addDays(today, -365)
    return [...byCustomer.values()].map(list => {
      const recent = list.filter(o => o.order_date >= since)
      if (!recent.length) return null
      const items = new Map<string, number>(); recent.forEach(o => items.set(itemOf(o), (items.get(itemOf(o)) || 0) + 1))
      const last = recent.reduce((a, b) => a.order_date > b.order_date ? a : b)
      // Cash sales, walk-ins and people without a name or a usable phone number are not customers to thank.
      const who = norm(last.customer_name)
      if (!who || /\bcash\b|walk[\s-]?in|^unknown$|^n\/?a$/i.test(who) || !waNumber(last.customer_phone)) return null
      return { key: `thanks:${customerKey(last)}:${today.slice(0, 4)}`, last, count: recent.length, total: recent.reduce((s, o) => s + Number(o.amount || 0), 0), fav: [...items.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] }
    }).filter(Boolean).sort((a: any, b: any) => b.total - a.total).slice(0, 20) as any[]
  }, [byCustomer, today])
  const repeatRate = useMemo(() => {
    const since = addDays(today, -365)
    const active = [...byCustomer.values()].map(l => l.filter(o => o.order_date >= since).length).filter(n => n > 0)
    return active.length ? Math.round(active.filter(n => n >= 2).length / active.length * 100) : 0
  }, [byCustomer, today])

  // 6. Where orders come from: last 90 days vs the 90 days before.
  const channels = useMemo(() => {
    const a = addDays(today, -90), b = addDays(today, -180)
    const m = new Map<string, { now: number; nowSales: number; before: number }>()
    live.forEach(o => {
      const k = o.customer_source || 'Not recorded'
      if (!m.has(k)) m.set(k, { now: 0, nowSales: 0, before: 0 })
      const r = m.get(k)!
      if (o.order_date > a) { r.now++; r.nowSales += Number(o.amount || 0) } else if (o.order_date > b) r.before++
    })
    const total = [...m.values()].reduce((s, r) => s + r.now, 0) || 1
    return [...m.entries()].map(([name, r]) => ({ name, ...r, share: Math.round(r.now / total * 100), avg: r.now ? r.nowSales / r.now : 0 })).filter(r => r.now || r.before).sort((x, y) => y.now - x.now)
  }, [live, today])

  const nextFestival = festivals[0]
  const nextOccasion = occasionDates.find(x => x.days > 30)
  const tabs: [Tab, string, number?][] = [['occasions', 'Occasions', occasionsDue.filter(x => !follows[x.key] && !x.reordered).length], ['reviews', 'Thank-You & Reviews', reviewList.filter(x => !follows[x.key]).length], ['winback', 'Win-Back', winback.filter(x => !follows[x.key]).length], ['festivals', 'Festivals', festivals.length], ['top', 'Top Customers'], ['channels', 'Channels']]

  const StatusPill = ({ k }: { k: string }) => follows[k] ? <span className={`mkStatus is-${follows[k].status}`}>{statusText[follows[k].status]}</span> : null
  const Actions = ({ k, phone, text, kind, name }: { k: string; phone: string | null; text: string; kind: string; name: string | null }) => (
    <div className="mkActions">
      <button className="whatsapp" onClick={() => sendWhatsApp(k, phone, text, { kind, name })} disabled={!waNumber(phone)}>WhatsApp</button>
      {follows[k]
        ? <button className="btn" onClick={() => setStatus(k, null, { kind })}>Undo</button>
        : <><button className="btn" onClick={() => setStatus(k, 'booked', { kind, name, phone })}>Booked</button><button className="btn" onClick={() => setStatus(k, 'skipped', { kind, name, phone })}>Skip</button></>}
    </div>
  )
  const Who = ({ o }: { o: Order }) => <div className="mkWho"><strong>{o.customer_name || 'No name'}</strong><span>{o.customer_phone || 'No phone'}{o.customer_source ? ` · ${o.customer_source}` : ''}</span></div>

  return <Shell active="Marketing">
    <div className="top pageBanner"><BannerMedia focus="center 45%" page="marketing"/>
      <div><div className="title">Marketing</div><div className="sub">Who to contact this week, and why. Everything comes from your orders.</div></div>
      <div className="bannerActions"><Link className="btn bannerAside" href="/">← Dashboard</Link></div>
    </div>
    {msg && <div className="msg">{msg}</div>}
    {!tableReady && <div className="mkSetup"><strong>One-time setup needed.</strong> Contacted / Booked / Skipped statuses are shared by the whole team, so they need a small table in Supabase. Until it is set up, WhatsApp buttons work but statuses are not saved.</div>}

    <section className="mkKpis">
      <div><span>Occasions Due</span><b>{occasionsDue.filter(x => !follows[x.key] && !x.reordered).length}</b><small>{occasionDates.length} saved dates · {nextOccasion ? `next after that ${pretty(nextOccasion.due)}` : 'next 30 days'}</small></div>
      <div><span>Thank-You & Reviews</span><b>{reviewList.filter(x => !follows[x.key]).length}</b><small>Orders completed in the last 7 days</small></div>
      <div><span>Next Festival</span><b>{nextFestival ? (nextFestival.days === 0 ? 'Today' : `${nextFestival.days} days`) : '—'}</b><small>{nextFestival ? `${nextFestival.f.name} · ${pretty(nextFestival.f.date)}` : 'None in the next 4 months'}</small></div>
      <div><span>Repeat Customers</span><b>{repeatRate}%</b><small>Ordered 2+ times in the last 12 months</small></div>
    </section>

    <section className="card mkCard">
      <div className="mkTabs"><div className="segmented" role="tablist" aria-label="Marketing lists">{tabs.map(([k, label, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}{n ? <i className="mkCount">{n}</i> : null}</button>)}</div>
        {['occasions', 'reviews', 'winback'].includes(tab) && <label className="mkToggle"><input type="checkbox" checked={showDone} onChange={e => setShowDone(e.target.checked)} /> Show Done</label>}
      </div>
      {loading ? <div className="emptyState">Loading customers…</div> : <>

      {tab === 'occasions' && <>
        <div className="mkIntro"><h2>Occasion Reminders</h2><p className="sub">Birthdays, anniversaries and weddings from past orders, due in the next 30 days (or missed in the last week). Message them 1–2 weeks before. Customers who already ordered again are hidden.</p></div>
        {occasionsShown.length ? <div className="mkList">{occasionsShown.map(x => <article key={x.key} className={`mkRow ${x.days <= 7 ? 'isSoon' : ''}`}>
          <div className="mkWhen"><b>{x.days < 0 ? `${-x.days}d ago` : x.days === 0 ? 'Today' : `In ${x.days} days`}</b><span>{pretty(x.due)}</span></div>
          <Who o={x.order} />
          <div className="mkWhat"><span className="mkTag">{x.occ}</span><small>Last time: {itemOf(x.order)} · {formatRM(Number(x.order.amount || 0))} · {pretty(x.base, true)}</small>{x.reordered && <small className="mkGood">Already ordered again</small>}</div>
          <StatusPill k={x.key} />
          <Actions k={x.key} phone={x.order.customer_phone} name={x.order.customer_name} kind="occasion" text={templates.occasion(firstName(x.order.customer_name), x.occ, itemOf(x.order), x.base, x.due)} />
        </article>)}</div>
          : <div className="emptyState">{occasionDates.length ? `Nothing due in the next 30 days. ${occasionDates.length} occasion dates are saved; the next one is ${nextOccasion ? pretty(nextOccasion.due, true) : 'later'}.` : 'No birthday, anniversary or wedding orders yet. Choose the Occasion on each new order and they will appear here a year later.'}</div>}
        {occasionDates.filter(x => x.days > 30).length > 0 && <details className="mkLater"><summary>Coming Up Later ({occasionDates.filter(x => x.days > 30).length})</summary><div className="mkMini">{occasionDates.filter(x => x.days > 30).slice(0, 40).map(x => <div key={x.key}><b>{pretty(x.due, true)}</b><span>{x.order.customer_name} · {x.occ}</span></div>)}</div></details>}
      </>}

      {tab === 'reviews' && <>
        <div className="mkIntro"><h2>Thank-You & Review Requests</h2><p className="sub">Customers whose order was collected or delivered in the last 7 days. A thank-you within a few days, with your Google review link, brings in more reviews.</p></div>
        <div className="mkReviewUrl"><label className="field"><span>Google Review Link</span><input value={reviewDraft} onChange={e => setReviewDraft(e.target.value)} placeholder="Paste your Google Business review link" /></label><button className="btn" onClick={saveReviewUrl} disabled={reviewDraft.trim() === reviewUrl}>Save Link</button></div>
        <div className="mkMsgBox">
          <div className="mkMsgHead"><div><strong>Message</strong><small>{tplSaved ? 'Your own wording' : 'Standard wording'} · each customer sees their own name and item</small></div>
            <div className="mkMsgTools">
              <div className="segmented" role="radiogroup" aria-label="Message language">{([['en', 'English'], ['zh', '中文'], ['both', 'EN + 中文']] as [ReviewLang, string][]).map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={reviewLang === k} className={reviewLang === k && !tplSaved ? 'on' : ''} disabled={!!tplSaved} onClick={() => pickLang(k)}>{label}</button>)}</div>
              <button className="btn" type="button" onClick={() => { setTplDraft(tplSaved || defaultReviewTemplate(reviewLang)); setShowTpl(v => !v) }}>{showTpl ? 'Close' : 'Edit message'}</button>
            </div></div>
          {showTpl && <div className="mkMsgEdit"><label className="field"><span>Your message</span><textarea rows={11} value={tplDraft} onChange={e => setTplDraft(e.target.value)} /></label>
            <small>Type <b>{'{name}'}</b> for the customer’s name, <b>{'{item}'}</b> for what they ordered and <b>{'{link}'}</b> for your Google review link.</small>
            <div className="mkMsgBtns"><button className="primary" type="button" onClick={() => { void saveTemplate(tplDraft); setShowTpl(false) }}>Save Message</button><button className="btn" type="button" onClick={() => { void saveTemplate(''); setShowTpl(false) }}>Use Standard Message</button></div></div>}
          <div className="mkMsgPreview"><span>Preview{reviewsShown[0] ? ` · ${firstName(reviewsShown[0].order.customer_name)}` : ''}</span><p>{buildReview(showTpl ? tplDraft || activeTemplate : activeTemplate, reviewsShown[0] ? firstName(reviewsShown[0].order.customer_name) : 'Mei', reviewsShown[0] ? itemOf(reviewsShown[0].order) : 'bouquet', reviewUrl)}</p></div>
        </div>
        {reviewsShown.length > 0 && <div className="mkPickBar"><label className="mkPickAll"><input type="checkbox" checked={reviewsShown.filter(x => waNumber(x.order.customer_phone)).length > 0 && reviewsShown.filter(x => waNumber(x.order.customer_phone)).every(x => picked.has(x.key))} onChange={e => setPicked(e.target.checked ? new Set(reviewsShown.filter(x => waNumber(x.order.customer_phone)).map(x => x.key)) : new Set())} /> Select all</label><span>{picked.size} selected</span><button className="whatsapp" type="button" disabled={!picked.size} onClick={startQueue}>Send to {picked.size || ''} selected</button></div>}
        {reviewsShown.length ? <div className="mkList">{reviewsShown.map(x => <article key={x.key} className="mkRow">
          <div className="mkWhen"><label className="mkPick"><input type="checkbox" aria-label={`Select ${x.order.customer_name || 'customer'}`} disabled={!waNumber(x.order.customer_phone)} checked={picked.has(x.key)} onChange={e => setPicked(p => { const n = new Set(p); if (e.target.checked) n.add(x.key); else n.delete(x.key); return n })} /><b>{pretty(dateOf(x.order))}</b></label><span>{daysBetween(dateOf(x.order), today) === 0 ? 'Today' : `${daysBetween(dateOf(x.order), today)}d ago`}</span></div>
          <Who o={x.order} />
          <div className="mkWhat"><span className="mkTag">{itemOf(x.order)}</span><small>{formatRM(Number(x.order.amount || 0))}{x.order.occasion ? ` · ${x.order.occasion}` : ''}</small></div>
          <StatusPill k={x.key} />
          <Actions k={x.key} phone={x.order.customer_phone} name={x.order.customer_name} kind="review" text={reviewText(x.order)} />
        </article>)}</div> : <div className="emptyState">No completed orders waiting for a thank-you.</div>}
      </>}

      {tab === 'winback' && <>
        <div className="mkIntro mkIntroRow"><div><h2>Win-Back</h2><p className="sub">Regular customers (2+ orders) who have gone quiet. Sorted by how much they have spent.</p></div>
          <div className="segmented" role="group" aria-label="Quiet for">{[60, 90, 180].map(d => <button key={d} className={winbackDays === d ? 'on' : ''} onClick={() => setWinbackDays(d)}>{d}+ Days</button>)}</div></div>
        {winbackShown.length ? <div className="mkList">{winbackShown.map(x => <article key={x.key} className="mkRow">
          <div className="mkWhen"><b>{x.quiet} days</b><span>since last order</span></div>
          <Who o={x.last} />
          <div className="mkWhat"><span className="mkTag">{x.count} orders · {formatRM(x.total)}</span><small>Last: {itemOf(x.last)} on {pretty(x.last.order_date, true)}</small></div>
          <StatusPill k={x.key} />
          <Actions k={x.key} phone={x.last.customer_phone} name={x.last.customer_name} kind="winback" text={templates.winback(firstName(x.last.customer_name))} />
        </article>)}</div> : <div className="emptyState">No regular customers quiet for {winbackDays}+ days.</div>}
      </>}

      {tab === 'festivals' && <>
        <div className="mkIntro"><h2>Festival Planner</h2><p className="sub">Festivals in the next 4 months, with last year's orders around the same date and the customers to invite. Pre-orders already booked this year are counted from Collection Date.</p></div>
        {festivals.length ? <div className="mkFestivals">{festivals.map(({ f, last, days, lastCount, lastSales, topItems, bookedCount, bookedSales, invite }) => <article key={f.key + f.date} className={`mkFestival ${openFestival === f.key ? 'isOpen' : ''}`}>
          <header><div><span className="eyebrow">{days === 0 ? 'Today' : `In ${days} days`}</span><h3>{f.name}</h3><small>{pretty(f.date, true)}</small></div><div className="mkFestivalNums"><div><span>Booked This Year</span><b>{bookedCount}</b><small>{formatRM(bookedSales)}</small></div><div><span>Last Year</span><b>{lastCount}</b><small>{last ? formatRM(lastSales) : '—'}</small></div></div></header>
          <p className="mkTip">{f.tip}</p>
          {topItems.length > 0 && <p className="mkTop">Best sellers last year: {topItems.map(([n, q]) => `${n} (${q})`).join(', ')}</p>}
          {invite.length ? <><button className="btn" onClick={() => setOpenFestival(openFestival === f.key ? null : f.key)}>{openFestival === f.key ? 'Hide' : 'Show'} Customers to Invite ({invite.length})</button>
            {openFestival === f.key && <div className="mkList mkListTight">{invite.map(o => { const k = `festival:${f.key}:${f.date}:${customerKey(o)}`; return <article key={k} className="mkRow"><Who o={o} /><div className="mkWhat"><small>Last time: {itemOf(o)} · {formatRM(Number(o.amount || 0))}</small></div><StatusPill k={k} /><Actions k={k} phone={o.customer_phone} name={o.customer_name} kind="festival" text={templates.festival(firstName(o.customer_name), f.name, f.date, itemOf(o))} /></article> })}</div>}</>
            : <p className="sub">No orders from last year's {f.name} in the system yet, so there is no invite list. After this year, it will fill in automatically.</p>}
        </article>)}</div> : <div className="emptyState">No festivals in the next 4 months.</div>}
      </>}

      {tab === 'top' && <>
        <div className="mkIntro"><h2>Top Customers · Last 12 Months</h2><p className="sub">Your 20 biggest customers by spend, not counting cash sales or customers without a name or phone number. A personal thank-you keeps them coming back.</p></div>
        <div className="tableWrap"><table className="table mkTable"><thead><tr><th>#</th><th>Customer</th><th>Orders</th><th>Spend</th><th>Favourite</th><th>Last Order</th><th></th></tr></thead><tbody>
          {top.map((x, i) => <tr key={x.key}><td>{i + 1}</td><td><strong>{x.last.customer_name || 'No name'}</strong><br /><small>{x.last.customer_phone || '—'}</small></td><td>{x.count}</td><td>{formatRM(x.total)}</td><td>{x.fav || '—'}</td><td>{pretty(x.last.order_date, true)}</td><td><div className="mkActions"><StatusPill k={x.key} /><button className="whatsapp" disabled={!waNumber(x.last.customer_phone)} onClick={() => sendWhatsApp(x.key, x.last.customer_phone, templates.thanks(firstName(x.last.customer_name)), { kind: 'thanks', name: x.last.customer_name })}>WhatsApp</button></div></td></tr>)}
          {!top.length && <tr><td colSpan={7}><div className="emptyState">No orders in the last 12 months.</div></td></tr>}
        </tbody></table></div>
      </>}

      {tab === 'channels' && <>
        <div className="mkIntro"><h2>Where Orders Come From</h2><p className="sub">Customer Source on each order, last 90 days compared with the 90 days before. Use it to decide where to post and advertise.</p></div>
        <div className="tableWrap"><table className="table mkTable"><thead><tr><th>Source</th><th>Orders (90 Days)</th><th>Share</th><th>Sales</th><th>Avg Order</th><th>Previous 90 Days</th></tr></thead><tbody>
          {channels.map(c => <tr key={c.name}><td><strong>{c.name}</strong></td><td>{c.now}</td><td><div className="mkBar"><i style={{ width: `${c.share}%` }} /><span>{c.share}%</span></div></td><td>{formatRM(c.nowSales)}</td><td>{formatRM(c.avg)}</td><td>{c.before}{c.before ? <small className={c.now >= c.before ? 'mkGood' : 'mkBad'}> {c.now >= c.before ? '▲' : '▼'} {Math.abs(Math.round((c.now - c.before) / c.before * 100))}%</small> : null}</td></tr>)}
        </tbody></table></div>
        {channels.some(c => c.name === 'Not recorded' && c.now > 0) && <p className="sub mkNote">Some orders have no Customer Source. Filling it in on every order makes this table more accurate.</p>}
      </>}
      </>}
    </section>
    {queue && <div className="modalBackdrop" onMouseDown={e => { if (e.currentTarget === e.target) setQueue(null) }}><div className="modal card smallModal mkQueue" role="dialog" aria-modal="true" aria-labelledby="mkQTitle">
      <div className="modalHead"><div><h2 id="mkQTitle">{qi < queue.length ? `Customer ${qi + 1} of ${queue.length}` : 'All done'}</h2><div className="sub">{qi < queue.length ? 'Tap the green button. WhatsApp opens with the message ready. Press Send there, come back and tap again.' : `${queue.length} ${queue.length === 1 ? 'customer was' : 'customers were'} opened in WhatsApp and marked as contacted.`}</div></div><button type="button" aria-label="Close" onClick={() => setQueue(null)}>✕</button></div>
      <div className="mkQProgress" aria-hidden="true"><i style={{ width: `${Math.min(100, (qi / queue.length) * 100)}%` }} /></div>
      {qi < queue.length ? <>
        <div className="mkQWho"><strong>{queue[qi].name || 'No name'}</strong><span>{queue[qi].phone}</span></div>
        <p className="mkQText">{queue[qi].text}</p>
        <div className="modalActions"><button type="button" className="btn" onClick={() => setQi(qi + 1)}>Skip</button><button type="button" className="whatsapp" autoFocus onClick={sendQueued}>{qi === queue.length - 1 ? 'Open WhatsApp (last one)' : 'Open WhatsApp and continue'}</button></div>
        {queue[qi + 1] && <div className="sub mkQNext">Next: {queue[qi + 1].name || queue[qi + 1].phone}</div>}
      </> : <div className="modalActions"><button type="button" className="primary" autoFocus onClick={() => setQueue(null)}>Finish</button></div>}
    </div></div>}
  </Shell>
}
