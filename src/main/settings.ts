import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import type { Settings } from '../shared/types'

const defaults = (): Settings => ({
  firstRun: true,
  notifyOnTrackChange: false,
  launchAtLogin: false,
  autoUpdate: true,
  musicFolders: [app.getPath('music')],
  pinnedFolders: [app.getPath('downloads'), app.getPath('desktop'), app.getPath('documents')],
  shelf: [],
  collapseDelay: 450
})

let cache: Settings | null = null
const file = () => join(app.getPath('userData'), 'settings.json')
const listeners = new Set<(s: Settings) => void>()

export function getSettings(): Settings {
  if (cache) return cache
  try {
    cache = { ...defaults(), ...JSON.parse(readFileSync(file(), 'utf8')) }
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
