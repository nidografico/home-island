import { useEffect, useRef, useState } from 'react'
import type { Track } from '../../shared/types'

export interface PlayerState {
  track: Track | null
  playing: boolean
  position: number
  duration: number
  queue: Track[]
  volume: number
  repeat: boolean
}

/** Reproductor interno: suena dentro de la isla (archivos locales o vistas previas de iTunes). */
export function usePlayer() {
  const audio = useRef<HTMLAudioElement>(new Audio())
  const [state, setState] = useState<PlayerState>({ track: null, playing: false, position: 0, duration: 0, queue: [], volume: 1, repeat: false })
  const queueRef = useRef<Track[]>([])

  useEffect(() => {
    const a = audio.current
    const sync = () =>
      setState((s) => ({ ...s, playing: !a.paused, position: a.currentTime, duration: Number.isFinite(a.duration) ? a.duration : s.track?.duration ?? 0 }))
    const ended = () => next()
    a.addEventListener('timeupdate', sync)
    a.addEventListener('play', sync)
    a.addEventListener('pause', sync)
    a.addEventListener('loadedmetadata', sync)
    a.addEventListener('ended', ended)
    return () => {
      a.removeEventListener('timeupdate', sync)
      a.removeEventListener('play', sync)
      a.removeEventListener('pause', sync)
      a.removeEventListener('loadedmetadata', sync)
      a.removeEventListener('ended', ended)
    }
  }, [])

  const srcFor = (t: Track) => (t.kind === 'local' && t.filePath ? window.island.search.mediaUrl(t.filePath) : t.previewUrl ?? '')

  const play = (t: Track, queue?: Track[]) => {
    if (queue) queueRef.current = queue
    const src = srcFor(t)
    if (!src) return
    window.island.youtube.pause()
    audio.current.src = src
    audio.current.play().catch(() => {})
    setState((s) => ({ ...s, track: t, queue: queueRef.current, position: 0 }))
  }

  const step = (dir: 1 | -1) => {
    const q = queueRef.current
    setState((s) => {
      const i = q.findIndex((t) => t.id === s.track?.id)
      const nextTrack = q[i + dir]
      if (nextTrack) setTimeout(() => play(nextTrack), 0)
      return s
    })
  }
  function next() {
    step(1)
  }
  const prev = () => {
    if (audio.current.currentTime > 3) audio.current.currentTime = 0
    else step(-1)
  }
  const toggle = () => (audio.current.paused ? audio.current.play().catch(() => {}) : audio.current.pause())
  const seek = (t: number) => {
    audio.current.currentTime = t
  }
  const stop = () => {
    audio.current.pause()
    audio.current.removeAttribute('src')
    setState((s) => ({ ...s, track: null, playing: false, position: 0, duration: 0, queue: [] }))
  }
  const setVolume = (v: number) => {
    audio.current.volume = Math.max(0, Math.min(1, v))
    setState((s) => ({ ...s, volume: audio.current.volume }))
  }
  const toggleRepeat = () => {
    audio.current.loop = !audio.current.loop
    setState((s) => ({ ...s, repeat: audio.current.loop }))
  }

  return { state, play, toggle, next, prev, seek, stop, setVolume, toggleRepeat }
}

export type Player = ReturnType<typeof usePlayer>
