'use client'
import { useEffect, useState } from 'react'
import { supabase as db } from '@/lib/supabase'

// Page banner background. Each page can have its own uploaded film (pages/<key>.mp4);
// pages without one use the Dashboard film. The still image is shared.
// Phones, data-saver and reduced-motion users get the still image only.
type Media = { image: string; video: string; pages: Record<string, string> }
let cached: Media | null = null
let pending: Promise<Media> | null = null

async function resolveMedia(): Promise<Media> {
  if (cached) return cached
  if (!pending) pending = loadMedia()
  return pending
}

async function loadMedia(): Promise<Media> {
  const pages: Record<string, string> = {}
  try {
    const { data: files } = await db.storage.from('brand-videos').list('pages', { limit: 50 })
    for (const f of (files || []) as any[]) {
      if (!f.name?.endsWith('.mp4')) continue
      const t = f.updated_at || f.created_at
      const { data } = db.storage.from('brand-videos').getPublicUrl('pages/' + f.name)
      pages[f.name.replace(/\.mp4$/, '')] = data.publicUrl + '?v=' + (t ? new Date(t).getTime() : Date.now())
    }
  } catch {}
  let stamp = new Date().toISOString().slice(0, 10)
  try {
    const { data: files } = await db.storage.from('brand-videos').list('dashboard', { limit: 20 })
    const vid: any = files?.find((f: any) => f.name === 'brand-video.mp4')
    const t = vid?.updated_at || vid?.created_at
    if (t) stamp = String(new Date(t).getTime())
  } catch {}
  const { data: video } = db.storage.from('brand-videos').getPublicUrl('dashboard/brand-video.mp4')
  const { data: image } = db.storage.from('brand-videos').getPublicUrl('dashboard/brand-image.jpg')
  const media: Media = { image: image.publicUrl + '?v=' + stamp, video: video.publicUrl + '?v=' + stamp, pages }
  cached = media
  return media
}

export default function BannerMedia({ focus = 'center 45%', page }: { focus?: string; page?: string }) {
  const [image, setImage] = useState(cached?.image || '/login-poster.webp')
  const [video, setVideo] = useState('')
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    let alive = true
    const conn = (navigator as any).connection
    const stillOnly =
      window.matchMedia('(max-width:700px)').matches ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      conn?.saveData === true
    resolveMedia().then(m => {
      if (!alive) return
      const probe = new Image()
      probe.onload = () => alive && setImage(m.image)
      probe.src = m.image
      if (!stillOnly) setVideo((page && m.pages[page]) || m.video)
    })
    return () => { alive = false }
  }, [page])

  return (
    <div className="bannerMedia" aria-hidden="true">
      <img src={image} alt="" style={{ objectPosition: focus }} />
      {video && (
        <video
          src={video}
          muted
          loop
          autoPlay
          playsInline
          preload="metadata"
          style={{ objectPosition: focus }}
          className={playing ? 'isPlaying' : ''}
          onPlaying={e => { const v: any = e.currentTarget; if (typeof v.requestVideoFrameCallback === 'function') v.requestVideoFrameCallback(() => setPlaying(true)); else setTimeout(() => setPlaying(true), 250) }}
          onError={() => setVideo(v => (cached && v !== cached.video ? cached.video : ''))}
        />
      )}
      <i className="bannerShade" />
    </div>
  )
}

export function resetBannerMediaCache() { cached = null; pending = null }
