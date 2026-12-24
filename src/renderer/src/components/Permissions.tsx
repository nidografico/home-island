import { useCallback, useEffect, useState } from 'react'
import type { PermissionsStatus, PermissionState } from '../../../shared/types'
import { cx } from '../util'
import { Bell, Check, Folder, Music } from './Icons'

const label: Record<PermissionState, string> = {
  granted: 'Listo',
  denied: 'Sin permiso',
  unknown: 'Pendiente',
  'not-needed': 'No requerido'
}

export function usePermissions() {
  const [status, setStatus] = useState<PermissionsStatus | null>(null)
  const refresh = useCallback(() => window.island.permissions.status().then(setStatus), [])
  useEffect(() => {
    refresh()
  }, [refresh])
  return { status, refresh }
}

export function Badge({ s }: { s: PermissionState }) {
  return (
    <span className={cx('badge', `b-${s}`)}>
      {s === 'granted' && <Check width={11} height={11} />} {label[s]}
    </span>
  )
}

export function PermissionRows({ status, refresh, onPickMusic }: { status: PermissionsStatus; refresh: () => void; onPickMusic: () => void }) {
  const p = window.island.permissions
  const mac = status.platform === 'darwin'
  return (
    <div className="perm-list">
      <div className="perm">
        <span className="perm-ico"><Bell /></span>
        <div className="perm-text">
          <strong>Notificaciones</strong>
          <span>{mac ? 'macOS preguntará la primera vez. Si no aparece, actívalas en Ajustes del Sistema.' : 'Revisa que Windows permita notificaciones de Home Island.'}</span>
        </div>
        <Badge s={status.notifications} />
        <button className="btn sm" onClick={async () => { await p.testNotification(); setTimeout(refresh, 600) }}>Permitir</button>
        <button className="btn sm ghost" onClick={() => p.open('notifications')}>Ajustes</button>
      </div>

      <div className="perm">
        <span className="perm-ico"><Music /></span>
        <div className="perm-text">
          <strong>Control de música</strong>
          <span>
            {mac
              ? 'Permite que Home Island controle Spotify y Música (Automatización). Al pulsar Solicitar se abre la app de música y macOS te preguntará.'
              : 'Windows comparte la música en reproducción de forma automática. No hace falta ningún permiso.'}
          </span>
        </div>
        <Badge s={status.automation} />
        {mac && (
          <>
            <button className="btn sm" onClick={async () => { await p.requestAutomation(); refresh() }}>Solicitar</button>
            <button className="btn sm ghost" onClick={() => p.open('automation')}>Ajustes</button>
          </>
        )}
      </div>

      <div className="perm">
        <span className="perm-ico"><Bell /></span>
        <div className="perm-text">
          <strong>Notificaciones de otras apps en la isla</strong>
          <span>
            {mac
              ? 'Activa Home Island en Acceso total al disco y reinicia. Para que solo salgan aquí, pon cada app en estilo "Ninguno" en Notificaciones.'
              : 'Para que solo salgan aquí, desactiva "Mostrar banners de notificación" en cada app (deja activo el centro de notificaciones).'}
          </span>
        </div>
        <Badge s={status.systemNotifications} />
        {mac && <button className="btn sm" onClick={() => p.open('fulldisk')}>Dar acceso</button>}
        {mac && status.systemNotifications !== 'granted' && (
          <button className="btn sm ghost" onClick={() => window.island.app.relaunch()}>Reiniciar</button>
        )}
        <button className="btn sm ghost" onClick={() => p.open('notifications')}>Banners</button>
        <button className="btn sm ghost" onClick={() => window.island.notifications.test()}>Probar</button>
      </div>

      <div className="perm">
        <span className="perm-ico"><Folder /></span>
        <div className="perm-text">
          <strong>Carpetas de música</strong>
          <span>Para buscar y reproducir tus canciones sin salir de la isla.</span>
        </div>
        <Badge s={status.musicFolders} />
        <button className="btn sm" onClick={onPickMusic}>Agregar</button>
        {mac && <button className="btn sm ghost" onClick={() => p.open('files')}>Ajustes</button>}
      </div>
    </div>
  )
}
