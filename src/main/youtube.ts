import { BrowserWindow, screen, shell } from 'electron'
import type { MediaCommand, NowPlaying, Track } from '../shared/types'

// Reproductor de YouTube dentro de Home Island (sin abrir el navegador).
// Usa el reproductor oficial incrustado de YouTube en una ventanita propia,
// siempre visible, como piden las políticas de YouTube.
const REFERRER = 'https://github.com/nidografico/home-island'

const videoId = (url: string): string | null => {
  try {
    const u = new URL(url)
    if (u.pathname.startsWith('/embed/')) return u.pathname.split('/')[2] || null
    return u.searchParams.get('v')
  } catch {
    return null
  }
}

export class YouTubePlayer {
  private win: BrowserWindow | null = null
  private queue: Track[] = []
  private index = -1
  private mode: 'player' | 'browse' = 'player'

  constructor(private icon: string) {}

  get active(): boolean {
    return !!this.win && !this.win.isDestroyed()
  }

  private ensure(width: number, height: number): BrowserWindow {
    if (this.active) {
      const [w, h] = this.win!.getSize()
      if (w !== width || h !== height) this.win!.setSize(width, height, true)
      this.win!.showInactive()
      return this.win!
    }
    const area = screen.getPrimaryDisplay().workArea
    const win = new BrowserWindow({
      width,
      height,
      x: area.x + area.width - width - 24,
      y: area.y + area.height - height - 24,
      title: 'Home Island · YouTube',
      icon: this.icon,
      alwaysOnTop: true,
      fullscreenable: true,
      minWidth: 320,
      minHeight: 200,
      backgroundColor: '#000000',
      autoHideMenuBar: true,
      webPreferences: { autoplayPolicy: 'no-user-gesture-required', contextIsolation: true, sandbox: true }
    })
    win.setAlwaysOnTop(true, 'floating')
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    // Enlaces externos (que no son de YouTube) van al navegador; YouTube se queda aquí.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\/(www\.|m\.)?youtube\.com\//.test(url)) win.loadURL(url)
      else if (/^https:\/\//.test(url)) shell.openExternal(url)
      return { action: 'deny' }
    })
    win.on('closed', () => {
      this.win = null
      this.queue = []
      this.index = -1
    })
    this.win = win
    return win
  }

  /** Reproduce un video (con la lista para siguiente/anterior). */
  play(track: Track, queue: Track[] = [track]): void {
    const id = track.externalUrl ? videoId(track.externalUrl) : null
    if (!id) return
    this.queue = queue.filter((t) => t.kind === 'youtube')
    this.index = Math.max(0, this.queue.findIndex((t) => t.id === track.id))
    this.mode = 'player'
    const win = this.ensure(480, 270)
    win.loadURL(`https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0`, { httpReferrer: REFERRER })
  }

  /** Sin clave de API: abre la búsqueda de YouTube dentro de Home Island. */
  browse(query: string): void {
    this.queue = []
    this.index = -1
    this.mode = 'browse'
    const win = this.ensure(900, 620)
    win.loadURL(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`)
    win.show()
  }

  private js<T>(code: string): Promise<T | null> {
    if (!this.active) return Promise.resolve(null)
    return this.win!.webContents.executeJavaScript(code, true).catch(() => null) as Promise<T | null>
  }

  async get(): Promise<NowPlaying | null> {
    if (!this.active) return null
    const r = await this.js<{ has: boolean; paused: boolean; t: number; d: number; title: string; ended: boolean }>(
      `(() => { const v = document.querySelector('video'); return { has: !!v, paused: v ? v.paused : true, t: v ? v.currentTime : 0, d: v ? v.duration : 0, ended: v ? v.ended : false, title: document.title } })()`
    )
    if (!r || !r.has) return null
    if (r.ended && this.mode === 'player' && this.index + 1 < this.queue.length) {
      this.step(1)
      return null
    }
    const url = this.win!.webContents.getURL()
    const id = videoId(url)
    const track = this.queue[this.index]
    const fromQueue = track && track.externalUrl && videoId(track.externalUrl) === id
    const title = fromQueue ? track.title : r.title.replace(/\s*-\s*YouTube\s*$/, '').replace(/^\(\d+\)\s*/, '')
    return {
      source: 'system',
      app: 'YouTube',
      title: title || 'YouTube',
      artist: fromQueue ? track.artist : '',
      album: '',
      artwork: id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : undefined,
      playing: !r.paused,
      position: r.t || undefined,
      duration: Number.isFinite(r.d) ? r.d : undefined
    }
  }

  private step(dir: 1 | -1): void {
    const next = this.queue[this.index + dir]
    if (next) this.play(next, this.queue)
  }

  async command(cmd: MediaCommand, arg?: number): Promise<void> {
    if (cmd === 'toggle') await this.js(`(() => { const v = document.querySelector('video'); if (v) v.paused ? v.play() : v.pause() })()`)
    else if (cmd === 'seek') await this.js(`(() => { const v = document.querySelector('video'); if (v) v.currentTime = ${Number(arg) || 0} })()`)
    else if (this.queue.length) this.step(cmd === 'next' ? 1 : -1)
    else if (cmd === 'next') await this.js(`document.querySelector('.ytp-next-button')?.click()`)
    else await this.js(`history.back()`)
  }

  pause(): void {
    this.js(`document.querySelector('video')?.pause()`)
  }

  close(): void {
    this.win?.close()
  }
}
