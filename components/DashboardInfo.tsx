'use client'
import { useEffect, useState } from 'react'
import { holidayStatus } from '@/lib/holidays'

// Kuching weather from Open-Meteo (free, no key), refreshed every 30 minutes,
// plus the next Sarawak public holiday. Shown on the dashboard film (desktop)
// or as a strip under it (phones).
type Weather = { temp: number; code: number; max: number; min: number; rain: number; tomorrow: { code: number; max: number; min: number; rain: number } }
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=1.5535&longitude=110.3593&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FKuching&forecast_days=2'
let cache: { at: number; data: Weather } | null = null

async function loadWeather(): Promise<Weather | null> {
  if (cache && Date.now() - cache.at < 30 * 60e3) return cache.data
  try {
    const r = await fetch(WEATHER_URL)
    if (!r.ok) return cache?.data ?? null
    const j = await r.json()
    const d = j.daily
    const data: Weather = {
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
  const [label, kind] = weather ? describe(weather.code) : ['', 'cloud' as Kind]
  const [tLabel] = weather ? describe(weather.tomorrow.code) : ['']

  const holiday = h.today
    ? <div className="dInfoHoliday isToday"><em>Public Holiday Today</em><b>{h.today}</b></div>
    : h.next ? <div className="dInfoHoliday"><em>Next Public Holiday · Sarawak</em><b>{h.next.name}</b><i>{h.next.date} · {h.next.days === 1 ? 'tomorrow' : `in ${h.next.days} days`}</i></div> : null
  const weatherBlock = weather && <div className="dInfoWeather">
    <span className="dInfoIcon"><Icon kind={kind} size={variant === 'overlay' ? 30 : 26} /></span>
    <div className="dInfoWeatherText"><em>Kuching Weather</em><b>{weather.temp}° · {label}</b><i>Today {weather.min}–{weather.max}° · Rain {weather.rain}%</i><i>Tomorrow {tLabel} · Rain {weather.tomorrow.rain}%</i></div>
  </div>

  return <div className={`dInfo dInfo-${variant}`}>{holiday}{weatherBlock}</div>
}
