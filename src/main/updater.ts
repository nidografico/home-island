import { app, BrowserWindow, Notification, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateStatus } from '../shared/types'

const RELEASES = 'https://github.com/nidografico/home-island/releases/latest'
let status: UpdateStatus = { state: 'idle' }
let win: BrowserWindow | null = null
let notifier: ((title: string, body: string, onClick?: () => void) => void) | null = null

/** Las notificaciones de Home Island salen en la isla. */
export function setNotifier(fn: typeof notifier): void {
  notifier = fn
}

function emit(s: UpdateStatus): void {
  status = s
  win?.webContents.send('update:status', s)
}

export function getUpdateStatus(): UpdateStatus {
  return status
}

export function initUpdater(window: BrowserWindow): void {
  win = window
  if (!app.isPackaged) {
    emit({ state: 'dev', message: 'Las actualizaciones solo funcionan en la app instalada.' })
    return
  }
  // macOS solo instala actualizaciones automáticas si la app está firmada por Apple.
  // Sin firma, avisamos y abrimos la página de versiones de GitHub.
  autoUpdater.autoDownload = process.platform === 'win32'
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('checking-for-update', () => emit({ state: 'checking' }))
  autoUpdater.on('update-not-available', () => emit({ state: 'none' }))
  autoUpdater.on('error', (e) => emit({ state: 'error', message: String(e?.message ?? e) }))
  autoUpdater.on('download-progress', (p) => emit({ state: 'downloading', progress: Math.round(p.percent) }))
  autoUpdater.on('update-available', (info) => {
    emit({ state: autoUpdater.autoDownload ? 'downloading' : 'available', version: info.version })
    notify(`Versión ${info.version} disponible`, autoUpdater.autoDownload ? 'Descargando en segundo plano…' : 'Haz clic para descargarla desde GitHub.', () => {
      if (!autoUpdater.autoDownload) shell.openExternal(RELEASES)
    })
  })
  autoUpdater.on('update-downloaded', (info) => {
    emit({ state: 'downloaded', version: info.version })
    notify('Actualización lista', `Home Island ${info.version} se instalará al reiniciar.`, () => autoUpdater.quitAndInstall())
  })
}

export async function checkForUpdates(): Promise<UpdateStatus> {
  if (!app.isPackaged) return status
  try {
    await autoUpdater.checkForUpdates()
  } catch (e) {
    emit({ state: 'error', message: String((e as Error).message) })
  }
  return status
}

export function installUpdate(): void {
  if (status.state === 'downloaded') autoUpdater.quitAndInstall()
  else shell.openExternal(RELEASES)
}

function notify(title: string, body: string, onClick?: () => void): void {
  if (notifier) return notifier(title, body, onClick)
  if (!Notification.isSupported()) return
  const n = new Notification({ title, body })
  if (onClick) n.on('click', onClick)
  n.show()
}
