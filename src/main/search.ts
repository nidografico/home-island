import { app } from 'electron'
import { readdir } from 'fs/promises'
import { basename, dirname, extname, join } from 'path'
import type { Track } from '../shared/types'

export const AUDIO_EXT = new Set(['.mp3', '.m4a', '.aac', '.flac', '.wav', '.ogg', '.opus', '.aiff', '.aif', '.wma'])

let index: Track[] = []
let indexedFor = ''
let building: Promise<void> | null = null

async function walk(dir: string, depth: number, out: Track[]): Promise<void> {
  if (depth < 0 || out.length >= 30000) return
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const e of entries) {
    if (e.name.startsWith('.')) continue
    const p = join(dir, e.name)
    if (e.isDirectory()) await walk(p, depth - 1, out)
    else if (AUDIO_EXT.has(extname(e.name).toLowerCase())) out.push(toTrack(p))
  }
}

function toTrack(p: string): Track {
  const name = basename(p, extname(p)).replace(/^\d+[\s.\-_]+/, '')
  const [a, ...rest] = name.split(' - ')
  const hasArtist = rest.length > 0
  return {
    id: 'local:' + p,
    kind: 'local',
    title: hasArtist ? rest.join(' - ') : name,
    artist: hasArtist ? a : basename(dirname(dirname(p))),
    album: basename(dirname(p)),
    filePath: p
  }
}

export async function buildIndex(folders: string[], force = false): Promise<number> {
  const key = folders.join('|')
  if (!force && key === indexedFor && index.length) return index.length
  if (!building) {
    building = (async () => {
      const out: Track[] = []
      for (const f of folders) await walk(f, 8, out)
      index = out
      indexedFor = key
    })().finally(() => (building = null))
  }
  await building
  return index.length
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export async function searchLocal(query: string, folders: string[]): Promise<Track[]> {
  await buildIndex(folders)
  const terms = norm(query).split(/\s+/).filter(Boolean)
  if (!terms.length) return index.slice(0, 50)
  return index
    .filter((t) => {
      const hay = norm(`${t.title} ${t.artist} ${t.album}`)
      return terms.every((term) => hay.includes(term))
    })
    .slice(0, 80)
}

export async function searchOnline(query: string, limit = 25): Promise<Track[]> {
  if (!query.trim()) return []
  const country = (app.getLocaleCountryCode() || 'US').toUpperCase()
  const url = `https://itunes.apple.com/search?media=music&entity=song&limit=${limit}&country=${country}&term=${encodeURIComponent(query)}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`iTunes respondió ${res.status}`)
  const data = (await res.json()) as { results: any[] }
  return data.results.map((r) => ({
    id: 'itunes:' + r.trackId,
    kind: 'online' as const,
    title: r.trackName,
    artist: r.artistName,
    album: r.collectionName ?? '',
    artwork: r.artworkUrl100?.replace('100x100bb', '400x400bb'),
    previewUrl: r.previewUrl,
    externalUrl: r.trackViewUrl,
    duration: r.trackTimeMillis ? r.trackTimeMillis / 1000 : undefined
  }))
}
