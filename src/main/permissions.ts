import { Notification, shell } from 'electron'
import { access } from 'fs/promises'
import { constants } from 'fs'
import { getSettings, setSettings } from './settings'
import type { PermissionsStatus, PermissionState } from '../shared/types'
import type { MacMediaProvider } from './media/mac'
import type { NotificationMirror } from './notifications'

let notificationsTested: PermissionState = 'unknown'

export async function getPermissions(mac: MacMediaProvider | null, mirror: NotificationMirror): Promise<PermissionsStatus> {
  const folders = getSettings().musicFolders
  let musicFolders: PermissionState = folders.length ? 'granted' : 'unknown'
  for (const f of folders) {
    try {
      await access(f, constants.R_OK)
    } catch {
      musicFolders = 'denied'
    }
  }
  return {
    platform: process.platform,
    notifications: Notification.isSupported() ? notificationsTested : 'denied',
    automation: process.platform !== 'darwin' ? 'not-needed' : mac?.automationDenied ? 'denied' : mac?.automationGranted ? 'granted' : 'unknown',
    musicFolders,
    systemNotifications: mirror.status
  }
}

/**
 * En macOS la primera notificación dispara el cuadro de permiso del sistema;
 * en Windows se muestra directamente si las notificaciones están activas.
 */
export function testNotification(): boolean {
  if (!Notification.isSupported()) return false
  const n = new Notification({
    title: 'Home Island',
    body: '¡Las notificaciones están listas! 🏝️',
    silent: false
  })
  n.on('show', () => {
    notificationsTested = 'granted'
  })
  n.on('failed', () => {
    notificationsTested = 'denied'
  })
  n.show()
  notificationsTested = 'granted'
  return true
}

export type SettingsPane = 'notifications' | 'automation' | 'files' | 'startup' | 'fulldisk'

export function openSystemSettings(pane: SettingsPane): void {
  if (process.platform === 'darwin') {
    const urls: Record<SettingsPane, string> = {
      notifications: 'x-apple.systempreferences:com.apple.Notifications-Settings.extension',
      automation: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation',
      files: 'x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders',
      startup: 'x-apple.systempreferences:com.apple.LoginItems-Settings.extension',
      fulldisk: 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles'
    }
    shell.openExternal(urls[pane])
  } else if (process.platform === 'win32') {
    const urls: Record<SettingsPane, string> = {
      notifications: 'ms-settings:notifications',
      automation: 'ms-settings:privacy',
      files: 'ms-settings:privacy-broadfilesystemaccess',
      startup: 'ms-settings:startupapps',
      fulldisk: 'ms-settings:notifications'
    }
    shell.openExternal(urls[pane])
  }
}

export function completeSetup(): void {
  setSettings({ firstRun: false })
}
