import { shell } from 'electron'
import { execFile } from 'child_process'

/**
 * Abre una página en el navegador del sistema: Safari en macOS y Edge en Windows,
 * que vienen con el sistema. Si no se puede, usa el navegador predeterminado.
 */
export function openSystemBrowser(url: string): Promise<void> {
  if (process.platform === 'darwin') {
    return new Promise((resolve) =>
      execFile('open', ['-a', 'Safari', url], (err) => {
        if (err) shell.openExternal(url).catch(() => {})
        resolve()
      })
    )
  }
  if (process.platform === 'win32') {
    return shell.openExternal(`microsoft-edge:${url}`).catch(() => shell.openExternal(url))
  }
  return shell.openExternal(url)
}

/** Página para iniciar sesión en cada servicio (sin registro de la app: se escucha en el navegador). */
export const SERVICE_LOGIN: Record<string, string> = {
  ytmusic: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=' + encodeURIComponent('https://music.youtube.com/'),
  spotify: 'https://accounts.spotify.com/login?continue=' + encodeURIComponent('https://open.spotify.com/')
}
