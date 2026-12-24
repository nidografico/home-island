import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  FileEntry, IslandNotification, IslandRect, Lyrics, MediaCommand, NowPlaying, PermissionsStatus, Placement, Settings, Track, UpdateStatus
} from '../shared/types'

const on = <T>(channel: string, cb: (v: T) => void) => {
  const fn = (_: unknown, v: T) => cb(v)
  ipcRenderer.on(channel, fn)
  return () => {
    ipcRenderer.removeListener(channel, fn)
  }
}

const api = {
  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
    set: (patch: Partial<Settings>): Promise<Settings> => ipcRenderer.invoke('settings:set', patch),
    onChange: (cb: (s: Settings) => void) => on('settings:changed', cb)
  },
  island: {
    setRect: (r: IslandRect) => ipcRenderer.send('island:rect', r),
    setInteractive: (on: boolean) => ipcRenderer.send('island:interactive', on),
    focus: () => ipcRenderer.send('island:focus'),
    diag: (event: string, data?: unknown) => ipcRenderer.send('diag', event, data),
    menu: () => ipcRenderer.send('island:menu'),
    dragStart: () => ipcRenderer.send('island:dragStart'),
    dragEnd: () => ipcRenderer.send('island:dragEnd'),
    placement: (): Promise<Placement> => ipcRenderer.invoke('island:placement'),
    onPlacement: (cb: (p: Placement) => void) => on('island:placement', cb),
    onHover: (cb: (inside: boolean) => void) => on('island:hover', cb),
    onOpen: (cb: (view: string) => void) => on('island:open', cb),
    onBlur: (cb: () => void) => on('island:blur', cb)
  },
  media: {
    get: (): Promise<NowPlaying> => ipcRenderer.invoke('media:get'),
    command: (cmd: MediaCommand, arg?: number): Promise<void> => ipcRenderer.invoke('media:command', cmd, arg),
    onUpdate: (cb: (np: NowPlaying) => void) => on('media:update', cb)
  },
  lyrics: {
    get: (title: string, artist: string, duration?: number, fromVideo?: boolean): Promise<Lyrics | null> =>
      ipcRenderer.invoke('lyrics:get', title, artist, duration, fromVideo)
  },
  youtube: {
    play: (track: Track) => ipcRenderer.invoke('youtube:play', track),
    search: (q: string) => ipcRenderer.invoke('youtube:search', q),
    back: () => ipcRenderer.invoke('youtube:back'),
    signIn: () => ipcRenderer.invoke('youtube:signIn'),
    accountStatus: (): Promise<{ signedIn: boolean }> => ipcRenderer.invoke('youtube:accountStatus'),
    signOut: () => ipcRenderer.invoke('youtube:signOut'),
    home: () => ipcRenderer.invoke('youtube:home'),
    pause: () => ipcRenderer.invoke('youtube:pause'),
    setHost: (rect: IslandRect | null) => ipcRenderer.send('youtube:host', rect)
  },
  service: {
    openWeb: (service: 'ytmusic' | 'spotify') => ipcRenderer.invoke('service:openWeb', service)
  },
  google: {
    status: (): Promise<{ connected: boolean; hasClientId: boolean; name?: string; picture?: string }> => ipcRenderer.invoke('google:status'),
    connect: (): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('google:connect'),
    disconnect: () => ipcRenderer.invoke('google:disconnect'),
    playlists: (): Promise<{ ok: boolean; items?: Array<{ id: string; title: string; count: number; artwork?: string }>; error?: string }> =>
      ipcRenderer.invoke('google:playlists'),
    playlist: (id: string): Promise<{ ok: boolean; items?: Track[]; error?: string }> => ipcRenderer.invoke('google:playlist', id)
  },
  spotify: {
    status: (): Promise<{ connected: boolean; hasClientId: boolean }> => ipcRenderer.invoke('spotify:status'),
    connect: (): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('spotify:connect'),
    disconnect: () => ipcRenderer.invoke('spotify:disconnect'),
    search: (q: string): Promise<{ ok: boolean; items?: Track[]; error?: string }> => ipcRenderer.invoke('spotify:search', q),
    play: (uri: string) => ipcRenderer.invoke('spotify:play', uri)
  },
  search: {
    local: (q: string): Promise<Track[]> => ipcRenderer.invoke('search:local', q),
    online: (q: string): Promise<Track[]> => ipcRenderer.invoke('search:online', q),
    youtube: (q: string): Promise<{ ok: boolean; items?: Track[]; error?: string }> => ipcRenderer.invoke('search:youtube', q),
    reindex: (): Promise<number> => ipcRenderer.invoke('search:reindex'),
    mediaUrl: (path: string) => `island-media://local/?p=${encodeURIComponent(path)}`
  },
  files: {
    list: (dir: string): Promise<FileEntry[]> => ipcRenderer.invoke('files:list', dir),
    describe: (paths: string[]): Promise<FileEntry[]> => ipcRenderer.invoke('files:describe', paths),
    open: (p: string): Promise<string> => ipcRenderer.invoke('files:open', p),
    reveal: (p: string): Promise<void> => ipcRenderer.invoke('files:reveal', p),
    pickFolder: (): Promise<string | null> => ipcRenderer.invoke('files:pickFolder'),
    pathFor: (file: File) => webUtils.getPathForFile(file),
    startDrag: (p: string) => ipcRenderer.send('files:startDrag', p)
  },
  notifications: {
    onNotify: (cb: (n: IslandNotification) => void) => on('island:notify', cb),
    click: (n: IslandNotification) => ipcRenderer.invoke('notif:click', n),
    test: () => ipcRenderer.invoke('notif:test')
  },
  permissions: {
    status: (): Promise<PermissionsStatus> => ipcRenderer.invoke('perm:status'),
    testNotification: (): Promise<boolean> => ipcRenderer.invoke('perm:testNotification'),
    open: (pane: 'notifications' | 'automation' | 'files' | 'startup' | 'fulldisk') => ipcRenderer.invoke('perm:open', pane),
    requestAutomation: (): Promise<boolean> => ipcRenderer.invoke('perm:automation'),
    complete: (): Promise<void> => ipcRenderer.invoke('perm:complete')
  },
  app: {
    info: (): Promise<{ version: string; platform: NodeJS.Platform; packaged: boolean; notch: boolean; barHeight: number; notchWidth: number; model: string }> => ipcRenderer.invoke('app:info'),
    openUrl: (url: string) => ipcRenderer.invoke('url:open', url),
    quit: () => ipcRenderer.invoke('app:quit'),
    relaunch: () => ipcRenderer.invoke('app:relaunch')
  },
  updates: {
    check: (): Promise<UpdateStatus> => ipcRenderer.invoke('update:check'),
    status: (): Promise<UpdateStatus> => ipcRenderer.invoke('update:status'),
    install: () => ipcRenderer.invoke('update:install'),
    onStatus: (cb: (s: UpdateStatus) => void) => on('update:status', cb)
  }
}

export type IslandApi = typeof api
contextBridge.exposeInMainWorld('island', api)
