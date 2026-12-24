import { useState } from 'react'
import type { Settings } from '../../../shared/types'
import { cx } from '../util'
import { Island } from './Icons'
import { PermissionRows, usePermissions } from './Permissions'
import { MusicServicePicker } from './MusicServicePicker'

interface Props {
  settings: Settings
  update: (p: Partial<Settings>) => void
  addMusicFolder: () => void
  onDone: () => void
}

const STEPS = ['Bienvenida', 'Tu música', 'Permisos', 'Preferencias']

export function SetupWizard({ settings, update, addMusicFolder, onDone }: Props) {
  const [step, setStep] = useState(0)
  const { status, refresh } = usePermissions()

  const finish = async () => {
    await window.island.permissions.complete()
    update({ firstRun: false })
    onDone()
  }

  return (
    <div className="setup">
      <div className="steps">
        <span className="setup-tag">Modo config</span>
        {STEPS.map((s, i) => (
          <button key={s} className={cx('step', i === step && 'on', i < step && 'done')} onClick={() => setStep(i)}>
            <i>{i + 1}</i> {s}
          </button>
        ))}
      </div>

      <div className="setup-body">
        {step === 0 && (
          <div className="welcome">
            <div className="welcome-logo"><Island width={40} height={40} /></div>
            <div>
              <h2>Bienvenido a Home Island</h2>
              <p>
                Tu música, tus carpetas y la búsqueda de canciones viven aquí arriba. Pasa el cursor por la isla para abrirla
                y retíralo para cerrarla. Vamos a pedir los permisos necesarios: tardarás menos de un minuto.
              </p>
            </div>
          </div>
        )}
        {step === 1 && (
          <>
            <p className="setup-q">¿Con qué servicio escuchas música?</p>
            <MusicServicePicker settings={settings} update={update} platform={status?.platform ?? ''} />
          </>
        )}
        {step === 2 && status && (
          <PermissionRows
            status={status}
            refresh={refresh}
            onPickMusic={async () => {
              await addMusicFolder()
              refresh()
            }}
          />
        )}
        {step === 3 && (
          <div className="prefs">
            <Toggle label="Abrir Home Island al iniciar sesión" value={settings.launchAtLogin} onChange={(v) => update({ launchAtLogin: v })} />
            <Toggle label="Notificar cuando cambie la canción" value={settings.notifyOnTrackChange} onChange={(v) => update({ notifyOnTrackChange: v })} />
            <Toggle label="Buscar actualizaciones en GitHub automáticamente" value={settings.autoUpdate} onChange={(v) => update({ autoUpdate: v })} />
          </div>
        )}
      </div>

      <div className="setup-foot">
        {step > 0 ? <button className="btn ghost" onClick={() => setStep(step - 1)}>Atrás</button> : <span />}
        {step < STEPS.length - 1 ? (
          <button className="btn primary" onClick={() => setStep(step + 1)}>Continuar</button>
        ) : (
          <button className="btn primary" onClick={finish}>Terminar</button>
        )}
      </div>
    </div>
  )
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <button role="switch" aria-checked={value} className={cx('switch', value && 'on')} onClick={() => onChange(!value)}>
        <i />
      </button>
    </label>
  )
}
