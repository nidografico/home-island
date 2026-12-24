import { useEffect, useState } from 'react'
import type { MusicService, Settings } from '../../../shared/types'
import { cx } from '../util'
import { Check } from './Icons'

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
  const [clientId, setClientId] = useState(settings.spotifyClientId)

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

  return (
    <div className="services">
      <div className="service-grid">
        {SERVICES.filter((s) => !s.mac || platform === 'darwin').map((s) => (
          <button key={s.id} className={cx('service', settings.musicService === s.id && 'on', `svc-${s.id}`)} onClick={() => update({ musicService: s.id })}>
            <span className="service-dot">{settings.musicService === s.id && <Check width={12} height={12} />}</span>
            <strong>{s.name}</strong>
            <span>{s.desc}</span>
          </button>
        ))}
      </div>

      {settings.musicService === 'spotify' && sp && (
        <div className="service-detail">
          {!sp.hasClientId ? (
            <>
              <span>
                Para conectar Spotify hace falta el <b>Client ID</b> de una app de Spotify (una sola vez). Créala en el panel de
                desarrolladores con la Redirect URI <code>http://127.0.0.1:43821/callback</code> y pega aquí su Client ID.
              </span>
              <div className="yt-key">
                <input value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="Client ID de Spotify" spellCheck={false} />
                <button className="btn sm" disabled={!clientId.trim()} onClick={() => update({ spotifyClientId: clientId.trim() })}>Guardar</button>
                <button className="btn sm ghost" onClick={() => window.island.app.openUrl('https://developer.spotify.com/dashboard')}>Abrir panel</button>
              </div>
            </>
          ) : sp.connected ? (
            <div className="service-row">
              <span className="badge b-granted"><Check width={11} height={11} /> Spotify conectado</span>
              <button className="btn sm ghost" onClick={async () => { await window.island.spotify.disconnect(); refresh() }}>Desconectar</button>
            </div>
          ) : (
            <div className="service-row">
              <span>Se abrirá tu navegador para que inicies sesión en Spotify y des acceso a Home Island.</span>
              <button className="btn sm primary" disabled={busy} onClick={connect}>{busy ? 'Esperando al navegador…' : 'Conectar con Spotify'}</button>
            </div>
          )}
          {error && <span className="hint err">{error}</span>}
        </div>
      )}

      {settings.musicService === 'ytmusic' && <YouTubeAccount settings={settings} update={update} />}
    </div>
  )
}

function YouTubeAccount({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [acc, setAcc] = useState<{ connected: boolean; hasClientId: boolean; name?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [id, setId] = useState(settings.googleClientId)
  const [secret, setSecret] = useState(settings.googleClientSecret)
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

  if (!acc) return null
  return (
    <div className="service-detail">
      <span className="dim">Buscar y escuchar funciona sin cuenta. Con tu cuenta ves tus listas y tus «me gusta» en la isla.</span>
      {!acc.hasClientId ? (
        <>
          <span>
            Para iniciar sesión hace falta un cliente OAuth de Google (una sola vez): en Google Cloud activa la <b>YouTube Data API v3</b>,
            crea unas credenciales de tipo <b>App de escritorio</b> y pega aquí su ID y su secreto.
          </span>
          <div className="yt-key">
            <input value={id} onChange={(e) => setId(e.target.value)} placeholder="ID de cliente" spellCheck={false} />
            <input value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Secreto del cliente" spellCheck={false} />
            <button className="btn sm" disabled={!id.trim()} onClick={() => update({ googleClientId: id.trim(), googleClientSecret: secret.trim() })}>Guardar</button>
            <button className="btn sm ghost" onClick={() => window.island.app.openUrl('https://console.cloud.google.com/apis/credentials')}>Abrir Google Cloud</button>
          </div>
        </>
      ) : acc.connected ? (
        <div className="service-row">
          <span className="badge b-granted"><Check width={11} height={11} /> Conectado{acc.name ? ` como ${acc.name}` : ''}</span>
          <button className="btn sm ghost" onClick={async () => { await window.island.google.disconnect(); refresh() }}>Cerrar sesión</button>
        </div>
      ) : (
        <div className="service-row">
          <span>Se abrirá tu navegador predeterminado para que inicies sesión con Google y des acceso a Home Island.</span>
          <button className="btn sm primary" disabled={busy} onClick={connect}>{busy ? 'Esperando al navegador…' : 'Iniciar sesión'}</button>
        </div>
      )}
      {error && <span className="hint err">{error}</span>}
    </div>
  )
}
