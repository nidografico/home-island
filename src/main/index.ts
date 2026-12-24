import {
  app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, Notification, protocol, screen, shell, Tray
} from 'electron'
import { extname, join } from 'path'
import { pathToFileURL } from 'url'
import { getSettings, onSettingsChange, setSettings } from './settings'
import { createProvider, MediaPoller } from './media'
import { MacMediaProvider } from './media/mac'
import { AUDIO_EXT, buildIndex, searchLocal, searchOnline, searchYouTube } from './search'
import { describe, listDir } from './files'
import { completeSetup, getPermissions, openSystemSettings, SettingsPane, testNotification } from './permissions'
import { checkForUpdates, getUpdateStatus, initUpdater, installUpdate, setNotifier } from './updater'
import { NotificationMirror } from './notifications'
import type { IslandNotification } from '../shared/types'
import type { IslandRect, MediaCommand, Placement, Settings } from '../shared/types'
import { getLyrics } from './lyrics'
import { diag } from './diag'
import { makeStationary } from './mac-window'
import { readNotch, type NotchGeometry } from './display-mac'
import { YouTubeMusicView } from './youtube'
import * as spotify from './spotify'
import * as google from './google'
import { openSystemBrowser, SERVICE_LOGIN } from './browser'
import type { Track } from '../shared/types'

const WIN_W = 760
const WIN_H = 440
const isMac = process.platform === 'darwin'

let win: BrowserWindow | null = null
let tray: Tray | null = null
let islandRect: IslandRect = { x: WIN_W / 2 - 110, y: 0, width: 220, height: 36 }
let hovering = false
let forceInteractive = false
let dialogOpen = false

