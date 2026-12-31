// Reads the "花礼订购｜ORDER FORM" text a customer sends back on WhatsApp
// and turns it into New Order fields.

export const COUNTRY_CODES: { code: string; label: string }[] = [
  { code: '+60', label: 'MY +60' },
  { code: '+65', label: 'SG +65' },
  { code: '+673', label: 'BN +673' },
  { code: '+62', label: 'ID +62' },
  { code: '+66', label: 'TH +66' },
  { code: '+63', label: 'PH +63' },
  { code: '+84', label: 'VN +84' },
  { code: '+86', label: 'CN +86' },
  { code: '+852', label: 'HK +852' },
  { code: '+886', label: 'TW +886' },
  { code: '+81', label: 'JP +81' },
  { code: '+82', label: 'KR +82' },
  { code: '+91', label: 'IN +91' },
  { code: '+61', label: 'AU +61' },
  { code: '+64', label: 'NZ +64' },
  { code: '+44', label: 'UK +44' },
  { code: '+1', label: 'US/CA +1' },
]

// "+60123456789" -> {code:'+60', local:'123456789'}; "012-345 6789" -> {code:'+60', local:'12-345 6789'}
export function splitPhone(value: string): { code: string; local: string } {
  const v = String(value || '').trim()
  if (v.startsWith('+')) {
    const digits = '+' + v.slice(1).replace(/\D/g, '')
    const match = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length).find(c => digits.startsWith(c.code))
    if (match) return { code: match.code, local: digits.slice(match.code.length) }
    return { code: '+60', local: v }
  }
  const digits = v.replace(/\D/g, '')
  // Malaysian numbers written with the country code but no "+" (60123456789)
  if (/^60\d{8,10}$/.test(digits)) return { code: '+60', local: digits.slice(2) }
  return { code: '+60', local: v.replace(/^0+/, '') }
}

export function joinPhone(code: string, local: string): string {
  const digits = String(local || '').replace(/\D/g, '').replace(/^0+/, '')
  return digits ? code + digits : ''
}

// Phone numbers copied from WhatsApp carry invisible direction marks, and Chinese keyboards type full-width digits.
function cleanText(text: string) {
  return String(text || '')
    .replace(/[\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]/g, '')
    .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/＋/g, '+')
}

