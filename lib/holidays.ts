// Public holidays observed in Sarawak (national + Sarawak state holidays).
// Source: Prime Minister's Department 2027 schedule (via FMM circular GI/15/2026, 27 Aug 2026)
// and the Sarawak 2026 list. Replacement holidays (cuti ganti) are not included.
// Add the next year's list here when it is announced (usually around August).
export const SARAWAK_HOLIDAYS: [string, string][] = [
  ['2026-12-25', 'Christmas Day'],
  ['2027-01-01', "New Year's Day"],
  ['2027-02-06', 'Chinese New Year'],
  ['2027-02-07', 'Chinese New Year (Day 2)'],
  ['2027-03-10', 'Hari Raya Aidilfitri'],
  ['2027-03-11', 'Hari Raya Aidilfitri (Day 2)'],
  ['2027-03-26', 'Good Friday'],
  ['2027-05-01', 'Labour Day'],
  ['2027-05-17', 'Hari Raya Haji'],
  ['2027-05-20', 'Wesak Day'],
  ['2027-06-01', 'Gawai Dayak'],
  ['2027-06-02', 'Gawai Dayak (Day 2)'],
  ['2027-06-06', 'Awal Muharram'],
  ['2027-06-07', "Agong's Birthday"],
  ['2027-07-22', 'Sarawak Day'],
  ['2027-08-15', "Prophet Muhammad's Birthday"],
  ['2027-08-31', 'National Day'],
  ['2027-09-16', 'Malaysia Day'],
  ['2027-10-09', "Sarawak Governor's Birthday"],
  ['2027-10-28', 'Deepavali'],
  ['2027-12-25', 'Christmas Day'],
]

// Today's holiday (if any) and the next one after it, using Malaysia time.
export function holidayStatus(now = new Date()) {
  const my = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kuching' }))
  const key = `${my.getFullYear()}-${String(my.getMonth() + 1).padStart(2, '0')}-${String(my.getDate()).padStart(2, '0')}`
  const today = SARAWAK_HOLIDAYS.find(([d]) => d === key)
  const next = SARAWAK_HOLIDAYS.find(([d]) => d > key)
  const days = next ? Math.round((new Date(next[0] + 'T00:00:00').getTime() - new Date(key + 'T00:00:00').getTime()) / 864e5) : null
  const label = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short' })
  return {
    today: today ? today[1] : null,
    next: next ? { name: next[1], date: label(next[0]), days } : null,
  }
}
