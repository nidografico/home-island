import { app } from 'electron'
import type { Lyrics } from '../shared/types'
import { cleanTitle } from './media'

// Letras desde LRCLIB (https://lrclib.net): servicio abierto, gratuito y sin clave.
const API = 'https://lrclib.net/api'
const cache = new Map<string, Lyrics | null>()

interface LrcRecord {
  trackName: string
  artistName: string
  duration: number
  instrumental: boolean
  plainLyrics: string | null
  syncedLyrics: string | null
}

function parseLrc(lrc: string): Lyrics['synced'] {
  const out: NonNullable<Lyrics['synced']> = []
  for (const line of lrc.split(/\r?\n/)) {
    const tags = [...line.matchAll(/\[(\d+):(\d+(?:[.,]\d+)?)\]/g)]
    if (!tags.length) continue
    const text = line.replace(/\[[^\]]*\]/g, '').trim()
    for (const t of tags) out.push({ t: Number(t[1]) * 60 + Number(t[2].replace(',', '.')), text })
  }
  return out.sort((a, b) => a.t - b.t)
}

async function call<T>(path: string): Promise<T | null> {
  const res = await fetch(`${API}${path}`, {
    headers: { 'User-Agent': `Home Island ${app.getVersion()} (https://github.com/nidografico/home-island)` }
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`LRCLIB respondió ${res.status}`)
  return (await res.json()) as T
}

function toLyrics(r: LrcRecord): Lyrics | null {
  if (r.instrumental) return { synced: null, plain: null, instrumental: true, track: r.trackName, artist: r.artistName }
  if (!r.syncedLyrics && !r.plainLyrics) return null
  return {
    synced: r.syncedLyrics ? parseLrc(r.syncedLyrics) : null,
    plain: r.plainLyrics,
    instrumental: false,
    track: r.trackName,
    artist: r.artistName
  }
}

/** Elige el resultado con letra sincronizada y la duración más parecida. */
function best(list: LrcRecord[], duration?: number): LrcRecord | undefined {
  const score = (r: LrcRecord) =>
    (r.syncedLyrics ? 0 : 1000) + (r.plainLyrics || r.syncedLyrics ? 0 : 5000) + (duration ? Math.abs(r.duration - duration) : 0)
  return [...list].sort((a, b) => score(a) - score(b))[0]
}

export async function getLyrics(title: string, artist: string, duration?: number, fromVideo = false): Promise<Lyrics | null> {
  const key = `${artist}|${title}`
  if (cache.has(key)) return cache.get(key)!
  const track = cleanTitle(title)
  let result: Lyrics | null = null
  try {
    if (!fromVideo && artist) {
      const q = new URLSearchParams({ track_name: track, artist_name: artist })
      if (duration) q.set('duration', String(Math.round(duration)))
      const exact = await call<LrcRecord>(`/get?${q}`)
      if (exact) result = toLyrics(exact)
    }
    if (!result) {
      // En videos el "artista" suele ser el canal, así que se busca por el título limpio.
      const q = fromVideo || !artist ? new URLSearchParams({ q: track }) : new URLSearchParams({ track_name: track, artist_name: artist })
      let list = (await call<LrcRecord[]>(`/search?${q}`)) ?? []
      if (!list.length && !fromVideo && artist) list = (await call<LrcRecord[]>(`/search?${new URLSearchParams({ q: `${artist} ${track}` })}`)) ?? []
      const hit = best(list, duration)
      if (hit) result = toLyrics(hit)
    }
  } catch {
    return null // sin conexión: no se guarda en caché para reintentar luego
  }
  cache.set(key, result)
  return result
}