protocol.registerSchemesAsPrivileged([
  { scheme: 'island-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
])

if (!app.requestSingleInstanceLock()) app.quit()

const resource = (name: string) => join(app.getAppPath(), 'resources', name)

/** Mantiene la ventana dentro de la pantalla para que la isla quepa abierta. */
function clamp(x: number, y: number): { x: number; y: number; display: Electron.Display } {
  const display = screen.getDisplayNearestPoint({ x: Math.round(x + WIN_W / 2), y: Math.round(y + 20) })
  const b = display.bounds
  return {
    x: Math.round(Math.min(Math.max(x, b.x - 30), b.x + b.width - WIN_W + 30)),
    y: Math.round(Math.min(Math.max(y, b.y), b.y + b.height - WIN_H)),
    display
  }
}

function centerTop(): { x: number; y: number } {
  const b = screen.getPrimaryDisplay().bounds
  return { x: Math.round(b.x + (b.width - WIN_W) / 2), y: b.y }
}

function placement(): Placement {
  const n = notchInfo()
  if (!win) return { atTop: true, centered: true, ...n }
  const [x, y] = win.getPosition()
  const c = centerTop()
  const display = screen.getDisplayNearestPoint({ x: x + WIN_W / 2, y: y + 20 })
  return { atTop: y <= display.bounds.y, centered: x === c.x && y === c.y, ...n }
}

function sendPlacement(): void {
  win?.webContents.send('island:placement', placement())
}

let expected: { x: number; y: number } | null = null

function position(): void {
  if (!win) return
  const saved = getSettings().islandPos
  const p = saved ? clamp(saved.x, saved.y) : centerTop()
  expected = { x: p.x, y: p.y }
  win.setBounds({ x: p.x, y: p.y, width: WIN_W, height: WIN_H })
  sendPlacement()
}

/** Si algo (macOS, el foco) mueve la ventana sin que el usuario la arrastre, vuelve a su sitio. */
function guardPosition(): void {
  if (!win || drag || !expected) return
  const [x, y] = win.getPosition()
  if (x !== expected.x || y !== expected.y) {
    diag('window:moved-by-system', { x, y, expected })
    win.setBounds({ ...expected, width: WIN_W, height: WIN_H })
  }
}

// ---------- Mover la isla arrastrándola ----------
let drag: { timer: NodeJS.Timeout; startCursor: Electron.Point; startWin: number[] } | null = null

function dragStart(): void {
  if (!win || drag || getSettings().lockPosition) return
  forceInteractive = true
  const startCursor = screen.getCursorScreenPoint()
  const startWin = win.getPosition()
  const timer = setInterval(() => {
    if (!win) return
    const p = screen.getCursorScreenPoint()
    const next = clamp(startWin[0] + p.x - startCursor.x, startWin[1] + p.y - startCursor.y)
    win.setPosition(next.x, next.y)
  }, 12)
  drag = { timer, startCursor, startWin }
}

function dragEnd(): void {
  if (!win || !drag) return
  clearInterval(drag.timer)
  drag = null
  forceInteractive = false
  const [x, y] = win.getPosition()
  const c = centerTop()
  const display = screen.getDisplayNearestPoint({ x: x + WIN_W / 2, y: y + 20 })
  const nearTop = y - display.bounds.y < 28
  // Imán: cerca del centro superior vuelve al notch; cerca del borde superior se pega arriba.
  if (nearTop && Math.abs(x - c.x) < 70 && display.id === screen.getPrimaryDisplay().id) {
    setSettings({ islandPos: null })
  } else {
    setSettings({ islandPos: { x, y: nearTop ? display.bounds.y : y } })
  }
  position()
}

function recenter(): void {
  setSettings({ islandPos: null })
  position()
}

let notchGeo: NotchGeometry = { width: 0, height: 0, model: '' }

/** Notch de la pantalla principal, con las medidas reales que informa macOS. */
function notchInfo(): Omit<Placement, 'atTop' | 'centered'> {
  const d = screen.getPrimaryDisplay()
  const barHeight = Math.max(d.workArea.y - d.bounds.y, 24)
  return {
    notch: notchGeo.width > 0,
    barHeight: notchGeo.height || barHeight,
    notchWidth: notchGeo.width,
    notchHeight: notchGeo.height,
    model: notchGeo.model
  }
}

async function refreshNotch(): Promise<void> {
  notchGeo = await readNotch()
  position()
}

function createWindow(): void {
  win = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    // macOS empuja las ventanas debajo de la barra de menús; esto permite subirla al notch.
    enableLargerThanScreen: true,
    show: false,
    backgroundColor: '#00000000',
    title: 'Home Island',
    icon: resource('icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  // Que "mostrar escritorio", Mission Control y Exposé no la aparten: queda anclada arriba.
  makeStationary(win)
  win.setIgnoreMouseEvents(true, { forward: true })
  position()

  win.once('ready-to-show', () => {
    win?.showInactive()
    if (win) makeStationary(win) // se vuelve a aplicar por si macOS lo reinició al mostrarla
  })
  win.on('move', () => setTimeout(guardPosition, 0))
  win.on('focus', () => setTimeout(guardPosition, 0))
  // Clic fuera de la isla (en otra app o el escritorio) = soltarla.
  // macOS a veces quita el foco aunque el cursor siga sobre la isla: en ese caso no se suelta.
  win.on('blur', () => {
    const over = cursorOverIsland(24)
    diag('window:blur', { dialogOpen, cursorOverIsland: over, cursor: screen.getCursorScreenPoint() })
    if (dialogOpen || over) return
    win?.webContents.send('island:blur')
  })
  win.on('focus', () => diag('window:focus'))
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

/**
 * La ventana es grande y transparente; solo la isla debe recibir clics.
 * Revisamos el cursor de forma periódica (también funciona mientras se
 * arrastra un archivo) y activamos los clics únicamente sobre la isla.
 */
function cursorOverIsland(pad: number): boolean {
  if (!win || win.isDestroyed()) return false
  const p = screen.getCursorScreenPoint()
  const b = win.getBounds()
  const r = islandRect
  return p.x >= b.x + r.x - pad && p.x <= b.x + r.x + r.width + pad && p.y >= b.y + r.y - pad && p.y <= b.y + r.y + r.height + pad
}

function startHoverWatcher(): void {
  setInterval(() => {
    if (!win || win.isDestroyed()) return
    guardPosition()
    // Abierta: margen amplio para que rozar el borde no la cierre.
    const inside = cursorOverIsland(islandRect.height > 60 ? 28 : 4)
    if (inside !== hovering) {
      diag('hover', { inside, cursor: screen.getCursorScreenPoint(), rect: islandRect })
      hovering = inside
      win.setIgnoreMouseEvents(!(inside || forceInteractive), { forward: true })
      win.webContents.send('island:hover', inside)
    }
  }, 40)
}

/** Menú compartido: icono de la barra de menús/bandeja y clic derecho sobre la isla. */
function buildMenu(): Menu {
  return Menu.buildFromTemplate([
    { label: 'Abrir ajustes', click: () => win?.webContents.send('island:open', 'settings') },
    { label: 'Modo config (permisos)', click: () => { setSettings({ firstRun: true }); win?.webContents.send('island:open', 'setup') } },
    { label: 'Buscar actualizaciones', click: () => checkForUpdates() },
    { type: 'separator' },
    {
      label: 'Permitir mover la isla',
      type: 'checkbox',
      checked: !getSettings().lockPosition,
      click: (item) => setSettings({ lockPosition: !item.checked })
    },
    { label: 'Centrar isla', enabled: !!getSettings().islandPos, click: () => recenter() },
    { type: 'separator' },
    { label: `Home Island ${app.getVersion()}`, enabled: false },
    { label: 'Reiniciar', click: () => { app.relaunch(); app.quit() } },
    { label: 'Salir de Home Island', accelerator: isMac ? 'Cmd+Q' : undefined, click: () => app.quit() }
  ])
}

function createTray(): void {
  const img = isMac
    ? nativeImage.createFromPath(resource('trayTemplate.png'))
    : nativeImage.createFromPath(resource('tray-win.png'))
  if (isMac) img.setTemplateImage(true)
  tray = new Tray(img)
  tray.setToolTip('Home Island')
  tray.setContextMenu(buildMenu())
  tray.on('click', () => { if (!isMac) win?.webContents.send('island:open', 'music') })
}

function applyLoginItem(s: Settings): void {
  if (!app.isPackaged) return
  if (app.getLoginItemSettings().openAtLogin === s.launchAtLogin) return
  app.setLoginItemSettings({ openAtLogin: s.launchAtLogin })
}

app.whenReady().then(() => {
  if (isMac) app.dock?.hide()
  app.setAppUserModelId('io.github.nidografico.homeisland')

  protocol.handle('island-media', (req) => {
    const p = new URL(req.url).searchParams.get('p') ?? ''
    if (!AUDIO_EXT.has(extname(p).toLowerCase())) return new Response('No permitido', { status: 403 })
    return net.fetch(pathToFileURL(p).toString(), { headers: req.headers })
  })

  createWindow()
  createTray()
  startHoverWatcher()
  initUpdater(win!)
  applyLoginItem(getSettings())
  onSettingsChange(applyLoginItem)
  onSettingsChange((st) => win?.webContents.send('settings:changed', st))

  const system = createProvider()
  const mac = system instanceof MacMediaProvider ? system : null
  const youtube = new YouTubeMusicView(() => win)
  const spotifyId = () => getSettings().spotifyClientId || spotify.DEFAULT_SPOTIFY_CLIENT_ID
  // El reproductor de YouTube de la isla tiene prioridad sobre lo que suene en el sistema.
  const provider = {
    get: async () => (await youtube.get()) ?? system.get(),
    command: async (cmd: MediaCommand, arg?: number) => ((await youtube.get()) ? youtube.command(cmd, arg) : system.command(cmd, arg)),
    dispose: () => system.dispose()
  }
  // ---------- Notificaciones en la isla ----------
  const notifyIsland = (n: IslandNotification) => win?.webContents.send('island:notify', n)
  const ownActions = new Map<string, () => void>()
  const ownIcon = nativeImage.createFromPath(resource('icon.png')).resize({ width: 64 }).toDataURL()
  const notifyOwn = (title: string, body: string, onClick?: () => void) => {
    const id = `own:${Date.now()}`
    if (onClick) ownActions.set(id, onClick)
    notifyIsland({ id, appId: 'io.github.nidografico.homeisland', appName: 'Home Island', icon: ownIcon, title, body })
  }
  setNotifier(notifyOwn)
  const mirror = new NotificationMirror(notifyIsland)
  const applyMirror = (s: Settings) => (s.mirrorNotifications ? mirror.start() : mirror.stop())
  applyMirror(getSettings())
  onSettingsChange(applyMirror)

  const poller = new MediaPoller(provider, (np, changed) => {
    win?.webContents.send('media:update', np)
    if (changed && np.playing && getSettings().notifyOnTrackChange) {
      notifyIsland({
        id: `track:${Date.now()}`, appId: 'music', appName: np.app ?? 'Música', icon: np.artwork,
        title: np.title, body: [np.artist, np.album].filter(Boolean).join(' — ')
      })
    }
  })
  poller.start()

  win!.webContents.on('did-finish-load', sendPlacement)
  refreshNotch()
  screen.on('display-metrics-changed', refreshNotch)
  screen.on('display-added', refreshNotch)
  screen.on('display-removed', refreshNotch)

  if (getSettings().autoUpdate) setTimeout(() => checkForUpdates(), 8000)

  // ---------- IPC ----------
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:set', (_e, patch: Partial<Settings>) => setSettings(patch))

  ipcMain.on('island:rect', (_e, r: IslandRect) => {
    if (Math.abs(r.height - islandRect.height) > 20 || Math.abs(r.width - islandRect.width) > 20) diag('rect', r)
    islandRect = r
  })
  ipcMain.on('diag', (_e, event: string, data?: unknown) => diag(event, data))
  diag('start', { version: app.getVersion(), bounds: win?.getBounds(), display: screen.getPrimaryDisplay().bounds })
  ipcMain.on('island:interactive', (_e, on: boolean) => {
    forceInteractive = on
    win?.setIgnoreMouseEvents(!(on || hovering), { forward: true })
    if (on) win?.focus()
  })
  ipcMain.on('island:focus', () => win?.focus())
  ipcMain.on('island:dragStart', () => dragStart())
  ipcMain.on('island:dragEnd', () => dragEnd())
  ipcMain.handle('island:placement', () => placement())
  ipcMain.handle('lyrics:get', (_e, title: string, artist: string, duration?: number, fromVideo?: boolean) =>
    getLyrics(title, artist, duration, fromVideo)
  )
  ipcMain.on('island:menu', () => {
    if (!win) return
    dialogOpen = true
    buildMenu().popup({ window: win, callback: () => { dialogOpen = false } })
  })

  ipcMain.handle('media:get', () => poller.current)
  ipcMain.handle('media:command', (_e, cmd: MediaCommand, arg?: number) => poller.command(cmd, arg))

  ipcMain.handle('search:local', (_e, q: string) => searchLocal(q, getSettings().musicFolders))
  ipcMain.handle('search:online', (_e, q: string) => searchOnline(q))
  ipcMain.handle('search:youtube', async (_e, q: string) => {
    try {
      return { ok: true, items: await searchYouTube(q, getSettings().youtubeApiKey) }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  })
  ipcMain.handle('youtube:play', (_e, track: Track) => {
    youtube.play(track)
    setTimeout(() => poller.tick(), 1500)
  })
  ipcMain.handle('youtube:search', (_e, q: string) => youtube.search(q))
  ipcMain.handle('youtube:back', () => youtube.back())
  ipcMain.handle('youtube:signIn', () => youtube.signIn())
  ipcMain.handle('youtube:accountStatus', async () => ({ signedIn: await youtube.isSignedIn() }))
  ipcMain.handle('youtube:signOut', () => youtube.signOut())
  const googleCreds = (): google.GoogleCreds => {
    const s = getSettings()
    return s.googleClientId
      ? { id: s.googleClientId, secret: s.googleClientSecret }
      : { id: google.DEFAULT_GOOGLE_CLIENT_ID, secret: google.DEFAULT_GOOGLE_CLIENT_SECRET }
  }
  ipcMain.handle('google:status', () => ({ ...google.account(), hasClientId: !!googleCreds().id }))
  ipcMain.handle('google:connect', async () => {
    try {
      return { ok: await google.connect(googleCreds()) }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  })
  ipcMain.handle('service:openWeb', (_e, service: string) => SERVICE_LOGIN[service] && openSystemBrowser(SERVICE_LOGIN[service]))
  ipcMain.handle('google:disconnect', () => google.disconnect())
  ipcMain.handle('google:playlists', async () => {
    try {
      return { ok: true, items: await google.playlists(googleCreds()) }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  })
  ipcMain.handle('google:playlist', async (_e, id: string) => {
    try {
      return { ok: true, items: await google.playlistItems(googleCreds(), id) }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  })

  ipcMain.handle('spotify:status', () => ({ connected: spotify.isConnected(), hasClientId: !!spotifyId() }))
  ipcMain.handle('spotify:connect', async () => {
    try {
      return { ok: await spotify.connect(spotifyId()) }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  })
  ipcMain.handle('spotify:disconnect', () => spotify.disconnect())
  ipcMain.handle('spotify:search', async (_e, q: string) => {
    try {
      return { ok: true, items: await spotify.search(spotifyId(), q) }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  })
  ipcMain.handle('spotify:play', async (_e, uri: string) => {
    youtube.pause()
    await spotify.play(spotifyId(), uri)
    setTimeout(() => poller.tick(), 1200)
  })
  ipcMain.handle('youtube:home', () => youtube.home())
  ipcMain.handle('youtube:pause', () => youtube.pause())
  ipcMain.on('youtube:host', (_e, rect: IslandRect | null) => youtube.setHost(rect))
  ipcMain.handle('search:reindex', () => buildIndex(getSettings().musicFolders, true))

  ipcMain.handle('files:list', (_e, dir: string) => listDir(dir))
  ipcMain.handle('files:describe', (_e, paths: string[]) => describe(paths))
  ipcMain.handle('files:open', (_e, p: string) => shell.openPath(p))
  ipcMain.handle('files:reveal', (_e, p: string) => shell.showItemInFolder(p))
  ipcMain.handle('files:pickFolder', async () => {
    dialogOpen = true
    try {
      const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'createDirectory'] })
      return r.canceled ? null : r.filePaths[0]
    } finally {
      dialogOpen = false
      win?.focus()
    }
  })
  ipcMain.on('files:startDrag', async (e, p: string) => {
    const icon = await app.getFileIcon(p, { size: 'normal' }).catch(() => nativeImage.createFromPath(resource('icon.png')).resize({ width: 32 }))
    e.sender.startDrag({ file: p, icon })
  })
  ipcMain.handle('url:open', (_e, url: string) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
  })

  ipcMain.handle('perm:status', () => getPermissions(mac, mirror))
  ipcMain.handle('notif:click', (_e, n: IslandNotification) => {
    const own = ownActions.get(n.id)
    if (own) {
      ownActions.delete(n.id)
      own()
    } else if (!n.id.startsWith('track:') && !n.id.startsWith('test:')) mirror.openApp(n.appId)
  })
  ipcMain.handle('notif:test', () =>
    notifyIsland({
      id: `test:${Date.now()}`, appId: 'test', appName: 'Home Island', icon: ownIcon,
      title: 'Así se ven tus notificaciones', body: 'Aparecen aquí unos segundos y luego vuelve la música.'
    })
  )
  ipcMain.handle('app:relaunch', () => { app.relaunch(); app.quit() })
  ipcMain.handle('perm:testNotification', () => testNotification())
  ipcMain.handle('perm:open', (_e, pane: SettingsPane) => openSystemSettings(pane))
  ipcMain.handle('perm:automation', async () => {
    if (!mac) return true
    return mac.requestAutomation()
  })
  ipcMain.handle('perm:complete', () => completeSetup())

  ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, packaged: app.isPackaged, ...notchInfo() }))
  ipcMain.handle('update:check', () => checkForUpdates())
  ipcMain.handle('update:status', () => getUpdateStatus())
  ipcMain.handle('update:install', () => installUpdate())
  ipcMain.handle('app:quit', () => app.quit())

  app.on('before-quit', () => provider.dispose())
})

app.on('second-instance', () => win?.webContents.send('island:open', 'music'))
app.on('window-all-closed', () => app.quit())
