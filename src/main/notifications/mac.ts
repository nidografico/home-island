import { DatabaseSync } from 'node:sqlite'
import { parseBuffer } from 'bplist-parser'
import { macDbPath, type RawNotification, type Reader } from './paths'

let db: DatabaseSync | null = null

function open(): DatabaseSync {
  if (!db) db = new DatabaseSync(macDbPath(), { readOnly: true })
  return db
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '')

export const readMac: Reader = (afterId) => {
  let d: DatabaseSync
  try {
    d = open()
  } catch (e) {
    db = null
    throw e
  }
  const max = d.prepare('SELECT MAX(rec_id) AS m FROM record').get() as { m: number | null }
  const maxId = Number(max?.m ?? 0)
  if (afterId >= maxId) return { items: [], maxId }
  const rows = d
    .prepare('SELECT r.rec_id AS id, a.identifier AS appId, r.data AS data FROM record r JOIN app a ON a.app_id = r.app_id WHERE r.rec_id > ? ORDER BY r.rec_id LIMIT 20')
    .all(afterId) as Array<{ id: number; appId: string; data: Uint8Array }>
  const items: RawNotification[] = []
  for (const row of rows) {
    try {
      const [plist] = parseBuffer(Buffer.from(row.data)) as Array<{ req?: Record<string, unknown> }>
      const req = plist?.req ?? {}
      items.push({ id: Number(row.id), appId: row.appId, title: text(req.titl), subtitle: text(req.subt) || undefined, body: text(req.body) })
    } catch {
      /* registro ilegible: se omite */
    }
  }
  return { items, maxId }
}
