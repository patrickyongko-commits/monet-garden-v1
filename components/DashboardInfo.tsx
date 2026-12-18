'use client'
import { useEffect, useState } from 'react'
import { holidayStatus } from '@/lib/holidays'

// Kuching weather from Open-Meteo (free, no key), refreshed every 30 minutes,
// plus the next Sarawak public holiday. Shown on the dashboard film (desktop)
// or as a strip under it (phones).
type Part = { name: string; from: number; to: number; temp: number; code: number; rain: number }
type Weather = { temp: number; code: number; max: number; min: number; rain: number; parts: Part[]; tomorrow: { code: number; max: number; min: number; rain: number } }
// Parts of today, by local hour [from, to). Each shows its average temperature,
// its highest chance of rain and its most severe weather.
const PARTS: [string, number, number][] = [['Morning', 7, 11], ['Noon', 11, 14], ['Afternoon', 14, 18]]
const severity = (c: number) => c >= 95 ? 6 : (c >= 51 && c <= 82) ? 5 : (c === 45 || c === 48) ? 4 : c === 3 ? 3 : c === 2 ? 2 : 1
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=1.5535&longitude=110.3593&current=temperature_2m,weather_code&hourly=temperature_2m,weather_code,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FKuching&forecast_days=2'
let cache: { at: number; data: Weather } | null = null

async function loadWeather(): Promise<Weather | null> {
  if (cache && Date.now() - cache.at < 30 * 60e3) return cache.data
  try {
    const r = await fetch(WEATHER_URL)
    if (!r.ok) return cache?.data ?? null
    const j = await r.json()
    const d = j.daily
    const hr = j.hourly
    const today = String(hr.time[0]).slice(0, 10)
    const parts: Part[] = PARTS.map(([name, from, to]) => {
      const idx = hr.time.map((t: string, i: number) => [t, i] as const).filter(([t]: readonly [string, number]) => t.slice(0, 10) === today && +t.slice(11, 13) >= from && +t.slice(11, 13) < to).map(([, i]: readonly [string, number]) => i)
      const temps = idx.map((i: number) => hr.temperature_2m[i]), codes = idx.map((i: number) => hr.weather_code[i]), rains = idx.map((i: number) => hr.precipitation_probability[i] ?? 0)
      return { name, from, to, temp: Math.round(temps.reduce((a: number, b: number) => a + b, 0) / Math.max(1, temps.length)), code: codes.reduce((a: number, b: number) => severity(b) > severity(a) ? b : a, codes[0] ?? 0), rain: Math.max(0, ...rains) }
    })
    const data: Weather = { parts,
      temp: Math.round(j.current.temperature_2m), code: j.current.weather_code,
      max: Math.round(d.temperature_2m_max[0]), min: Math.round(d.temperature_2m_min[0]), rain: d.precipitation_probability_max[0] ?? 0,
      tomorrow: { code: d.weather_code[1], max: Math.round(d.temperature_2m_max[1]), min: Math.round(d.temperature_2m_min[1]), rain: d.precipitation_probability_max[1] ?? 0 },
    }
    cache = { at: Date.now(), data }
    return data
  } catch { return cache?.data ?? null }
}

type Kind = 'sun' | 'partly' | 'cloud' | 'fog' | 'rain' | 'storm'
function describe(code: number): [string, Kind] {
  if (code === 0) return ['Clear', 'sun']
  if (code === 1) return ['Mainly Clear', 'sun']
  if (code === 2) return ['Partly Cloudy', 'partly']
  if (code === 3) return ['Cloudy', 'cloud']
  if (code === 45 || code === 48) return ['Hazy', 'fog']
  if (code >= 51 && code <= 57) return ['Drizzle', 'rain']
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return [code >= 80 ? 'Showers' : 'Rain', 'rain']
  if (code >= 95) return ['Thunderstorms', 'storm']
  return ['Cloudy', 'cloud']
}

function Icon({ kind, size = 28 }: { kind: Kind; size?: number }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  const cloud = <path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.2 4.4 4.4 0 0 0 7 18z" />
  if (kind === 'sun') return <svg {...p}><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></svg>
  if (kind === 'partly') return <svg {...p}><path d="M8 3.5v1.3M3.5 8h1.3M4.8 4.8l.9.9M11.2 4.8l-.9.9" /><path d="M5.6 10.4A3.2 3.2 0 0 1 10.9 7" /><path d="M9 20h8a3.6 3.6 0 0 0 .5-7.15A5.2 5.2 0 0 0 7.6 12 3.8 3.8 0 0 0 9 20z" /></svg>
  if (kind === 'rain') return <svg {...p}><path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 6.2 4.4 4.4 0 0 0 7 15z" /><path d="M8 18l-1 2.5M12 18l-1 2.5M16 18l-1 2.5" /></svg>
  if (kind === 'storm') return <svg {...p}><path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 6.2 4.4 4.4 0 0 0 7 15z" /><path d="M12.5 15.5 10.5 19h3l-2 3.5" /></svg>
  if (kind === 'fog') return <svg {...p}>{cloud}<path d="M4 21h16" /></svg>
  return <svg {...p}>{cloud}</svg>
}

export default function DashboardInfo({ variant }: { variant: 'overlay' | 'strip' }) {
  const [weather, setWeather] = useState<Weather | null>(cache?.data ?? null)
  const [, tick] = useState(0)
  useEffect(() => {
    let alive = true
    const run = () => loadWeather().then(w => { if (alive && w) setWeather(w) })
    run()
    const t = setInterval(() => { run(); tick(x => x + 1) }, 30 * 60e3)
    return () => { alive = false; clearInterval(t) }
  }, [])
  const h = holidayStatus()
  const hourNow = +new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kuching' }).format(new Date())
  const [label, kind] = weather ? describe(weather.code) : ['', 'cloud' as Kind]
  const [tLabel] = weather ? describe(weather.tomorrow.code) : ['']

  const holiday = h.today
    ? <div className="dInfoHoliday isToday"><em>Public Holiday Today</em><b>{h.today}</b></div>
    : h.next ? <div className="dInfoHoliday"><em>Next Public Holiday · Sarawak</em><b>{h.next.name}</b><i>{h.next.date} · {h.next.days === 1 ? 'tomorrow' : `in ${h.next.days} days`}</i></div> : null
  const weatherBlock = weather && <div className="dInfoWeather">
    <div className="dInfoWeatherText"><span className="dInfoIcon"><Icon kind={kind} size={variant === 'overlay' ? 34 : 30} /></span><em>Kuching Weather</em><b>{weather.temp}° · {label}</b><i>Today {weather.min}–{weather.max}° · Rain {weather.rain}%</i></div>
    <ol className="dInfoParts" aria-label="Today's forecast">{weather.parts.map(pt => { const [pl, pk] = describe(pt.code); const state = hourNow >= pt.to ? 'isPast' : hourNow >= pt.from ? 'isNow' : ''; return <li key={pt.name} className={state}><span className="dInfoPartName">{pt.name}{state === 'isNow' && <small> · now</small>}</span><span className="dInfoPartIcon" title={pl}><Icon kind={pk} size={20} /></span><b>{pt.temp}°</b><i>{pl}</i><i>Rain {pt.rain}%</i></li> })}</ol>
    <i className="dInfoTomorrow">Tomorrow {tLabel} · {weather.tomorrow.min}–{weather.tomorrow.max}° · Rain {weather.tomorrow.rain}%</i>
  </div>

  return <div className={`dInfo dInfo-${variant}`}>{holiday}{weatherBlock}</div>
}
