import { net } from 'electron'
import type { CalEvent } from '../shared/types'

// Descarga el .ics de una URL (webcal:// o https://) usando la red de Electron.
function download(url: string): Promise<string> {
  const https = url.replace(/^webcal:\/\//i, 'https://')
  return new Promise((resolve, reject) => {
    const req = net.request(https)
    let data = ''
    req.on('response', (res) => {
      if ((res.statusCode ?? 0) >= 400) return reject(new Error('HTTP_' + res.statusCode))
      res.on('data', (c) => (data += c.toString()))
      res.on('end', () => resolve(data))
    })
    req.on('error', reject)
    req.end()
  })
}

// Convierte una fecha ICS (20261224 o 20261224T090000Z) en epoch ms.
function parseDate(v: string): { ms: number; allDay: boolean } | null {
  const date = v.match(/^(\d{4})(\d{2})(\d{2})$/)
  if (date) {
    const [, y, m, d] = date
    return { ms: new Date(Number(y), Number(m) - 1, Number(d)).getTime(), allDay: true }
  }
  const dt = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/)
  if (dt) {
    const [, y, m, d, hh, mm, ss, z] = dt
    const nums = [Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)] as const
    const ms = z ? Date.UTC(...nums) : new Date(...nums).getTime()
    return { ms, allDay: false }
  }
  return null
}

const unescape = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\')

/** Descarga y lee el calendario; devuelve los próximos eventos (sin repetir eventos periódicos). */
export async function upcoming(url: string, limit = 8): Promise<CalEvent[]> {
  const raw = await download(url)
  // Desdobla líneas plegadas (las que empiezan con espacio continúan la anterior).
  const text = raw.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '')
  const events: CalEvent[] = []
  let cur: Partial<CalEvent> & { recurring?: boolean } = {}
  let inEvent = false
  for (const line of text.split('\n')) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true
      cur = {}
      continue
    }
    if (line === 'END:VEVENT') {
      inEvent = false
      if (cur.title && typeof cur.start === 'number' && !cur.recurring) events.push(cur as CalEvent)
      continue
    }
    if (!inEvent) continue
    const idx = line.indexOf(':')
    if (idx < 0) continue
    const key = line.slice(0, idx)
    const val = line.slice(idx + 1)
    const name = key.split(';')[0]
    if (name === 'SUMMARY') cur.title = unescape(val)
    else if (name === 'LOCATION') cur.location = unescape(val)
    else if (name === 'RRULE') cur.recurring = true
    else if (name === 'DTSTART') {
      const p = parseDate(val)
      if (p) {
        cur.start = p.ms
        cur.allDay = p.allDay
      }
    } else if (name === 'DTEND') {
      const p = parseDate(val)
      if (p) cur.end = p.ms
    }
  }
  // Desde el inicio de hoy en adelante, ordenados, limitados.
  const since = new Date()
  since.setHours(0, 0, 0, 0)
  return events
    .filter((e) => (e.end ?? e.start) >= since.getTime())
    .sort((a, b) => a.start - b.start)
    .slice(0, limit)
}
