import { useEffect, useState } from 'react'
import type { Settings, UpdateStatus } from '../../../shared/types'
import { baseName, openDonate } from '../util'
import { Close, External, Heart, Plus } from './Icons'
import { PermissionRows, usePermissions } from './Permissions'
import { MusicServicePicker } from './MusicServicePicker'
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
      <section className="donate-card">
        <div className="donate-main">
          <h4>Apoyar Home Island</h4>
          <p>Home Island es gratis y de código abierto. Si te sirve, puedes invitar a un café ☕</p>
        </div>
        <button className="btn primary donate-cta" onClick={openDonate}>
          <Heart width={15} height={15} /> Donar con PayPal
        </button>
      </section>

      <section>
        <h4>Servicio de música</h4>
        <MusicServicePicker settings={settings} update={update} platform={info?.platform ?? ''} />
      </section>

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
        <h4>General</h4>
        <div className="prefs">
          <Toggle label="Abrir al iniciar sesión" value={settings.launchAtLogin} onChange={(v) => update({ launchAtLogin: v })} />
          <Toggle label="Bloquear anuncios en YouTube Music (lo mejor posible)" value={settings.blockAds} onChange={(v) => update({ blockAds: v })} />
          <Toggle label="En la isla cerrada, mostrar la letra en lugar del título" value={settings.lyricsInPill} onChange={(v) => update({ lyricsInPill: v })} />
          <Toggle label="Mostrar en la isla las notificaciones de otras apps" value={settings.mirrorNotifications} onChange={(v) => update({ mirrorNotifications: v })} />
          <Toggle label="Actualizar automáticamente desde GitHub" value={settings.autoUpdate} onChange={(v) => update({ autoUpdate: v })} />
          <label className="toggle">
            <span>Clima (escribe tu ciudad; vacío para ocultarlo)</span>
            <input
              className="city-input"
              defaultValue={settings.weatherCity}
              placeholder="Ej.: Santo Domingo"
              spellCheck={false}
              onBlur={(e) => e.target.value.trim() !== settings.weatherCity && update({ weatherCity: e.target.value.trim() })}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          </label>
          <Toggle label="HUD de volumen en la isla" value={settings.volumeHud} onChange={(v) => update({ volumeHud: v })} />
          <Toggle label="Aviso al conectar o desconectar Bluetooth" value={settings.bluetoothAlerts} onChange={(v) => update({ bluetoothAlerts: v })} />
          <label className="toggle">
            <span>Tamaño de la isla</span>
            <select value={settings.islandSize} onChange={(e) => update({ islandSize: e.target.value as Settings['islandSize'] })}>
              <option value="compact">Compacta</option>
              <option value="normal">Normal</option>
              <option value="large">Grande</option>
            </select>
          </label>
          <label className="toggle">
            <span>Agenda (pega la URL iCal de tu calendario; vacío para ocultarla)</span>
            <input
              className="city-input"
              defaultValue={settings.calendarUrl}
              placeholder="https://…/basic.ics"
              spellCheck={false}
              onBlur={(e) => e.target.value.trim() !== settings.calendarUrl && update({ calendarUrl: e.target.value.trim() })}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          </label>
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
          <button className="btn sm ghost" onClick={() => window.island.app.openUrl('https://github.com/nidografico/home-island')}><External width={13} height={13} /> GitHub</button>
          <button className="btn sm ghost danger" onClick={() => window.island.app.quit()}>Salir</button>
        </div>
      </section>
    </div>
  )
}
