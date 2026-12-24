import { useEffect, useState } from 'react'
import type { NowPlaying } from '../../../shared/types'
import type { Player } from '../player'
import { fmtTime } from '../util'
import { Next, Pause, Play, Prev, Search, Close } from './Icons'
import { Visualizer } from './Visualizer'

export interface Current {
  internal: boolean
  title: string
  artist: string
  album: string
  artwork?: string
  playing: boolean
  position: number
  duration: number
  app?: string
  /** Video en un navegador (YouTube, etc.): el "artista" suele ser el canal. */
  fromVideo?: boolean
}

/** Une el reproductor interno y el del sistema en una sola vista. */
export function useCurrent(np: NowPlaying, player: Player): Current | null {
  const [tick, setTick] = useState(0)
  const [anchor, setAnchor] = useState({ pos: 0, at: Date.now() })
  useEffect(() => setAnchor({ pos: np.position ?? 0, at: Date.now() }), [np.position, np.title, np.playing])
  useEffect(() => {
    if (!np.playing) return
    const t = setInterval(() => setTick((x) => x + 1), 250)
    return () => clearInterval(t)
  }, [np.playing])
  void tick

  const p = player.state
  if (p.track) {
    return {
      internal: true,
      title: p.track.title,
      artist: p.track.artist,
      album: p.track.album,
      artwork: p.track.artwork,
      playing: p.playing,
      position: p.position,
      duration: p.duration || p.track.duration || 0,
      app: p.track.kind === 'online' ? 'Vista previa' : 'Home Island'
    }
  }
  if (np.source === 'none' || !np.title) return null
  const pos = np.playing ? anchor.pos + (Date.now() - anchor.at) / 1000 : anchor.pos
  return {
    internal: false,
    title: np.title,
    artist: np.artist,
    album: np.album,
    artwork: np.artwork,
    playing: np.playing,
    position: Math.min(pos, np.duration ?? pos),
    duration: np.duration ?? 0,
    app: np.app,
    fromVideo: np.source === 'system' && /safari|chrome|edge|firefox|brave|arc|opera|youtube/i.test(np.app ?? '')
  }
}

export function controls(cur: Current | null, player: Player) {
  const sys = window.island.media
  return {
    toggle: () => (cur?.internal ? player.toggle() : sys.command('toggle')),
    next: () => (cur?.internal ? player.next() : sys.command('next')),
    prev: () => (cur?.internal ? player.prev() : sys.command('prev')),
    seek: (t: number) => (cur?.internal ? player.seek(t) : sys.command('seek', t))
  }
}

/** Buscador directo: escribir y Enter, sin pasar por botones. */
function QuickSearch({ onSearch }: { onSearch: (q: string) => void }) {
  const [q, setQ] = useState('')
  return (
    <form
      className="search-bar big quick-search"
      onSubmit={(e) => {
        e.preventDefault()
        if (q.trim()) onSearch(q.trim())
      }}
    >
      <Search />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca una canción o artista" spellCheck={false} autoFocus />
    </form>
  )
}

export function MusicView({ cur, player, onSearch, onShowVideo }: { cur: Current | null; player: Player; onSearch: (q: string) => void; onShowVideo: () => void }) {
  if (!cur) {
    return (
      <div className="empty">
        <div className="empty-art"><Visualizer playing={false} bars={5} /></div>
        <div className="empty-main">
          <h3>¿Qué quieres escuchar?</h3>
          <QuickSearch onSearch={onSearch} />
          <p>Escribe una canción o artista y pulsa Enter.</p>
        </div>
      </div>
    )
  }
  const c = controls(cur, player)
  const pct = cur.duration ? (cur.position / cur.duration) * 100 : 0
  return (
    <div className="music">
      <div className="art" style={cur.artwork ? { backgroundImage: `url("${cur.artwork}")` } : undefined}>
        {!cur.artwork && <Visualizer playing={cur.playing} bars={5} />}
      </div>
      <div className="music-main">
        <div className="music-meta">
          <div className="music-titles">
            <h2 title={cur.title}>{cur.title}</h2>
            <p title={`${cur.artist} — ${cur.album}`}>{[cur.artist, cur.album].filter(Boolean).join(' — ')}</p>
          </div>
          <div className="music-app">
            {cur.app === 'YouTube Music' ? (
              <button className="chip chip-btn" onClick={onShowVideo} title="Abrir YouTube Music en la isla">YouTube Music</button>
            ) : (
              cur.app && <span className="chip">{cur.app}</span>
            )}
            {cur.internal && (
              <button className="icon-btn sm" title="Detener" onClick={player.stop}><Close /></button>
            )}
            <Visualizer playing={cur.playing} bars={5} className="viz-lg" />
          </div>
        </div>
        <div className="progress">
          <span>{fmtTime(cur.position)}</span>
          <div
            className="bar"
            onClick={(e) => {
              if (!cur.duration) return
              const r = e.currentTarget.getBoundingClientRect()
              c.seek(((e.clientX - r.left) / r.width) * cur.duration)
            }}
          >
            <div className="bar-fill" style={{ width: `${pct}%` }} />
          </div>
          <span>{fmtTime(cur.duration)}</span>
        </div>
        <div className="transport">
          <button className="icon-btn" onClick={c.prev} title="Anterior"><Prev width={22} height={22} /></button>
          <button className="icon-btn big" onClick={c.toggle} title={cur.playing ? 'Pausa' : 'Reproducir'}>
            {cur.playing ? <Pause width={26} height={26} /> : <Play width={26} height={26} />}
          </button>
          <button className="icon-btn" onClick={c.next} title="Siguiente"><Next width={22} height={22} /></button>
        </div>
      </div>
    </div>
  )
}
