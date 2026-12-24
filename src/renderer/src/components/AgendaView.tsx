import { useEffect, useState } from 'react'
import type { CalEvent } from '../../../shared/types'

const DAY = 86400000

function dayLabel(ms: number): string {
  const d = new Date(ms)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const diff = Math.round((new Date(ms).setHours(0, 0, 0, 0) - today.getTime()) / DAY)
  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Mañana'
  return d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })
}

const timeLabel = (ms: number) => new Date(ms).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })

/** Próximos eventos del calendario (vía la URL iCal de los Ajustes). */
export function AgendaView({ onConfigure }: { onConfigure: () => void }) {
  const [events, setEvents] = useState<CalEvent[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    const load = () =>
      window.island.calendar.events().then((r) => {
        if (!alive) return
        if (r.ok) setEvents(r.items ?? [])
        else setError('No se pudo leer el calendario. Revisa la URL en Ajustes.')
      })
    load()
    const t = setInterval(load, 10 * 60 * 1000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])

  if (error) return <div className="hint err agenda-hint">{error} <button className="link" onClick={onConfigure}>Abrir Ajustes</button></div>
  if (!events) return <div className="hint">Cargando tu agenda…</div>
  if (!events.length) return <div className="hint">No hay eventos próximos.</div>

  // Agrupa por día.
  const groups: Array<{ day: string; items: CalEvent[] }> = []
  for (const ev of events) {
    const label = dayLabel(ev.start)
    const g = groups[groups.length - 1]
    if (g && g.day === label) g.items.push(ev)
    else groups.push({ day: label, items: [ev] })
  }

  return (
    <div className="agenda">
      {groups.map((g) => (
        <div key={g.day} className="agenda-group">
          <div className="agenda-day">{g.day}</div>
          {g.items.map((ev, i) => (
            <div key={i} className="agenda-item">
              <span className="agenda-time">{ev.allDay ? 'Todo el día' : timeLabel(ev.start)}</span>
              <div className="agenda-main">
                <strong>{ev.title}</strong>
                {ev.location && <span>{ev.location}</span>}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
