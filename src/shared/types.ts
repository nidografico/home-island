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
  launchAtLogin: boolean
  autoUpdate: boolean
  musicFolders: string[]
  pinnedFolders: string[]
  shelf: string[]
  /** Milisegundos antes de cerrar la isla al sacar el cursor. */
  collapseDelay: number
  /** La isla no se puede arrastrar (evita moverla sin querer). */
  lockPosition: boolean
  /** Posición de la ventana de la isla; null = centrada arriba (en el notch). */
  islandPos: { x: number; y: number } | null
  /** Mostrar la línea de la letra que suena en la isla cerrada. */
  lyricsInPill: boolean
  /** Carpetas fijadas como accesos directos en la isla. */
  shortcuts: string[]
  /** Mostrar en la isla las notificaciones de las demás apps. */
  mirrorNotifications: boolean
  blockAds: boolean
  weatherCity: string
  volumeHud: boolean
  /** Volumen del reproductor de la isla (0..1); se guarda entre sesiones. */
  volume: number
  /** Aviso en la isla al conectar o desconectar un dispositivo Bluetooth. */
  bluetoothAlerts: boolean
  /** Tamaño de la isla abierta. */
  islandSize: IslandSize
  calendarUrl: string
  /** Servicio de música que eligió la persona en el modo config. */
  musicService: MusicService
  /** Client ID de una app de Spotify (solo si el proyecto no trae uno). */
  /** Clave de la API de datos de YouTube (opcional, se guarda solo en este equipo). */
  youtubeApiKey: string
}

export type MusicService = 'ytmusic' | 'apple' | 'none'

export type IslandSize = 'compact' | 'normal' | 'large'

export interface Placement {
  /** Pegada al borde superior de la pantalla. */
  atTop: boolean
  /** Centrada arriba de la pantalla principal (sobre el notch si lo hay). */
  centered: boolean
  notch: boolean
  barHeight: number
  /** Medidas reales del notch (0 si no hay). */
  notchWidth: number
  notchHeight: number
  model: string
}

export interface Lyrics {
  synced: Array<{ t: number; text: string }> | null
  plain: string | null
  instrumental: boolean
  track: string
  artist: string
}

export interface CalEvent {
  title: string
  start: number
  end?: number
  allDay: boolean
  location?: string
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
  kind: 'local' | 'online' | 'youtube'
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
  /** Leer las notificaciones del sistema (macOS: Acceso total al disco). */
  systemNotifications: PermissionState
}

export interface IslandNotification {
  id: string
  appId: string
  appName: string
  icon?: string
  title: string
  subtitle?: string
  body: string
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
