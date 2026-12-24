import { useEffect, useState } from 'react'
import type { Settings, UpdateStatus } from '../../../shared/types'
import { baseName } from '../util'
import { Close, Plus } from './Icons'
import { PermissionRows, usePermissions } from './Permissions'
import { Toggle } from './SetupWizard'

interface Props {
  settings: Settings
  update: (p: Partial<Settings>) => void
  addMusicFolder: () => Promise<void>
  onSetup: () => void
}

const updateText = (u: UpdateStatus): string =>
  ({
    idle: 'Sin revisar',
    checking: 'Buscando…',
    none: 'Estás al día',
    available: `Versión ${u.version} disponible`,
    downloading: `Descargando ${u.version ?? ''} ${u.progress != null ? u.progress + '%' : ''}`,
    downloaded: `Versión ${u.version} lista para instalar`,
    error: 'No se pudo revisar',
    dev: 'Modo desarrollo'
  })[u.state]

export function SettingsView({ settings, update, addMusicFolder, onSetup }: Props) {
  const { status, refresh } = usePermissions()
  const [info, setInfo] = useState<{ version: string; platform: string; notch?: boolean; notchWidth?: number; barHeight?: number; model?: string } | null>(null)
  const [upd, setUpd] = useState<UpdateStatus>({ state: 'idle' })
  const [indexed, setIndexed] = useState<number | null>(null)

  useEffect(() => {
    window.island.app.info().then(setInfo)
    window.island.updates.status().then(setUpd)
    return window.island.updates.onStatus(setUpd)
  }, [])

  return (
    <div className="settings">
      <section>
        <div className="sec-head">
          <h4>Permisos</h4>
          <button className="link" onClick={onSetup}>Abrir modo config</button>
        </div>
        {status && <PermissionRows status={status} refresh={refresh} onPickMusic={async () => { await addMusicFolder(); refresh() }} />}
      </section>

      <section>
        <div className="sec-head">
          <h4>Carpetas de música</h4>
          <button className="link" onClick={async () => setIndexed(await window.island.search.reindex())}>
            Volver a indexar{indexed != null ? ` (${indexed} canciones)` : ''}
          </button>
        </div>
        <div className="chips">
          {settings.musicFolders.map((f) => (
            <span key={f} className="chip" title={f}>
              {baseName(f)}
              <button className="chip-x" onClick={() => update({ musicFolders: settings.musicFolders.filter((x) => x !== f) })}>
                <Close width={10} height={10} />
              </button>
            </span>
          ))}
          <button className="chip chip-btn" onClick={addMusicFolder}><Plus width={12} height={12} /> Agregar</button>
        </div>
      </section>

      <section>
        <div className="sec-head">
          <h4>YouTube</h4>
          <button className="link" onClick={() => window.island.app.openUrl('https://developers.google.com/youtube/v3/getting-started')}>
            Cómo obtener una clave
          </button>
        </div>
        <div className="yt-key">
          <input
            type="password"
            placeholder="Clave de API de YouTube (opcional)"
            defaultValue={settings.youtubeApiKey}
            onBlur={(e) => update({ youtubeApiKey: e.target.value.trim() })}
            spellCheck={false}
          />
          <span className="row-dim">{settings.youtubeApiKey ? 'Resultados dentro de la isla' : 'Sin clave: YouTube se abre dentro de Home Island'}</span>
        </div>
      </section>

      <section>
        <h4>General</h4>
        <div className="prefs">
          <Toggle label="Abrir al iniciar sesión" value={settings.launchAtLogin} onChange={(v) => update({ launchAtLogin: v })} />
          <Toggle label="Mostrar la letra en la isla cerrada" value={settings.lyricsInPill} onChange={(v) => update({ lyricsInPill: v })} />
          <Toggle label="Mostrar en la isla las notificaciones de otras apps" value={settings.mirrorNotifications} onChange={(v) => update({ mirrorNotifications: v })} />
          <Toggle label="Notificar cambios de canción" value={settings.notifyOnTrackChange} onChange={(v) => update({ notifyOnTrackChange: v })} />
          <Toggle label="Actualizar automáticamente desde GitHub" value={settings.autoUpdate} onChange={(v) => update({ autoUpdate: v })} />
          <label className="toggle">
            <span>Tiempo antes de cerrar la isla</span>
            <select value={settings.collapseDelay} onChange={(e) => update({ collapseDelay: Number(e.target.value) })}>
              <option value={300}>Rápido</option>
              <option value={800}>Normal</option>
              <option value={1600}>Lento</option>
            </select>
          </label>
        </div>
      </section>

      <section>
        <h4>Versión</h4>
        <div className="version">
          <span>Home Island {info?.version} · {info?.platform === 'darwin' ? 'macOS' : info?.platform === 'win32' ? 'Windows' : info?.platform}</span>
          {info?.platform === 'darwin' && (
            <span className="row-dim">
              {info.model} · {info.notch ? `notch ${info.notchWidth}×${info.barHeight} pt` : 'sin notch'}
            </span>
          )}
          <span className="row-dim">{updateText(upd)}</span>
          <button className="btn sm" onClick={() => window.island.updates.check()}>Buscar</button>
          {(upd.state === 'available' || upd.state === 'downloaded') && (
            <button className="btn sm primary" onClick={() => window.island.updates.install()}>
              {upd.state === 'downloaded' ? 'Reiniciar e instalar' : 'Descargar'}
            </button>
          )}
          <button className="btn sm ghost" onClick={() => window.island.app.openUrl('https://github.com/nidografico/home-island')}>GitHub</button>
          <button className="btn sm ghost danger" onClick={() => window.island.app.quit()}>Salir</button>
        </div>
      </section>
    </div>
  )
}
