'use client'
import { useEffect, useState } from 'react'
import { supabase as db } from '@/lib/supabase'

// Page banner background: the same brand film and still image the dashboard uses,
// so after one dashboard visit both come from the browser cache.
// Phones, data-saver and reduced-motion users get the still image only.
let cached: { image: string; video: string } | null = null

async function resolveMedia() {
  if (cached) return cached
  let stamp = new Date().toISOString().slice(0, 10)
  try {
    const { data: files } = await db.storage.from('brand-videos').list('dashboard', { limit: 20 })
    const vid: any = files?.find((f: any) => f.name === 'brand-video.mp4')
    const t = vid?.updated_at || vid?.created_at
    if (t) stamp = String(new Date(t).getTime())
  } catch {}
  const { data: video } = db.storage.from('brand-videos').getPublicUrl('dashboard/brand-video.mp4')
  const { data: image } = db.storage.from('brand-videos').getPublicUrl('dashboard/brand-image.jpg')
  cached = { image: image.publicUrl + '?v=' + stamp, video: video.publicUrl + '?v=' + stamp }
  return cached
}

export default function BannerMedia({ focus = 'center 45%' }: { focus?: string }) {
  const [image, setImage] = useState('/login-poster.webp')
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
      if (!stillOnly) setVideo(m.video)
    })
    return () => { alive = false }
  }, [])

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
          onPlaying={() => setPlaying(true)}
          onError={() => setVideo('')}
        />
      )}
      <i className="bannerShade" />
    </div>
  )
}
