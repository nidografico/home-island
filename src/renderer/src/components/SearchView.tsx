import { useEffect, useRef, useState } from 'react'
import type { MusicService, Track } from '../../../shared/types'
import type { Player } from '../player'
import { cx, fmtTime } from '../util'
import { Music, Play, Search } from './Icons'
import { Visualizer } from './Visualizer'
import { YouTubeHost } from './YouTubeHost'

const PLACEHOLDER: Record<MusicService, string> = {
  ytmusic: 'Busca una canción o artista en YouTube Music',
  spotify: 'Busca una canción o artista en Spotify',
  apple: 'Busca una canción o artista',
  none: 'Busca una canción o artista'
}

/** Búsqueda simple: un solo campo; los resultados vienen del servicio elegido y de tu equipo. */
export function SearchView({ player, service, initialQuery }: { player: Player; service: MusicService; onConfigure: () => void; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery ?? '')
  const [local, setLocal] = useState<Track[]>([])
  const [remote, setRemote] = useState<Track[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [spotifyReady, setSpotifyReady] = useState(true)
  const [ytSignedIn, setYtSignedIn] = useState(false)
  const [ytNotice, setYtNotice] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    window.island.island.focus()
    setTimeout(() => input.current?.focus(), 80)
    if (service === 'spotify') window.island.spotify.status().then((s) => setSpotifyReady(s.connected))
  }, [service])

  // Comprueba cada tanto si ya hay una cuenta iniciada en el reproductor de la isla.
  useEffect(() => {
    if (service !== 'ytmusic') return
    const check = () => window.island.youtube.accountStatus().then((s) => setYtSignedIn(s.signedIn)).catch(() => {})
    check()
    const t = setInterval(check, 3000)
    return () => clearInterval(t)
  }, [service])

  useEffect(() => {
    const term = q.trim()
    let cancelled = false
    const t = setTimeout(async () => {
      setError('')
      if (service === 'ytmusic') {
        if (term) window.island.youtube.search(term)
        return
      }
      if (!term) {
        setLocal([])
        setRemote([])
        return
      }
      setLoading(true)
      try {
        const [l, r] = await Promise.all([
          window.island.search.local(term).catch(() => []),
          service === 'spotify'
            ? window.island.spotify.search(term).then((x) => {
                if (!x.ok) throw new Error(x.error)
                return x.items ?? []
              })
            : window.island.search.online(term)
        ])
        if (cancelled) return
        setLocal(l.slice(0, 5))
        setRemote(r)
      } catch (e) {
        if (!cancelled) {
          const msg = String((e as Error).message)
          if (msg === 'NOT_CONNECTED') setSpotifyReady(false)
          setError(msg === 'NOT_CONNECTED' ? '' : 'No se pudo buscar. Revisa tu conexión.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, service === 'ytmusic' ? 650 : 320)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [q, service])

  const play = (t: Track, list: Track[]) => {
    if (t.kind === 'spotify' && t.externalUrl) {
      player.stop()
      window.island.spotify.play(t.externalUrl)
    } else {
      player.play(t, list)
    }
  }

  const bar = (
    <div className="search-bar big">
      <Search />
      <input
        ref={input}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && service === 'ytmusic' && q.trim() && window.island.youtube.search(q.trim())}
        placeholder={PLACEHOLDER[service]}
        spellCheck={false}
      />
      {service === 'ytmusic' && (
        <button
          className={cx('btn sm ghost acct', ytSignedIn && 'on')}
          title={ytSignedIn ? 'Tu cuenta está conectada en la isla' : 'Inicia sesión con tu cuenta dentro de la isla'}
          onClick={() => {
            setQ('')
            window.island.youtube.signIn()
            setYtNotice(
              ytSignedIn
                ? 'Tu cuenta ya está conectada. La música suena desde tu cuenta dentro de la isla.'
                : 'Inicia sesión aquí abajo con tu cuenta de Google. Al terminar, la música sonará desde tu cuenta dentro de la isla, sin anuncios si tienes Premium.'
            )
          }}
        >
          {ytSignedIn ? 'Mi cuenta' : 'Cuenta'}
        </button>
      )}
      {service === 'spotify' && (
        <button
          className="btn sm ghost"
          title="Iniciar sesión en Spotify en tu navegador"
          onClick={async () => {
            const r = await window.island.spotify.connect()
            if (r.ok) setSpotifyReady(true)
            else if (r.error === 'NO_CLIENT_ID') window.island.service.openWeb('spotify')
          }}
        >
          Cuenta
        </button>
      )}
    </div>
  )

  if (service === 'ytmusic') {
    return (
      <div className="search">
        {bar}
        {ytNotice && <div className="hint sm">{ytNotice}</div>}
        <YouTubeHost />
      </div>
    )
  }

  if (service === 'spotify' && !spotifyReady) {
    return (
      <div className="search">
        {bar}
        <div className="hint">
          Spotify todavía no está conectado. Pulsa <b>Cuenta</b> para iniciar sesión en tu navegador.
        </div>
      </div>
    )
  }

  const row = (t: Track, list: Track[]) => {
    const isCurrent = player.state.track?.id === t.id
    return (
      <div key={t.id} className={cx('row', isCurrent && 'row-on')} onClick={() => play(t, list)} title="Clic para reproducir">
        <div className="thumb" style={t.artwork ? { backgroundImage: `url("${t.artwork}")` } : undefined}>
          {!t.artwork && <Music />}
        </div>
        <div className="row-text">
          <strong>{t.title}</strong>
          <span>{[t.artist, t.album].filter(Boolean).join(' — ')}</span>
        </div>
        {t.duration ? <span className="row-dim">{fmtTime(t.duration)}</span> : null}
        {isCurrent ? <Visualizer playing={player.state.playing} /> : <Play width={15} height={15} className="row-play" />}
      </div>
    )
  }

  return (
    <div className="search">
      {bar}
      <div className="list">
        {!q.trim() && <div className="hint">Escribe el nombre de una canción o artista. Un clic y suena.</div>}
        {loading && !local.length && !remote.length && <div className="hint">Buscando…</div>}
        {error && <div className="hint err">{error}</div>}
        {local.length > 0 && <div className="list-label">En tu equipo</div>}
        {local.map((t) => row(t, local))}
        {remote.length > 0 && <div className="list-label">{service === 'spotify' ? 'Spotify' : 'Vistas previas (30 s)'}</div>}
        {remote.map((t) => row(t, remote))}
        {q.trim() && !loading && !error && !local.length && !remote.length && <div className="hint">Sin resultados para “{q.trim()}”.</div>}
      </div>
    </div>
  )
}
