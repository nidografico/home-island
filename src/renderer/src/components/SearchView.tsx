import { useEffect, useRef, useState } from 'react'
import type { Track } from '../../../shared/types'
import type { Player } from '../player'
import { cx, fmtTime } from '../util'
import { External, Music, Play, Search } from './Icons'
import { Visualizer } from './Visualizer'

type Mode = 'local' | 'online'

export function SearchView({ player, active }: { player: Player; active: boolean }) {
  const [q, setQ] = useState('')
  const [mode, setMode] = useState<Mode>('local')
  const [results, setResults] = useState<Track[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (active) {
      window.island.island.focus()
      setTimeout(() => input.current?.focus(), 60)
    }
  }, [active])

  useEffect(() => {
    let cancelled = false
    const t = setTimeout(async () => {
      if (mode === 'online' && !q.trim()) {
        setResults([])
        return
      }
      setLoading(true)
      setError('')
      try {
        const r = mode === 'local' ? await window.island.search.local(q) : await window.island.search.online(q)
        if (!cancelled) setResults(r)
      } catch (e) {
        if (!cancelled) setError(mode === 'online' ? 'No se pudo conectar con el catálogo en línea.' : 'No se pudo leer la biblioteca.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 280)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [q, mode])

  return (
    <div className="search">
      <div className="search-bar">
        <Search />
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={mode === 'local' ? 'Buscar en tu biblioteca…' : 'Buscar canciones en línea…'}
          spellCheck={false}
        />
        <div className="seg">
          <button className={cx(mode === 'local' && 'on')} onClick={() => setMode('local')}>Mi música</button>
          <button className={cx(mode === 'online' && 'on')} onClick={() => setMode('online')}>En línea</button>
        </div>
      </div>
      <div className="list">
        {loading && !results.length && <div className="hint">Buscando…</div>}
        {error && <div className="hint err">{error}</div>}
        {!loading && !error && !results.length && (
          <div className="hint">
            {mode === 'local'
              ? 'No hay resultados. Agrega carpetas de música en Ajustes.'
              : 'Escribe para buscar. Las canciones en línea se escuchan como vista previa de 30 s.'}
          </div>
        )}
        {results.map((t) => {
          const isCurrent = player.state.track?.id === t.id
          return (
            <div key={t.id} className={cx('row', isCurrent && 'row-on')} onDoubleClick={() => player.play(t, results)}>
              <div className="thumb" style={t.artwork ? { backgroundImage: `url("${t.artwork}")` } : undefined}>
                {!t.artwork && <Music />}
              </div>
              <div className="row-text">
                <strong>{t.title}</strong>
                <span>{[t.artist, t.album].filter(Boolean).join(' — ')}</span>
              </div>
              {t.duration ? <span className="row-dim">{fmtTime(t.duration)}</span> : null}
              {isCurrent && <Visualizer playing={player.state.playing} />}
              {t.externalUrl && (
                <button className="icon-btn sm" title="Abrir en el navegador" onClick={() => window.island.app.openUrl(t.externalUrl!)}>
                  <External width={15} height={15} />
                </button>
              )}
              <button className="icon-btn sm" title="Reproducir" onClick={() => player.play(t, results)} disabled={!t.filePath && !t.previewUrl}>
                <Play width={16} height={16} />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