const PHONE_LIKE = /(?:\(\s*)?\+?[\s(]*\d(?:[\s().·\-‐-―−－]*\d)+/g

// Digits of a complete phone number -> "+60123456789", or '' when they do not make one.
function toPhone(digits: string, plus: boolean): string {
  let d = digits
  if (d.startsWith('00')) { d = d.slice(2); plus = true }
  // Malaysia, with or without the country code: 01X numbers have 10 digits (011 and 015 have 11), landlines 9 or 10.
  const local = d.startsWith('60') ? '0' + d.slice(2).replace(/^0/, '') : d
  if (local.startsWith('0')) return /^(?:01[15]\d{8}|01[^15]\d{7}|015\d{7}|0[3-9]\d{7,8})$/.test(local) ? '+60' + local.slice(1) : ''
  if (plus) return /^[1-9]\d{7,14}$/.test(d) ? '+' + d : ''
  // Neighbours often leave out the "+": Singapore 65 + 8 digits, Brunei 673 + 7 digits.
  return /^(?:65[3689]\d{7}|673\d{7})$/.test(d) ? '+' + d : ''
}

// First phone number in the text, and where it sits. Drops trailing digit groups that are not part of it ("... 6789 2pm").
function findPhone(text: string): { phone: string; start: number; end: number } | null {
  for (const m of text.matchAll(PHONE_LIKE)) {
    // A date such as 05-01-2027 is not a phone number.
    if (/^\s*\d{1,2}[-. ]\d{1,2}[-. ]\d{4}(?!\d)/.test(m[0])) continue
    let part = m[0]
    while (part) {
      const phone = toPhone(part.replace(/\D/g, ''), part.includes('+'))
      if (phone) return { phone, start: m.index!, end: m.index! + part.length }
      const shorter = part.replace(/[^\d+]+\d+$/, '')
      if (shorter === part) break
      part = shorter
    }
  }
  return null
}

// The line is a phone number and nothing else.
function phoneOnly(line: string) {
  const hit = findPhone(line)
  return !!hit && !/[^\s().,;·*_-]/.test(line.slice(0, hit.start) + line.slice(hit.end))
}

// Value typed after a phone label. Unusual numbers are still passed on, as long as they have at least 6 digits.
function phoneValue(text: string) {
  return findPhone(text)?.phone || (text.replace(/\D/g, '').length >= 6 ? text : '')
}

const TYPE_WORDS: [RegExp, string][] = [
  [/bridal|新娘|手捧/i, 'Bridal Bouquet'],
  [/corsage|胸花|手腕花/i, 'Corsage'],
  [/basket|花篮|花籃/i, 'Basket'],
  [/stand|花牌|花架|开张|開張/i, 'Stand'],
  [/table|桌花/i, 'Table Arrangement'],
  [/vase|花瓶/i, 'Vase'],
  [/wedding\s*deco|婚礼布置|婚禮佈置/i, 'Wedding Deco'],
  [/centerpiece|centrepiece/i, 'Centerpiece'],
  [/workshop|课程|課程/i, 'Workshop'],
  [/bouquet|花束|花球/i, 'Bouquet'],
]

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }

function iso(y: number, m: number, d: number) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return ''
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// Accepts 2026-12-25, 25/12/2026, 25/12, 25-12-26, 25 Dec, Dec 25, 12月25日, 2026年12月25日
export function parseDate(text: string, today = new Date()): string {
  const t = String(text || '').trim()
  if (!t) return ''
  const thisYear = today.getFullYear()
  // Without a year, pick this year unless that date has already passed by more than a week.
  const guessYear = (m: number, d: number) => {
    const candidate = new Date(thisYear, m - 1, d)
    return candidate.getTime() < today.getTime() - 7 * 864e5 ? thisYear + 1 : thisYear
  }
  let m: RegExpMatchArray | null
  if ((m = t.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/))) return iso(+m[1], +m[2], +m[3])
  if ((m = t.match(/(\d{1,2})\s*月\s*(\d{1,2})/))) return iso(guessYear(+m[1], +m[2]), +m[1], +m[2])
  if ((m = t.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return iso(y, +m[2], +m[1]) }
  if ((m = t.match(/(\d{1,2})[-/.](\d{1,2})/))) return iso(guessYear(+m[2], +m[1]), +m[2], +m[1])
  if ((m = t.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*\.?(?:\s+(\d{4}))?/i)) && MONTHS[m[2].toLowerCase()]) { const mo = MONTHS[m[2].toLowerCase()]; return iso(m[3] ? +m[3] : guessYear(mo, +m[1]), mo, +m[1]) }
  if ((m = t.match(/([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/i)) && MONTHS[m[1].toLowerCase()]) { const mo = MONTHS[m[1].toLowerCase()]; return iso(m[3] ? +m[3] : guessYear(mo, +m[2]), mo, +m[2]) }
  return ''
}

export type ParsedOrder = {
  customer_name?: string
  customer_phone?: string
  phone_text?: string // what was typed after a phone label when it is not a usable number, e.g. "012-34"
  collection_date?: string
  collection_date_text?: string
  order_type?: string
  other_item_type?: string
  unit_price?: string
  remarks?: string
  recipient_name?: string
  recipient_phone?: string
  time_from?: string
  time_to?: string
  time_text?: string
  address?: string
}

const PHONE_WORDS = '联系|聯繫|聯絡|联络|电话|電話|手机|手機|号码|號碼|contact|phone|mobile|hand\\s*phone|whats\\s*app|tel(?![a-z])|telephone|h\\s*/?\\s*p(?![a-z])'

const LABELS: [keyof ParsedOrder | 'stop', RegExp][] = [
  // Delivery form: recipient first, so "收花人姓名" is not read as the customer's name.
  ['recipient_name', /^(?:收花人姓名|收花人名字|收花人\s*name|(?:collector|recipient|receiver)(?:['’]?s)?\s*name)/i],
  ['recipient_phone', new RegExp(`^(?:(?:收花人|收件人|收货人|收貨人)的?\\s*(?:${PHONE_WORDS})|(?:collector|recipient|receiver)(?:['’]?s)?\\s*(?:${PHONE_WORDS}))`, 'i')],
  ['customer_name', /^(?:订花人姓名|訂花人姓名|姓名|名字|customer\s*name|name)/i],
  ['customer_phone', new RegExp(`^(?:(?:订花人|訂花人|送花人|客户|客戶|顾客|顧客)的?\\s*|(?:customer|sender|my|your)(?:['’]?s)?\\s*)?(?:${PHONE_WORDS})`, 'i')],
  ['collection_date', /^(?:取花日期|取花|配送日期|日期|collection\s*date|delivery\s*date|date)/i],
  ['time_text', /^(?:时间|時間|取花时间|配送时间|time)/i],
  ['address', /^(?:地址|location|address)/i],
  ['order_type', /^(?:花礼款式|花禮款式|款式|style|item)/i],
  ['unit_price', /^(?:价格|價格|price|amount)/i],
  ['remarks', /^(?:备注|備註|要求|notes?|remarks?|requests?)/i],
  ['stop', /^(?:delivery\s*form|配送单|配送單|订购须知|訂購須知|must\s*know|\d+\s*[.、)]|花礼订购|花禮訂購|order\s*form)/i],
]

// Strips the bilingual label ("电话 Contact：") and returns what follows the colon.
function afterLabel(line: string) {
  const i = line.search(/[:：]/)
  return i >= 0 ? line.slice(i + 1).trim() : ''
}

const LEADING_EMOJI = new RegExp('^(?:\\p{Extended_Pictographic}|[\\ufe0f\\u200d\\s])+', 'u')

// Removes what can sit in front of a label: "[31/12, 9:05 AM] Jessica:", bullets, emoji and "2." numbering.
function tidyLine(rawLine: string) {
  const line = rawLine.replace(/^\s*\[[^\]]*\d:\d\d[^\]]*\]\s*[^:：]{1,40}:\s*/, '').replace(/^[\s*•\-–]+/, '').replace(LEADING_EMOJI, '').trim()
  const unnumbered = line.replace(/^\d{1,2}\s*[.、)]\s*/, '')
  return /[:：]/.test(unnumbered) && LABELS.some(([k, re]) => k !== 'stop' && re.test(unnumbered)) ? unnumbered : line
}

// "Jessica 电话 Contact：012-345 6789" -> name "Jessica" plus the number
function splitName(value: string): { name: string; phone: string } {
  const hit = findPhone(value)
  if (!hit) return { name: value, phone: '' }
  const before = value.slice(0, hit.start).replace(new RegExp(`[\\s,，/|(（]*(?:(?:${PHONE_WORDS}|number|no\\.?)[\\s:：/.]*)+$`, 'i'), '')
  const name = (before + ' ' + value.slice(hit.end)).replace(/^[\s,，/|()（）:：-]+|[\s,，/|()（）:：-]+$/g, '')
  return { name, phone: hit.phone }
}

export function parseOrderForm(text: string, today = new Date()): ParsedOrder {
  const out: ParsedOrder = {}
  const raw: Partial<Record<keyof ParsedOrder, string[]>> = {}
  let current: keyof ParsedOrder | null = null
  for (const rawLine of cleanText(text).split(/\r?\n/)) {
    const line = tidyLine(rawLine)
    if (!line) continue
    // A number on a line of its own belongs to the person named above it. In notes and addresses it stays as text.
    if (current !== 'remarks' && current !== 'address' && phoneOnly(line)) {
      const k: keyof ParsedOrder = current === 'recipient_name' || current === 'recipient_phone' ? 'recipient_phone' : 'customer_phone'
      raw[k] = [...(raw[k] || []), line]
      continue
    }
    const hit = LABELS.find(([, re]) => re.test(line))
    const isPhone = hit?.[0] === 'customer_phone' || hit?.[0] === 'recipient_phone'
    if (hit && isPhone && (/[:：]/.test(line) || (current !== 'remarks' && findPhone(line)))) {
      current = hit[0] as keyof ParsedOrder
      const v = /[:：]/.test(line) ? afterLabel(line) : line
      // Keep a number already read when the label shows up again without one.
      raw[current] = [...(raw[current] || []), ...(v ? [v] : [])]
      continue
    }
    if (hit && (hit[0] === 'stop' || /[:：]/.test(line))) {
      if (hit[0] === 'stop') { current = null; continue }
      current = hit[0] as keyof ParsedOrder
      const v = afterLabel(line)
      raw[current] = v ? [v] : []
      continue
    }
    // A value that wraps onto the next line belongs to the label above (mostly Notes).
    if (current) (raw[current] ||= []).push(line)
  }
  const get = (k: keyof ParsedOrder) => (raw[k] || []).join(k === 'remarks' ? '\n' : ' ').trim()

  const recipient = splitName(get('recipient_name')); if (recipient.name) out.recipient_name = recipient.name
  const rPhone = phoneValue(get('recipient_phone')) || recipient.phone; if (rPhone) out.recipient_phone = rPhone
  const address = get('address'); if (address) out.address = address
  const timeText = get('time_text')
  if (timeText) { out.time_text = timeText; const t = parseTimeRange(timeText); if (t.from) out.time_from = t.from; if (t.to) out.time_to = t.to }
  const customer = splitName(get('customer_name')); if (customer.name) out.customer_name = customer.name
  const phone = phoneValue(get('customer_phone')) || customer.phone; if (phone) out.customer_phone = phone
  const unread = [phone ? '' : get('customer_phone'), rPhone ? '' : get('recipient_phone')].filter(v => /\d/.test(v)).join(', ')
  if (unread) out.phone_text = unread
  const dateText = get('collection_date')
  if (dateText) { out.collection_date_text = dateText; const d = parseDate(dateText, today); if (d) out.collection_date = d }
  const style = get('order_type')
  if (style) {
    const found = TYPE_WORDS.find(([re]) => re.test(style))
    if (found) out.order_type = found[1]
    else { out.order_type = 'Others'; out.other_item_type = style }
  }
  const price = get('unit_price').replace(/,/g, '').match(/\d+(?:\.\d+)?/)
  if (price) out.unit_price = price[0]
  // Keep the customer's own wording of the style (e.g. "9支粉玫瑰花束") so no detail is lost.
  const remarks = [found_style_note(style, out), get('remarks')].filter(Boolean).join('\n')
  if (remarks) out.remarks = remarks
  return out
}

function found_style_note(style: string, out: ParsedOrder) {
  if (!style || out.order_type === 'Others') return ''
  return style.trim().toLowerCase() === String(out.order_type).toLowerCase() ? '' : `Style: ${style}`
}

export const BLANK_ORDER_FORM = `花礼订购｜ORDER FORM

姓名 Name：
电话 Contact：
取花日期 Collection Date：
花礼款式 Style：
价格 Price：
备注 / 要求 Notes / Requests：

订购须知｜MUST KNOWN：

1. 所有花礼需至少提前 3天预订并付清全款，付款后订单才算正式确认，不接受退款及口头预订。
All orders must be placed at least 3 days in advance with full payment to confirm the order. No refunds or verbal reservations are accepted.
2. 鲜花无法完全复刻，照片仅供参考，最终以实际花材及成品为准。
Fresh flowers cannot be replicated exactly. Photos are for reference only; the final arrangement will be based on the actual flowers available.`

// "2pm", "2-4pm", "2pm - 4pm", "14:00-16:30", "下午2点到4点", "10.30am" -> {from:'14:00', to:'16:00'}
export function parseTimeRange(text: string): { from?: string; to?: string } {
  const t = String(text || '').toLowerCase().replace(/[：]/g, ':')
  const pm = /pm|下午|晚上|傍晚/.test(t), am = /am|早上|上午/.test(t)
  const parts = [...t.matchAll(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|点|點)?(半)?/g)]
  const toHM = (m: RegExpMatchArray, fallbackPm: boolean) => {
    let h = +m[1]; const min = m[4] ? 30 : m[2] ? +m[2] : 0
    if (h > 23 || min > 59) return undefined
    const mer = m[3] === 'am' ? 'am' : m[3] === 'pm' ? 'pm' : fallbackPm ? 'pm' : ''
    if (mer === 'pm' && h < 12) h += 12
    if (mer === 'am' && h === 12) h = 0
    // A bare "2" or "3" with no am/pm is an afternoon time in a flower shop.
    if (!mer && !am && h >= 1 && h <= 6) h += 12
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
  }
  if (!parts.length) return {}
  const lastMer = parts[parts.length - 1][3]
  const to = parts[1] ? toHM(parts[1], lastMer === 'pm' || pm) : undefined
  let from = toHM(parts[0], !parts[0][3] && (lastMer === 'pm' || pm))
  // "11-1pm" means 11am to 1pm, so drop the borrowed "pm" when it would put the start after the end.
  if (from && to && from > to && !parts[0][3]) { const h = +parts[0][1]; from = `${String(h).padStart(2, '0')}:${parts[0][4] ? '30' : String(parts[0][2] ? +parts[0][2] : 0).padStart(2, '0')}` }
  return { from, to }
}

export const BLANK_DELIVERY_FORM = `DELIVERY FORM 配送单

收花人姓名 Collector's Name：
收花人电话 Collector's Phone Number：
日期 Date：
时间 Time：
地址 Location / Address：

订花人姓名 Customer Name：
订花人手机 Contact :`
