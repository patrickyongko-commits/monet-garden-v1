'use client'
import { useEffect, useRef, useState } from 'react'

// Counts a figure up from zero the first time it scrolls into view.
// - Runs once per value; later data changes settle in 300 ms.
// - Width is reserved by an invisible copy of the final text, so nothing shifts.
// - Screen readers get the final value only; reduced motion shows it at once.
// See .ux-profile.md (count-up exception: 900 ms, ease-out).
const easeOut = (t: number) => 1 - Math.pow(1 - t, 4)

export default function CountUp({ value, format, duration = 900 }: { value: number; format: (n: number) => string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const shown = useRef(0)
  const started = useRef(false)
  const [n, setN] = useState(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) { shown.current = value; setN(value); return }
    let raf = 0
    const run = (from: number, ms: number) => {
      const t0 = performance.now()
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / ms)
        const v = from + (value - from) * easeOut(p)
        shown.current = v; setN(v)
        if (p < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }
    if (started.current) { run(shown.current, 300); return () => cancelAnimationFrame(raf) }
    // Wait for real data: a 0 while the page is still loading should not use up the count-up.
    if (value === 0) { shown.current = 0; setN(0); return }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect(); started.current = true; run(0, duration)
    }, { threshold: 0.3 })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [value, duration])

  const final = format(value)
  return (
    <span ref={ref} className="countUp" aria-label={final}>
      <span className="countUpGhost" aria-hidden="true">{final}</span>
      <span className="countUpLive" aria-hidden="true">{format(n)}</span>
    </span>
  )
}
