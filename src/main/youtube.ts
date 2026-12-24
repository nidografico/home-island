import { BrowserWindow, shell, WebContentsView } from 'electron'
import type { MediaCommand, NowPlaying, Track } from '../shared/types'

// YouTube Music dentro de la isla: la web de YouTube Music vive en una vista incrustada
// en la propia ventana de la isla. Se busca, se elige y se escucha ahí mismo (solo música),
// sin navegador ni ventanas aparte. Al cerrar la isla la vista se oculta pero sigue
// sonando, y se controla desde la isla.
const HOME = 'https://music.youtube.com/'
const UA = `Mozilla/5.0 (${
  process.platform === 'darwin' ? 'Macintosh; Intel Mac OS X 10_15_7' : 'Windows NT 10.0; Win64; x64'
}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome.split('.')[0]}.0.0.0 Safari/537.36`

// La web pausa o frena la música cuando la página "no se ve"; la isla la oculta al cerrarse,
// así que se le dice que siempre está visible.
const KEEP_PLAYING = `
(() => {
  if (window.__homeIsland) return; window.__homeIsland = true
  Object.defineProperty(document, 'hidden', { get: () => false })
  Object.defineProperty(document, 'visibilityState', { get: () => 'visible' })
  document.addEventListener('visibilitychange', (e) => e.stopImmediatePropagation(), true)
  window.addEventListener('pagehide', (e) => e.stopImmediatePropagation(), true)
})()
`

// La isla ya tiene su propio buscador: se ocultan la barra superior y el menú lateral de YouTube Music.
const SIMPLE_CSS = `
  ytmusic-nav-bar, #nav-bar-background, #nav-bar-divider, #guide-wrapper, #mini-guide, #mini-guide-background,
  ytmusic-guide-renderer, tp-yt-app-drawer#guide { display: none !important; }
  ytmusic-app-layout { --ytmusic-nav-bar-height: 0px !important; }
  ytmusic-app-layout > [slot="content"], #content.ytmusic-app, ytmusic-browse-response, ytmusic-search-page { margin-left: 0 !important; padding-left: 0 !important; }
  ytmusic-app-layout #layout, ytmusic-app #layout { padding-left: 0 !important; margin-left: 0 !important; }
  ::-webkit-scrollbar { width: 6px; } ::-webkit-scrollbar-thumb { background: #333; border-radius: 3px; }
`

const videoId = (url: string): string | null => {
  try {
    const u = new URL(url)
    if (u.pathname.startsWith('/embed/') || u.pathname.startsWith('/shorts/')) return u.pathname.split('/')[2] || null
    return u.searchParams.get('v')
  } catch {
    return null
  }
}

export class YouTubeMusicView {
  private view: WebContentsView | null = null
  private visible = false

  constructor(private host: () => BrowserWindow | null) {}

  get started(): boolean {
    return !!this.view
  }

