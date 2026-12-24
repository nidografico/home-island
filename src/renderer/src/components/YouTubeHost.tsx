import { useLayoutEffect, useRef } from 'react'

/** Hueco donde el proceso principal coloca YouTube Music dentro de la isla. */
export function YouTubeHost() {
  const host = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const report = () => {
      const r = el.getBoundingClientRect()
      window.island.youtube.setHost(r.width > 40 && r.height > 40 ? { x: r.x, y: r.y, width: r.width, height: r.height } : null)
    }
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    const t = setInterval(report, 500) // por si la isla se mueve o termina de animarse
    return () => {
      ro.disconnect()
      clearInterval(t)
      window.island.youtube.setHost(null)
    }
  }, [])

  return (
    <div ref={host} className="yt-host">
      <span className="hint">Cargando YouTube Music…</span>
    </div>
  )
}
