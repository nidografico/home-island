import type { MusicService, Settings } from '../../../shared/types'
import { cx } from '../util'
import { Check } from './Icons'

// Los servicios solo sirven para buscar y escuchar: no hay inicio de sesión en ninguno.
const SERVICES: Array<{ id: MusicService; name: string; desc: string; mac?: boolean }> = [
  { id: 'ytmusic', name: 'YouTube Music', desc: 'Gratis. Busca y escucha dentro de la isla, solo música.' },
  { id: 'apple', name: 'Apple Music', desc: 'Controla la app Música de tu Mac.', mac: true },
  { id: 'none', name: 'Ninguno', desc: 'Solo mostrar y controlar lo que suene en tu equipo.' }
]

export function MusicServicePicker({ settings, update, platform }: { settings: Settings; update: (p: Partial<Settings>) => void; platform: string }) {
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

      {settings.musicService === 'ytmusic' && (
        <div className="service-detail">
          <span className="dim">
            Buscas y escuchas dentro de la isla, sin cuenta ni configuración. YouTube muestra sus anuncios y no aparecen tus listas:
            es una limitación de YouTube, que no permite iniciar sesión dentro de otras apps. El bloqueo de anuncios de Ajustes ayuda.
          </span>
        </div>
      )}
    </div>
  )
}
