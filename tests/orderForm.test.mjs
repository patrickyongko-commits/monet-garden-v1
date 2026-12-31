// Run with: npm test  (Node 22.18 or newer)
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseOrderForm, splitPhone, joinPhone, BLANK_ORDER_FORM, BLANK_DELIVERY_FORM } from '../lib/orderForm.ts'

// The same steps the New Order and Delivery pages take.
const norm = v => { if (!v) return ''; const s = splitPhone(v); return joinPhone(s.code, s.local) }
const read = t => { const p = parseOrderForm(t); return { ...p, c: norm(p.customer_phone), r: norm(p.recipient_phone) } }
const MY = '+60123456789'

const customer = {
  // Already worked before
  '电话 Contact：012-345 6789': MY,
  '电话 Contact：+60 12-345 6789': MY,
  '电话 Contact：60123456789': MY,
  '电话 Contact：12-345 6789': MY,
  '电话 Contact：\n012-345 6789': MY,
  '电话 Contact：012/3456789': MY,
  '电话 Contact：011-1234 5678': '+601112345678',
  '电话 Contact：082-123456': '+6082123456',
  '电话 Contact：+65 9123 4567': '+6591234567',
  // No colon, or a different label
  '电话 Contact 012-345 6789': MY,
  'Contact 0123456789': MY,
  'HP: 0123456789': MY,
  'H/P no: 0123456789': MY,
  'Mobile: 0123456789': MY,
  'WhatsApp: 0123456789': MY,
  '联络号码：0123456789': MY,
  '号码：0123456789': MY,
  'Customer Phone: 0123456789': MY,
  '2. 电话：0123456789': MY,
  '📞 电话：0123456789': MY,
  '[31/12, 9:05 AM] Jessica: 电话：0123456789': MY,
  // Number on its own
  '0123456789': MY,
  '012.345.6789': MY,
  '电话 Contact：\n012.345.6789': MY,
  '姓名 Name：Jessica\n012-345 6789\n取花日期：25/12': MY,
  '姓名 Name：Jessica 012-345 6789': MY,
  '姓名 Name：Jessica 电话 Contact：012-345 6789': MY,
  // How the number is written
  '电话 Contact：０１２－３４５６７８９': MY,
  '电话 Contact：\u202a+60 12‑345 6789\u202c': MY,
  '\u200e电话 Contact：0123456789': MY,
  '电话 Contact：\u202a+65 9123 4567\u202c': '+6591234567',
  '电话 Contact：(+65) 9123 4567': '+6591234567',
  '电话 Contact：＋65 9123 4567': '+6591234567',
  '电话 Contact：0060 12-345 6789': MY,
  '电话 Contact：0065 9123 4567': '+6591234567',
  '电话 Contact：+60 012-345 6789': MY,
  '电话 Contact：65 9123 4567': '+6591234567',
  '电话 Contact：673 712 3456': '+6737123456',
  // More than the number
  '电话 Contact：012-345 6789 / 013-987 6543': MY,
  '电话 Contact：012-345 6789 013-987 6543': MY,
  '电话 Contact：012-345 6789\n2pm': MY,
  '电话 Contact：012-345 6789 (after 5pm)': MY,
  '电话 Contact：Jessica 012-345 6789': MY,
  '电话 Contact：0123456789\n电话 Contact：': MY,
  '电话 Contact：0123456789\nContact Person: Jessica': MY,
}
for (const [text, want] of Object.entries(customer)) test('customer: ' + JSON.stringify(text), () => assert.equal(read(text).c, want))

for (const label of ["收花人电话 Collector's Phone Number：", '收花人联系电话：', '收件人电话：', '收花人号码：', 'Recipient Contact ', 'Receiver Phone: ', "Collector’s Phone Number: ", 'Recipient HP: '])
  test('recipient: ' + label, () => { const p = read(label + '012-345 6789'); assert.equal(p.r, MY); assert.equal(p.c, '') })

test('name loses the number that was typed next to it', () => {
  assert.equal(read('姓名 Name：Jessica 012-345 6789').customer_name, 'Jessica')
  assert.equal(read('姓名 Name：Jessica 电话 Contact：012-345 6789').customer_name, 'Jessica')
  assert.equal(read('姓名 Name：Jessica\n012-345 6789').customer_name, 'Jessica')
})
test('full delivery form keeps the two phones apart', () => {
  const p = read(`DELIVERY FORM 配送单\n\n收花人姓名 Collector's Name：Amy\n013-987 6543\n日期 Date：25/12\n时间 Time：2pm-4pm\n地址 Location / Address：12 Jalan Song\n93350 Kuching\n\n订花人姓名 Customer Name：Ben\n订花人手机 Contact 012 345 6789`)
  assert.deepEqual([p.recipient_name, p.r, p.customer_name, p.c, p.address, p.time_from], ['Amy', '+60139876543', 'Ben', MY, '12 Jalan Song 93350 Kuching', '14:00'])
})
test('things that are not phone numbers are left alone', () => {
  for (const t of [BLANK_ORDER_FORM, BLANK_DELIVERY_FORM]) { const p = read(t); assert.equal(p.c + p.r, '') }
  for (const t of ['25-12-2026', '05-01-2027 10.30', '价格 Price：RM 128', '取花日期 Collection Date：\n05-01-2027', '备注 Notes：Contact florist 0123456789 first']) assert.equal(read(t).c, '', t)
  assert.equal(read('取花日期 Collection Date：\n05-01-2027').collection_date, '2027-01-05')
  assert.equal(read('备注 Notes：call\n013-987 6543').remarks, 'call\n013-987 6543')
})
test('a phone left out is told apart from one that cannot be read', () => {
  for (const v of ['', '无', 'none', '-']) { const p = read('姓名 Name：Jessica\n电话 Contact：' + v); assert.equal(p.customer_phone, undefined); assert.equal(p.phone_text, undefined) }
  assert.equal(read('姓名 Name：Jessica').phone_text, undefined)
  assert.equal(read('电话 Contact：012-34').phone_text, '012-34')
})
