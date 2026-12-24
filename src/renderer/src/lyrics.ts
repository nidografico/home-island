import { useEffect, useState } from 'react'
import type { Lyrics } from '../../shared/types'
import type { Current } from './components/MusicView'

export interface LyricsState {
  lyrics: Lyrics | null
  loading: boolean
  /** Índice de la línea que suena (letra sincronizada), o -1. */
  active: number
}

export function useLyrics(cur: Current | null): LyricsState {
  const [lyrics, setLyrics] = useState<Lyrics | null>(null)
  const [loading, setLoading] = useState(false)
  const key = cur ? `${cur.artist}|${cur.title}` : ''

  useEffect(() => {
    setLyrics(null)
    if (!cur) return
    let cancelled = false
    setLoading(true)
    window.island.lyrics
      .get(cur.title, cur.artist, cur.duration || undefined, cur.fromVideo)
      .then((l) => !cancelled && setLyrics(l))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  let active = -1
  if (lyrics?.synced && cur) {
    const t = cur.position + 0.25
    for (let i = 0; i < lyrics.synced.length; i++) {
      if (lyrics.synced[i].t <= t) active = i
      else break
    }
  }
  return { lyrics, loading, active }
}
