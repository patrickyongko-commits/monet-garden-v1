// Marketing helpers: dates, festivals, WhatsApp links and message templates.
import { phoneKey } from '@/lib/delivery'

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parse = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d) }
export const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5)
export const pretty = (s: string, withYear = false) => parse(s).toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) })
export const norm = (v?: string | null) => String(v || '').replace(/[’‘]/g, "'").trim()

// Malaysian numbers: 012-345 6789 → 60123456789 for wa.me links.
export function waNumber(phone?: string | null) {
  let d = String(phone || '').replace(/\D/g, '')
  if (!d) return ''
  if (d.startsWith('0')) d = '6' + d
  else if (d.startsWith('1') && d.length <= 10) d = '60' + d
  return d
}
export const waLink = (phone: string, text: string) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`
export const customerKey = (o: { customer_phone?: string | null; customer_name?: string | null }) =>
  phoneKey(o.customer_phone) || 'name:' + norm(o.customer_name).toLowerCase()

// The Nth weekday of a month (weekday 0 = Sunday).
function nthWeekday(year: number, month: number, weekday: number, n: number) {
  const d = new Date(year, month, 1)
  const shift = (weekday - d.getDay() + 7) % 7
  return new Date(year, month, 1 + shift + 7 * (n - 1))
}
const CNY: Record<number, string> = { 2025: '2025-01-29', 2026: '2026-02-17', 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-03' }

export type Festival = { key: string; name: string; date: string; occasion?: string; tip: string }
export function festivalsFor(year: number): Festival[] {
  const list: Festival[] = [
    { key: 'valentine', name: "Valentine's Day", date: `${year}-02-14`, occasion: "Valentine's Day", tip: 'Roses sell out first. Open pre-orders 3 weeks ahead and set a cut-off date.' },
    { key: 'womens-day', name: "International Women's Day", date: `${year}-03-08`, tip: 'Good for corporate orders: offer small bouquets in bulk to offices.' },
    { key: 'mothers-day', name: "Mother's Day", date: ymd(nthWeekday(year, 4, 0, 2)), occasion: "Mother's Day", tip: 'Carnations and pastel bouquets. Remind last year’s buyers 2 weeks before.' },
    { key: 'teachers-day', name: "Teachers' Day", date: `${year}-05-16`, tip: 'Parents and students order small, affordable pieces. Promote a set price.' },
    { key: 'fathers-day', name: "Father's Day", date: ymd(nthWeekday(year, 5, 0, 3)), occasion: "Father's Day", tip: 'Pair flowers with a gift add-on; sunflowers and green arrangements do well.' },
    { key: 'christmas', name: 'Christmas', date: `${year}-12-25`, tip: 'Christmas trees, table arrangements and corporate gifts. Confirm stock early.' },
  ]
  if (CNY[year]) list.push({ key: 'cny', name: 'Chinese New Year', date: CNY[year], tip: 'Auspicious arrangements and pussy willow. Corporate and family orders peak the week before.' })
  return list.sort((a, b) => a.date.localeCompare(b.date))
}

export const RECURRING = ['Anniversary', 'Birthday', 'Wedding']
const occasionPhrase = (o: string) => o === 'Birthday' ? 'a birthday' : o === 'Wedding' ? 'a wedding' : 'an anniversary'

// Google-review request messages. {name}, {item} and {link} are filled in per customer.
export const REVIEW_TEMPLATES = {
  en: `Hi {name} 🌸

Thank you for choosing Monet Garden! We hope you loved your {item}.

If you have a minute, would you share a quick Google review? It only takes about 30 seconds and it really helps our small team:
{link}

Thank you so much, and see you again soon! 💐
Monet Garden`,
  zh: `{name} 您好 🌸

感谢您选择 Monet Garden！希望您喜欢这次的{item}。

如果您有空，可以帮我们留一则 Google 评价吗？只需要大约 30 秒，对我们这个小团队帮助很大：
{link}

再次感谢，期待下次为您服务！💐
Monet Garden`,
} as const
export type ReviewLang = 'en' | 'zh' | 'both'
export const defaultReviewTemplate = (lang: ReviewLang) => lang === 'both' ? `${REVIEW_TEMPLATES.en}\n\n———\n\n${REVIEW_TEMPLATES.zh}` : REVIEW_TEMPLATES[lang]
export function buildReview(template: string, name: string, item: string, url: string) {
  let t = template
  if (!url) t = t.replace(/[:：]\s*\n\{link\}/g, '.').replace(/\n?[^\n]*\{link\}[^\n]*/g, '')
  return t.replace(/\{name\}/g, name).replace(/\{item\}/g, item.toLowerCase()).replace(/\{link\}/g, url).replace(/\n{3,}/g, '\n\n').trim()
}

export const templates = {
  occasion: (name: string, occasion: string, item: string, lastDate: string, due: string) =>
    `Hi ${name}, this is Monet Garden. On ${pretty(lastDate, true)} you celebrated ${occasionPhrase(occasion)} with our ${item.toLowerCase()}. It's coming up again on ${pretty(due)}. Would you like us to prepare something for you this year? Just reply here and we'll arrange it.`,
  review: (name: string, item: string, url: string) =>
    `Hi ${name}, thank you for choosing Monet Garden! We hope you loved your ${item.toLowerCase()}.` + (url ? ` If you have a moment, a short Google review would mean a lot to our small team: ${url}` : ` If you have a moment, a short Google review would mean a lot to our small team.`),
  winback: (name: string) =>
    `Hi ${name}, it's been a while! This is Monet Garden. We have fresh seasonal flowers in this week. If you're planning something special, reply here and we'll put together something lovely for you.`,
  festival: (name: string, festival: string, date: string, item?: string) =>
    `Hi ${name}, ${festival} is on ${pretty(date)}. This is Monet Garden, and we're taking pre-orders now. ` + (item ? `Would you like us to reserve a ${item.toLowerCase()} for you, like last time?` : `Would you like us to reserve something for you?`) + ` Reply here to book.`,
  thanks: (name: string) =>
    `Hi ${name}, thank you for being one of Monet Garden's most loyal customers this year. We really appreciate your support. Whenever you need flowers, just message us here and we'll take care of you.`,
}
