import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import type { Settings } from '../shared/types'

const defaults = (): Settings => ({
  firstRun: true,
  launchAtLogin: false,
  autoUpdate: true,
  musicFolders: [app.getPath('music')],
  pinnedFolders: [],
  shelf: [],
  collapseDelay: 800,
  islandPos: null,
  lockPosition: true,
  lyricsInPill: false,
  youtubeApiKey: '',
  mirrorNotifications: true,
  blockAds: true,
  weatherCity: '',
  volumeHud: true,
  volume: 1,
  bluetoothAlerts: false,
  islandSize: 'normal',
  calendarUrl: '',
  musicService: 'ytmusic',
  shortcuts: [app.getPath('downloads'), app.getPath('desktop'), app.getPath('documents')]
})

let cache: Settings | null = null
const file = () => join(app.getPath('userData'), 'settings.json')
const listeners = new Set<(s: Settings) => void>()

export function getSettings(): Settings {
  if (cache) return cache
  try {
    const saved = JSON.parse(readFileSync(file(), 'utf8'))
    cache = { ...defaults(), ...saved }
    if (!saved.shortcuts && Array.isArray(saved.pinnedFolders)) cache!.shortcuts = saved.pinnedFolders
    if (saved.collapseDelay === 450) cache!.collapseDelay = 800
    // Spotify dejó de ser un servicio (requería inicio de sesión): se pasa a YouTube Music.
    if (saved.musicService === 'spotify') cache!.musicService = 'ytmusic'
    // Versiones anteriores podían moverla sin querer: vuelve al notch y queda fija.
    if (saved.lockPosition === undefined) {
      cache!.islandPos = null
      cache!.lockPosition = true
      cache!.lyricsInPill = false
    }
  } catch {
    cache = defaults()
  }
  return cache!
}

export function setSettings(patch: Partial<Settings>): Settings {
  cache = { ...getSettings(), ...patch }
  const f = file()
  if (!existsSync(dirname(f))) mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, JSON.stringify(cache, null, 2))
  listeners.forEach((l) => l(cache!))
  return cache
}

export function onSettingsChange(fn: (s: Settings) => void): void {
  listeners.add(fn)
}
