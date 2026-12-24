import { DatabaseSync } from 'node:sqlite'
import { winDbPath, type RawNotification, type Reader } from './paths'

let db: DatabaseSync | null = null

function open(): DatabaseSync {
  if (!db) db = new DatabaseSync(winDbPath(), { readOnly: true })
  return db
}

const decode = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&')

/** Extrae los <text> del XML de la notificación (toast). */
function parseToast(xml: string): { title: string; body: string } {
  const texts = [...xml.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, '')).trim()).filter(Boolean)
  return { title: texts[0] ?? '', body: texts.slice(1).join(' · ') }
}

export const readWindows: Reader = (afterId) => {
  let d: DatabaseSync
  try {
    d = open()
  } catch (e) {
    db = null
    throw e
  }
  const max = d.prepare('SELECT MAX(Id) AS m FROM Notification').get() as { m: number | null }
  const maxId = Number(max?.m ?? 0)
  if (afterId >= maxId) return { items: [], maxId }
  const rows = d
    .prepare(
      "SELECT n.Id AS id, h.PrimaryId AS appId, n.Payload AS payload FROM Notification n JOIN NotificationHandler h ON h.RecordId = n.HandlerId WHERE n.Id > ? AND n.Type = 'toast' ORDER BY n.Id LIMIT 20"
    )
    .all(afterId) as Array<{ id: number; appId: string; payload: Uint8Array | string }>
  const items: RawNotification[] = rows.map((r) => {
    const xml = typeof r.payload === 'string' ? r.payload : Buffer.from(r.payload).toString('utf8')
    const { title, body } = parseToast(xml)
    return { id: Number(r.id), appId: r.appId, title, body }
  })
  return { items, maxId }
}