  private ensure(): WebContentsView {
    if (this.view) return this.view
    const view = new WebContentsView({
      // partición permanente: la sesión de tu cuenta se guarda y sigue iniciada al reabrir la isla.
      webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', partition: 'persist:ytmusic' }
    })
    const wc = view.webContents
    wc.setUserAgent(UA)
    view.setBorderRadius?.(14)
    view.setBackgroundColor('#000000')
    wc.on('dom-ready', () => {
      wc.executeJavaScript(KEEP_PLAYING).catch(() => {})
      if (wc.getURL().startsWith(HOME)) wc.insertCSS(SIMPLE_CSS).catch(() => {})
    })
    wc.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\/([a-z0-9-]+\.)*(youtube\.com|google\.com)\//.test(url)) wc.loadURL(url)
      else if (/^https:\/\//.test(url)) shell.openExternal(url)
      return { action: 'deny' }
    })
    // Enlaces fuera de YouTube (o de su inicio de sesión de Google) se abren en el navegador.
    wc.on('will-navigate', (e, url) => {
      if (!/^https:\/\/([a-z0-9-]+\.)*(youtube\.com|google\.com|gstatic\.com|youtu\.be)\//.test(url)) {
        e.preventDefault()
        shell.openExternal(url)
      }
    })
    view.setVisible(false)
    this.host()?.contentView.addChildView(view)
    this.view = view
    wc.loadURL(HOME)
    return view
  }

  /** La pestaña YouTube de la isla informa dónde mostrar la vista (o que se oculte). */
  setHost(rect: { x: number; y: number; width: number; height: number } | null): void {
    if (!rect) {
      this.visible = false
      this.view?.setVisible(false)
      return
    }
    const view = this.ensure()
    view.setBounds({ x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) })
    view.setVisible(true)
    this.visible = true
  }

  search(query: string): void {
    const view = this.ensure()
    view.webContents.loadURL(query.trim() ? `${HOME}search?q=${encodeURIComponent(query)}` : HOME)
  }

  play(track: Track): void {
    const id = track.externalUrl ? videoId(track.externalUrl) : null
    const list = track.externalUrl?.match(/[?&]list=([\w-]+)/)?.[1]
    if (id) this.ensure().webContents.loadURL(`${HOME}watch?v=${id}${list ? `&list=${list}` : ''}`)
  }


  back(): void {
    const wc = this.view?.webContents
    if (wc?.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
  }

  home(): void {
    this.ensure().webContents.loadURL(HOME)
  }

  /**
   * Inicia sesión con tu cuenta dentro del propio reproductor de la isla.
   * La sesión se guarda en la isla (partición permanente), así la música suena
   * desde tu cuenta —sin anuncios si tienes Premium— sin pasar por el navegador.
   */
  signIn(): void {
    this.ensure().webContents.loadURL(`https://accounts.google.com/ServiceLogin?service=youtube&continue=${encodeURIComponent(HOME)}`)
  }

  /** Cierra la sesión: borra las cookies de la cuenta guardadas en la isla y recarga. */
  async signOut(): Promise<void> {
    const wc = this.view?.webContents
    if (!wc) return
    await wc.session.clearStorageData({ storages: ['cookies'] }).catch(() => {})
    wc.loadURL(HOME)
  }

  /** true si hay una cuenta iniciada en el reproductor (aparece el avatar y no el enlace de entrar). */
  async isSignedIn(): Promise<boolean> {
    const r = await this.js<boolean>(
      `(() => {
        const avatar = document.querySelector('tp-yt-paper-icon-button#avatar-btn, #avatar-btn, img.ytmusic-nav-bar-renderer, ytmusic-settings-button')
        const signIn = document.querySelector('a[href*="accounts.google"], ytmusic-nav-bar a[aria-label], tp-yt-paper-button[aria-label*="Iniciar"], tp-yt-paper-button[aria-label*="Sign in"]')
        return !!avatar || !signIn
      })()`
    )
    return !!r
  }

  private js<T>(code: string): Promise<T | null> {
    if (!this.view) return Promise.resolve(null)
    return this.view.webContents.executeJavaScript(code, true).catch(() => null) as Promise<T | null>
  }

  async get(): Promise<NowPlaying | null> {
    if (!this.view) return null
    const r = await this.js<{ has: boolean; paused: boolean; t: number; d: number; title: string; byline: string; art: string }>(`(() => {
      const v = document.querySelector('video')
      const bar = document.querySelector('ytmusic-player-bar')
      const q = (s) => bar && bar.querySelector(s)
      return { has: !!v && !!v.src, paused: v ? v.paused : true, t: v ? v.currentTime : 0, d: v ? v.duration : 0,
        title: (q('.title') || {}).textContent || '', byline: (q('.byline') || {}).textContent || '',
        art: (q('img.image') || {}).src || '' }
    })()`)
    if (!r || !r.has || !(r.d > 0) || !r.title.trim()) return null
    const [artist, album] = r.byline.split('•').map((x) => x.trim())
    return {
      source: 'system',
      app: 'YouTube Music',
      title: r.title.trim(),
      artist: artist ?? '',
      album: album ?? '',
      artwork: r.art ? r.art.replace(/=w\d+-h\d+/, '=w400-h400') : undefined,
      playing: !r.paused,
      position: r.t || undefined,
      duration: Number.isFinite(r.d) ? r.d : undefined
    }
  }

  async command(cmd: MediaCommand, arg?: number): Promise<void> {
    if (cmd === 'toggle') await this.js(`(() => { const v = document.querySelector('video'); if (v) v.paused ? v.play() : v.pause() })()`)
    else if (cmd === 'seek') await this.js(`(() => { const v = document.querySelector('video'); if (v) v.currentTime = ${Number(arg) || 0} })()`)
    else if (cmd === 'next') await this.js(`document.querySelector('ytmusic-player-bar .next-button')?.click()`)
    else await this.js(`document.querySelector('ytmusic-player-bar .previous-button')?.click()`)
  }

  pause(): void {
    this.js(`document.querySelector('video')?.pause()`)
  }

  get isVisible(): boolean {
    return this.visible
  }
}
