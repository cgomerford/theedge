'use client'
import { useEffect, useRef } from 'react'

/** The demonstration pitch, filmed from the game. Plays only while on screen, and never for someone who asked for less motion or is saving data: they see the still. */
export default function Film() {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current; if (!v) return
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (saving || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause() }, { threshold: .25 })
    io.observe(v); return () => io.disconnect()
  }, [])
  return (
    <div className="cs-film">
      <video ref={ref} src="/called-shot/media/demo.mp4" poster="/called-shot/media/demo.webp" muted loop playsInline preload="metadata" width={680} height={900}
        aria-label="One pitch of Called Shot from behind the plate: a pitch is chosen, a target is placed, and the pitcher throws. The call was the right pitch, close to the spot, for 90 points." />
    </div>
  )
}
