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
export function SearchView({ player, service, onConfigure, initialQuery }: { player: Player; service: MusicService; onConfigure: () => void; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery ?? '')
  const [local, setLocal] = useState<Track[]>([])
  const [remote, setRemote] = useState<Track[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [spotifyReady, setSpotifyReady] = useState(true)
  const yt = useYouTubeAccount(service === 'ytmusic', onConfigure)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    window.island.island.focus()
    setTimeout(() => input.current?.focus(), 80)
    if (service === 'spotify') window.island.spotify.status().then((s) => setSpotifyReady(s.connected))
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
        onChange={(e) => {
          setQ(e.target.value)
          yt.close()
        }}
        onKeyDown={(e) => e.key === 'Enter' && service === 'ytmusic' && q.trim() && window.island.youtube.search(q.trim())}
        placeholder={PLACEHOLDER[service]}
        spellCheck={false}
      />
      {service === 'ytmusic' && (
        <button
          className={cx('btn sm ghost acct', yt.open && 'on')}
          title={yt.account?.connected ? `Tu música (${yt.account.name ?? 'cuenta de Google'})` : 'Iniciar sesión en YouTube Music en tu navegador'}
          disabled={yt.busy}
          onClick={yt.click}
        >
          {yt.account?.picture && <img src={yt.account.picture} alt="" referrerPolicy="no-referrer" />}
          {yt.busy ? 'Esperando al navegador…' : yt.account?.connected ? 'Mi música' : 'Cuenta'}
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
        {yt.notice && <div className={cx('hint sm', yt.notice.err && 'err')}>{yt.notice.text}</div>}
        {yt.open ? <YouTubeLibrary yt={yt} /> : <YouTubeHost />}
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

type Lists = Array<{ id: string; title: string; count: number; artwork?: string }>

/** Cuenta de YouTube Music: el acceso se da en el navegador predeterminado del equipo. */
function useYouTubeAccount(active: boolean, onConfigure: () => void) {
  const [account, setAccount] = useState<{ connected: boolean; hasClientId: boolean; name?: string; picture?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState<{ text: string; err?: boolean } | null>(null)
  const refresh = () => window.island.google.status().then(setAccount)
  useEffect(() => {
    if (active) refresh()
  }, [active])

  const click = async () => {
    setNotice(null)
    if (account?.connected) return setOpen((o) => !o)
    if (!account?.hasClientId) {
      window.island.service.openWeb('ytmusic')
      return setNotice({ text: 'Se abrió el navegador para que inicies sesión en YouTube Music. Lo que suene allí aparece en la isla.' })
    }
    setBusy(true)
    setNotice({ text: 'Se abrió tu navegador: inicia sesión con Google y acepta el acceso. Luego vuelve aquí.' })
    const r = await window.island.google.connect()
    setBusy(false)
    await refresh()
    if (r.ok) {
      setNotice(null)
      setOpen(true)
    } else {
      setNotice({
        err: true,
        text:
          r.error === 'TIMEOUT' ? 'Se agotó el tiempo. Vuelve a pulsar Cuenta.'
          : r.error === 'access_denied' ? 'No diste acceso en el navegador.'
          : r.error === 'EADDRINUSE' ? 'Ya hay un inicio de sesión abierto en el navegador.'
          : 'No se pudo conectar con Google. Vuelve a intentarlo.'
      })
    }
  }
  return { account, busy, open, notice, click, close: () => setOpen(false), refresh }
}

function YouTubeLibrary({ yt }: { yt: ReturnType<typeof useYouTubeAccount> }) {
  const [lists, setLists] = useState<Lists | null>(null)
  const [current, setCurrent] = useState<{ id: string; title: string } | null>(null)
  const [tracks, setTracks] = useState<Track[] | null>(null)
  const [error, setError] = useState('')

  const fail = async (e?: string) => {
    if (e === 'NOT_CONNECTED') {
      await yt.refresh()
      yt.close()
      return
    }
    setError(e === 'quotaExceeded' ? 'Se alcanzó el límite diario de la API de YouTube.' : 'No se pudo cargar tu música.')
  }

  useEffect(() => {
    window.island.google.playlists().then((r) => (r.ok ? setLists(r.items ?? []) : fail(r.error)))
  }, [])

  const openList = (l: { id: string; title: string }) => {
    setCurrent(l)
    setTracks(null)
    window.island.google.playlist(l.id).then((r) => (r.ok ? setTracks(r.items ?? []) : fail(r.error)))
  }

  const play = (t: Track) => {
    window.island.youtube.play(t)
    yt.close()
  }

  return (
    <div className="list">
      <div className="lib-head">
        {current ? (
          <button className="link" onClick={() => setCurrent(null)}>‹ Tus listas</button>
        ) : (
          <span>{yt.account?.name ? `Música de ${yt.account.name}` : 'Tu música'}</span>
        )}
        <button
          className="link"
          onClick={async () => {
            await window.island.google.disconnect()
            await yt.refresh()
            yt.close()
          }}
        >
          Cerrar sesión
        </button>
      </div>
      {error && <div className="hint err">{error}</div>}
      {!current ? (
        <>
          {!lists && !error && <div className="hint">Cargando tus listas…</div>}
          {lists?.map((l) => (
            <div key={l.id} className="row" onClick={() => openList(l)}>
              <div className="thumb" style={l.artwork ? { backgroundImage: `url("${l.artwork}")` } : undefined}>{!l.artwork && <Music />}</div>
              <div className="row-text">
                <strong>{l.title}</strong>
                <span>{l.id === 'LL' ? 'Lo que marcaste con me gusta' : `${l.count} canciones`}</span>
              </div>
            </div>
          ))}
        </>
      ) : (
        <>
          <div className="list-label">{current.title}</div>
          {!tracks && !error && <div className="hint">Cargando…</div>}
          {tracks?.length === 0 && <div className="hint">Esta lista está vacía.</div>}
          {tracks?.map((t) => (
            <div key={t.id} className="row" onClick={() => play(t)} title="Clic para reproducir">
              <div className="thumb" style={t.artwork ? { backgroundImage: `url("${t.artwork}")` } : undefined}>{!t.artwork && <Music />}</div>
              <div className="row-text">
                <strong>{t.title}</strong>
                <span>{t.artist}</span>
              </div>
              <Play width={15} height={15} className="row-play" />
            </div>
          ))}
        </>
      )}
    </div>
  )
}
