import { app, nativeImage } from 'electron'
import { execFile } from 'child_process'
import { existsSync } from 'fs'
import { basename } from 'path'
import type { IslandNotification, PermissionState } from '../../shared/types'
import { readMac } from './mac'
import { readWindows } from './windows'

// Muestra en la isla las notificaciones de las demás apps.
// macOS: base de datos de usernoted (necesita "Acceso total al disco").
// Windows: wpndatabase.db del usuario (no necesita permisos).
// Para que no salgan además en la esquina, el usuario desactiva los banners
// del sistema en cada app; las notificaciones siguen guardándose y se leen aquí.

import type { Reader } from './paths'

const OWN_ID = 'io.github.nidografico.homeisland'

export class NotificationMirror {
  status: PermissionState = 'unknown'
  error = ''
  private lastId = -1
  private timer: NodeJS.Timeout | null = null
  private reader: Reader | null =
    process.platform === 'darwin' ? readMac : process.platform === 'win32' ? readWindows : null
  private meta = new Map<string, Promise<{ name: string; icon?: string; path?: string }>>()

  constructor(private emit: (n: IslandNotification) => void) {}

  start(): void {
    if (!this.reader || this.timer) return
    this.poll()
    this.timer = setInterval(() => this.poll(), 1500)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  private poll(): void {
    if (!this.reader) return
    let res
    try {
      res = this.reader(this.lastId < 0 ? Number.MAX_SAFE_INTEGER : this.lastId)
      this.status = 'granted'
      this.error = ''
    } catch (e) {
      const msg = String((e as Error)?.message ?? e)
      this.status = /EPERM|not permitted|authoriz|unable to open|SQLITE_CANTOPEN|SQLITE_AUTH/i.test(msg) ? 'denied' : 'unknown'
      this.error = msg
      return
    }
    // En el primer arranque solo se toma el último id: no se repiten notificaciones viejas.
    if (this.lastId < 0) {
      this.lastId = res.maxId
      return
    }
    this.lastId = Math.max(this.lastId, res.maxId)
    for (const n of res.items) {
      if (n.appId === OWN_ID || (!n.title && !n.body)) continue
      this.describe(n.appId).then((m) =>
        this.emit({
          id: `${n.appId}:${n.id}`,
          appId: n.appId,
          appName: m.name,
          icon: m.icon,
          title: n.title,
          subtitle: n.subtitle,
          body: n.body
        })
      )
    }
  }

  /** Nombre e icono de la app que envió la notificación. */
  describe(appId: string): Promise<{ name: string; icon?: string; path?: string }> {
    if (!this.meta.has(appId)) this.meta.set(appId, lookup(appId))
    return this.meta.get(appId)!
  }

  /** Abre la app que envió la notificación. */
  async openApp(appId: string): Promise<void> {
    if (process.platform === 'darwin') execFile('open', ['-b', appId], () => {})
    else if (process.platform === 'win32' && appId.includes('!')) execFile('explorer.exe', [`shell:AppsFolder\\${appId}`], () => {})
  }
}

async function lookup(appId: string): Promise<{ name: string; icon?: string; path?: string }> {
  const fallback = prettyId(appId)
  if (process.platform !== 'darwin') return { name: fallback }
  const path = await new Promise<string | undefined>((resolve) =>
    execFile('mdfind', [`kMDItemCFBundleIdentifier == '${appId.replace(/'/g, '')}'`], { timeout: 3000 }, (_e, out) =>
      resolve(String(out ?? '').split('\n').find((p) => p.endsWith('.app') && existsSync(p)))
    )
  )
  if (!path) return { name: fallback }
  let icon: string | undefined
  try {
    icon = (await app.getFileIcon(path, { size: 'normal' })).toDataURL()
  } catch {
    icon = undefined
  }
  return { name: basename(path, '.app'), icon: icon && !nativeImage.createFromDataURL(icon).isEmpty() ? icon : undefined, path }
}

function prettyId(id: string): string {
  const known: Record<string, string> = {
    'com.google.chrome': 'Google Chrome',
    'com.apple.mail': 'Mail',
    'com.apple.mobilesms': 'Mensajes',
    'com.apple.ical': 'Calendario',
    'com.apple.reminders': 'Recordatorios',
    'com.tinyspeck.slackmacgap': 'Slack',
    'net.whatsapp.whatsapp': 'WhatsApp',
    'com.squirrel.slack.slack': 'Slack',
    'microsoft.windows.explorer': 'Windows',
    'chrome': 'Google Chrome',
    'msedge': 'Microsoft Edge'
  }
  const lower = id.toLowerCase()
  for (const [k, v] of Object.entries(known)) if (lower === k || lower.includes(k)) return v
  const part = id.split('!')[0].split(/[._]/).filter((p) => p && !/^(com|net|org|io|microsoft|[0-9a-z]{13})$/i.test(p)).pop()
  return part ? part.charAt(0).toUpperCase() + part.slice(1) : id
}
