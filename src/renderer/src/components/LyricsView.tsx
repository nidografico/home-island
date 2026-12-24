import { useEffect, useRef } from 'react'
import type { Player } from '../player'
import type { LyricsState } from '../lyrics'
import { cx } from '../util'
import { controls, type Current } from './MusicView'
import { Music } from './Icons'

export function LyricsView({ cur, player, state }: { cur: Current | null; player: Player; state: LyricsState }) {
  const list = useRef<HTMLDivElement>(null)
  const { lyrics, loading, active } = state

  // Mantiene la línea que suena cerca de la parte de arriba, para leer las que vienen debajo.
  useEffect(() => {
    const box = list.current
    const el = box?.querySelector<HTMLElement>(`[data-i="${active}"]`)
    if (!box || !el || active < 0) return
    box.scrollTo({ top: Math.max(0, el.offsetTop - 56), behavior: 'smooth' })
  }, [active])

  if (!cur) return <div className="hint lyr-hint">Reproduce una canción para ver su letra aquí.</div>

  const head = (
    <div className="lyr-head">
      <div className="thumb" style={cur.artwork ? { backgroundImage: `url("${cur.artwork}")` } : undefined}>
        {!cur.artwork && <Music />}
      </div>
      <div className="row-text">
        <strong>{lyrics?.track || cur.title}</strong>
        <span>{lyrics?.artist || cur.artist}</span>
      </div>
      {lyrics?.synced && <span className="chip">Sincronizada</span>}
    </div>
  )

  if (loading) return <div className="lyrics">{head}<div className="hint">Buscando la letra…</div></div>
  if (!lyrics) return <div className="lyrics">{head}<div className="hint">No encontramos la letra de esta canción.</div></div>
  if (lyrics.instrumental) return <div className="lyrics">{head}<div className="hint">🎶 Instrumental</div></div>

  const seek = controls(cur, player).seek
  return (
    <div className="lyrics">
      {head}
      <div className="lyr-lines" ref={list}>
        {lyrics.synced
          ? lyrics.synced.map((l, i) => (
              <p
                key={i}
                data-i={i}
                className={cx('lyr-line', i === active && 'on', i < active && 'past')}
                onClick={() => seek(l.t)}
                title="Ir a esta línea"
              >
                {l.text || '♪'}
              </p>
            ))
          : lyrics.plain?.split('\n').map((l, i) => (
              <p key={i} className="lyr-line plain">{l || '\u00a0'}</p>
            ))}
        <div className="lyr-pad" />
      </div>
      <span className="lyr-credit">Letra: LRCLIB</span>
    </div>
  )
}
