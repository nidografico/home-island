export type MediaSource = 'spotify' | 'music' | 'system' | 'none'

export interface NowPlaying {
  source: MediaSource
  app?: string
  title: string
  artist: string
  album: string
  artwork?: string
  playing: boolean
  position?: number
  duration?: number
}

export type MediaCommand = 'toggle' | 'next' | 'prev' | 'seek'

export interface Settings {
  /** Mientras sea true, la isla abre en modo config (asistente de permisos). */
  firstRun: boolean
  notifyOnTrackChange: boolean
  launchAtLogin: boolean
  autoUpdate: boolean
  musicFolders: string[]
  pinnedFolders: string[]
  shelf: string[]
  /** Milisegundos antes de cerrar la isla al sacar el cursor. */
  collapseDelay: number
}

export interface FileEntry {
  name: string
  path: string
  isDir: boolean
  size: number
  ext: string
}

export interface Track {
  id: string
  kind: 'local' | 'online'
  title: string
  artist: string
  album: string
  artwork?: string
  previewUrl?: string
  filePath?: string
  externalUrl?: string
  duration?: number
}

export type PermissionState = 'granted' | 'denied' | 'unknown' | 'not-needed'

export interface PermissionsStatus {
  platform: NodeJS.Platform
  notifications: PermissionState
  automation: PermissionState
  musicFolders: PermissionState
}

export interface UpdateStatus {
  state: 'idle' | 'checking' | 'available' | 'none' | 'downloading' | 'downloaded' | 'error' | 'dev'
  version?: string
  message?: string
  progress?: number
}

export interface IslandRect {
  x: number
  y: number
  width: number
  height: number
}
