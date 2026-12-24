import { useEffect, useRef, useState } from 'react'
import type { Track } from '../../../shared/types'
import type { Player } from '../player'
import { cx, fmtTime } from '../util'
import { External, Music, Play, Search } from './Icons'
import { Visualizer } from './Visualizer'

type Mode = 'local' | 'online' | 'youtube'

export function SearchView({ player, active, hasYtKey, onOpenSettings }: { player: Player; active: boolean; hasYtKey: boolean; onOpenSettings: () => void }) {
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

  // YouTube gasta cuota por búsqueda: solo busca al pulsar Enter.
  const searchYouTube = async () => {
    if (!q.trim()) return
    if (!hasYtKey) {
      window.island.youtube.browse(q)
      return
    }
    setLoading(true)
    setError('')
    const r = await window.island.search.youtube(q)
    setLoading(false)
    if (r.ok) setResults(r.items ?? [])
    else
      setError(
        r.error === 'QUOTA' ? 'Se agotó la cuota diaria de YouTube. Vuelve a intentarlo mañana.' :
        r.error === 'BAD_KEY' ? 'La clave de API de YouTube no es válida. Revísala en Ajustes.' :
        'No se pudo buscar en YouTube.'
      )
  }

  const playTrack = (t: Track) => {
    if (t.kind === 'youtube') {
      player.stop()
      window.island.youtube.play(t, results)
    } else {
      player.play(t, results)
    }
  }

  useEffect(() => {
    setResults([])
    setError('')
  }, [mode])

  useEffect(() => {
    if (mode === 'youtube') return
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
          onKeyDown={(e) => e.key === 'Enter' && mode === 'youtube' && searchYouTube()}
          placeholder={mode === 'local' ? 'Buscar en tu biblioteca…' : mode === 'online' ? 'Buscar canciones en línea…' : 'Buscar en YouTube y pulsa Enter…'}
          spellCheck={false}
        />
        <div className="seg">
          <button className={cx(mode === 'local' && 'on')} onClick={() => setMode('local')}>Mi música</button>
          <button className={cx(mode === 'online' && 'on')} onClick={() => setMode('online')}>En línea</button>
          <button className={cx(mode === 'youtube' && 'on')} onClick={() => setMode('youtube')}>YouTube</button>
        </div>
      </div>
      <div className="list">
        {loading && !results.length && <div className="hint">Buscando…</div>}
        {error && <div className="hint err">{error}</div>}
        {!loading && !error && !results.length && (
          <div className="hint">
            {mode === 'local' ? (
              'No hay resultados. Agrega carpetas de música en Ajustes.'
            ) : mode === 'online' ? (
              'Escribe para buscar. Las canciones en línea se escuchan como vista previa de 30 s.'
            ) : hasYtKey ? (
              'Escribe y pulsa Enter. El video suena en el reproductor de Home Island, sin abrir el navegador.'
            ) : (
              <>
                Escribe y pulsa Enter: YouTube se abre dentro de Home Island para que elijas el video.
                <br />
                Para ver los resultados aquí mismo,{' '}
                <button className="link" onClick={onOpenSettings}>agrega una clave de YouTube en Ajustes</button>.
              </>
            )}
          </div>
        )}
        {results.map((t) => {
          const isCurrent = player.state.track?.id === t.id
          return (
            <div key={t.id} className={cx('row', isCurrent && 'row-on')} onDoubleClick={() => playTrack(t)}>
              <div className={cx('thumb', t.kind === 'youtube' && 'thumb-wide')} style={t.artwork ? { backgroundImage: `url("${t.artwork}")` } : undefined}>
                {!t.artwork && <Music />}
              </div>
              <div className="row-text">
                <strong>{t.title}</strong>
                <span>{[t.artist, t.album].filter(Boolean).join(' — ')}</span>
              </div>
              {t.duration ? <span className="row-dim">{fmtTime(t.duration)}</span> : null}
              {isCurrent && <Visualizer playing={player.state.playing} />}
              {t.externalUrl && t.kind !== 'youtube' && (
                <button className="icon-btn sm" title="Abrir en el navegador" onClick={() => window.island.app.openUrl(t.externalUrl!)}>
                  <External width={15} height={15} />
                </button>
              )}
              <button className="icon-btn sm" title="Reproducir" onClick={() => playTrack(t)} disabled={!t.filePath && !t.previewUrl && t.kind !== 'youtube'}>
                <Play width={16} height={16} />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
