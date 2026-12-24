import type { IslandNotification } from '../../../shared/types'
import { Bell, Close } from './Icons'
import { Marquee } from './Marquee'

export function NotificationCard({ n, onOpen, onClose }: { n: IslandNotification; onOpen: () => void; onClose: () => void }) {
  return (
    <div className="notif" onClick={onOpen} title="Clic para abrir la app">
      <div className="notif-icon" style={n.icon ? { backgroundImage: `url("${n.icon}")` } : undefined}>
        {!n.icon && <Bell width={18} height={18} />}
      </div>
      <div className="notif-text">
        <div className="notif-top">
          <span className="notif-app">{n.appName}</span>
          <span className="notif-now">ahora</span>
        </div>
        <strong>{n.title || n.appName}</strong>
        {(n.subtitle || n.body) && <Marquee className="notif-body" text={[n.subtitle, n.body].filter(Boolean).join(' — ')} />}
      </div>
      <button
        className="icon-btn sm notif-x"
        title="Cerrar"
        onClick={(e) => {
          e.stopPropagation()
          onClose()
        }}
      >
        <Close width={12} height={12} />
      </button>
    </div>
  )
}
