import { useEffect, useState } from 'react'
import type { MusicService, Settings } from '../../../shared/types'
import { cx } from '../util'
import { Check } from './Icons'

const WEB_MODE = 'Se abrió el navegador para que inicies sesión. Lo que escuches allí aparece en la isla y lo controlas desde aquí.'

const SERVICES: Array<{ id: MusicService; name: string; desc: string; mac?: boolean }> = [
  { id: 'ytmusic', name: 'YouTube Music', desc: 'Gratis. Busca y escucha dentro de la isla, solo música.' },
  { id: 'spotify', name: 'Spotify', desc: 'Conecta tu cuenta en el navegador. Buscas aquí y suena en Spotify.' },
  { id: 'apple', name: 'Apple Music', desc: 'Controla la app Música de tu Mac.', mac: true },
  { id: 'none', name: 'Ninguno', desc: 'Solo mostrar y controlar lo que suene en tu equipo.' }
]

export function MusicServicePicker({ settings, update, platform }: { settings: Settings; update: (p: Partial<Settings>) => void; platform: string }) {
  const [sp, setSp] = useState<{ connected: boolean; hasClientId: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const refresh = () => window.island.spotify.status().then(setSp)
  useEffect(() => {
    refresh()
  }, [settings.spotifyClientId])

  const connect = async () => {
    setBusy(true)
    setError('')
    const r = await window.island.spotify.connect()
    setBusy(false)
    if (!r.ok) setError(r.error === 'TIMEOUT' ? 'Se agotó el tiempo. Vuelve a intentarlo.' : r.error === 'access_denied' ? 'No diste acceso en Spotify.' : 'No se pudo conectar con Spotify.')
    refresh()
  }

  // Al elegir un servicio con cuenta se abre de una vez el navegador para conectarla.
  const [auto, setAuto] = useState<MusicService | null>(null)
  const choose = async (id: MusicService) => {
    update({ musicService: id })
    if (id === 'spotify') {
      const s = await window.island.spotify.status()
      if (!s.hasClientId) window.island.service.openWeb('spotify')
      else if (!s.connected) connect()
    } else if (id === 'ytmusic') setAuto('ytmusic')
  }

  return (
    <div className="services">
      <div className="service-grid">
        {SERVICES.filter((s) => !s.mac || platform === 'darwin').map((s) => (
          <button key={s.id} className={cx('service', settings.musicService === s.id && 'on', `svc-${s.id}`)} onClick={() => choose(s.id)}>
            <span className="service-dot">{settings.musicService === s.id && <Check width={12} height={12} />}</span>
            <strong>{s.name}</strong>
            <span>{s.desc}</span>
          </button>
        ))}
      </div>

      {settings.musicService === 'spotify' && sp && (
        <div className="service-detail">
          {!sp.hasClientId ? (
            <div className="service-row">
              <span className="dim">{WEB_MODE}</span>
              <button className="btn sm primary" onClick={() => window.island.service.openWeb('spotify')}>Abrir Spotify</button>
            </div>
          ) : sp.connected ? (
            <div className="service-row">
              <span className="badge b-granted"><Check width={11} height={11} /> Spotify conectado</span>
              <button className="btn sm ghost" onClick={async () => { await window.island.spotify.disconnect(); refresh() }}>Desconectar</button>
            </div>
          ) : (
            <div className="service-row">
              <span>Se abrirá tu navegador para que entres con tu cuenta de Spotify.</span>
              <button className="btn sm primary" disabled={busy} onClick={connect}>{busy ? 'Esperando al navegador…' : 'Conectar con Spotify'}</button>
            </div>
          )}
          {error && <span className="hint err">{error}</span>}
        </div>
      )}

      {settings.musicService === 'ytmusic' && <YouTubeAccount settings={settings} autoConnect={auto === 'ytmusic'} onAutoDone={() => setAuto(null)} />}
    </div>
  )
}

function YouTubeAccount({ settings, autoConnect, onAutoDone }: { settings: Settings; autoConnect: boolean; onAutoDone: () => void }) {
  const [acc, setAcc] = useState<{ connected: boolean; hasClientId: boolean; name?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const refresh = () => window.island.google.status().then(setAcc)
  useEffect(() => {
    refresh()
  }, [settings.googleClientId])

  const connect = async () => {
    setBusy(true)
    setError('')
    const r = await window.island.google.connect()
    setBusy(false)
    if (!r.ok) setError(r.error === 'TIMEOUT' ? 'Se agotó el tiempo. Vuelve a intentarlo.' : r.error === 'access_denied' ? 'No diste acceso en el navegador.' : 'No se pudo conectar con Google.')
    refresh()
  }

  useEffect(() => {
    if (!autoConnect || !acc) return
    onAutoDone()
    if (!acc.hasClientId) window.island.service.openWeb('ytmusic')
    else if (!acc.connected && !busy) connect()
  }, [autoConnect, acc])

  if (!acc) return null
  return (
    <div className="service-detail">
      <span className="dim">Buscar y escuchar funciona sin cuenta. Con tu cuenta ves tus listas y tus «me gusta» en la isla.</span>
      {!acc.hasClientId ? (
        <div className="service-row">
          <span className="dim">{WEB_MODE}</span>
          <button className="btn sm primary" onClick={() => window.island.service.openWeb('ytmusic')}>Abrir YouTube Music</button>
        </div>
      ) : acc.connected ? (
        <div className="service-row">
          <span className="badge b-granted"><Check width={11} height={11} /> Conectado{acc.name ? ` como ${acc.name}` : ''}</span>
          <button className="btn sm ghost" onClick={async () => { await window.island.google.disconnect(); refresh() }}>Cerrar sesión</button>
        </div>
      ) : (
        <div className="service-row">
          <span>Se abrirá tu navegador para que entres con tu cuenta de Google.</span>
          <button className="btn sm primary" disabled={busy} onClick={connect}>{busy ? 'Esperando al navegador…' : 'Iniciar sesión'}</button>
        </div>
      )}
      {error && <span className="hint err">{error}</span>}
    </div>
  )
}
