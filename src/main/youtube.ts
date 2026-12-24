import { BrowserWindow, session, shell, WebContentsView } from 'electron'
import type { MediaCommand, NowPlaying, Track } from '../shared/types'

// Bloqueo de anuncios: dominios de publicidad y rastreo que no hacen falta para la música.
// Es "lo mejor posible": YouTube cambia a menudo, así que puede no quitar todos los anuncios.
const AD_HOSTS = [
  '*://*.doubleclick.net/*',
  '*://*.googlesyndication.com/*',
  '*://*.googleadservices.com/*',
  '*://*.google-analytics.com/*',
  '*://*.youtube.com/pagead/*',
  '*://*.youtube.com/ptracking*',
  '*://*.youtube.com/api/stats/ads*',
  '*://*.youtube.com/get_midroll_info*',
  '*://*.google.com/pagead/*'
]

// Salta y silencia cualquier anuncio que igual aparezca en el reproductor.
const AD_SKIP = `
(() => {
  if (window.__hiAdSkip) return; window.__hiAdSkip = true
  const tick = () => {
    const v = document.querySelector('video')
    const p = document.querySelector('#movie_player, .html5-video-player, ytmusic-player')
    const ad = p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting'))
    if (v && ad) { try { v.muted = true; v.currentTime = isFinite(v.duration) ? v.duration : 9e9; v.play() } catch (e) {} }
    document.querySelector('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button')?.click()
  }
  setInterval(tick, 300)
})()
`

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
  #nav-bar-background, #nav-bar-divider, #guide-wrapper, #mini-guide, #mini-guide-background,
  ytmusic-guide-renderer, tp-yt-app-drawer#guide { display: none !important; }
  /* La isla ya tiene su propio reproductor: se oculta la barra de reproducción de YouTube Music
     (sigue en el DOM, así podemos leer la canción y pulsar sus botones por código). */
  ytmusic-player-bar { display: none !important; }
  ytmusic-app-layout { --ytmusic-player-bar-height: 0px !important; }
  /* La barra de YouTube se saca de la vista, pero sigue existiendo para poder buscar desde su propio buscador. */
  ytmusic-nav-bar { position: fixed !important; top: -200px !important; left: 0 !important; height: 0 !important; opacity: 0 !important; pointer-events: none !important; }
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

  private blockAds = true

  private volumeSeeded = false

  constructor(private host: () => BrowserWindow | null, private getVolume: () => number = () => 1) {}

  private adFilterOn = false

  /** Activa o desactiva el bloqueo de anuncios (se aplica a la sesión del reproductor). */
  setBlockAds(on: boolean): void {
    this.blockAds = on
    const ses = session.fromPartition('persist:ytmusic')
    if (on) ses.webRequest.onBeforeRequest({ urls: AD_HOSTS }, (_d, cb) => cb({ cancel: true }))
    else ses.webRequest.onBeforeRequest(null)
    if (this.view && !this.view.webContents.isDestroyed()) {
      if (on) this.attachAdFilter(this.view.webContents)
      else this.detachAdFilter(this.view.webContents)
    }
  }

  /**
   * Quita los anuncios de audio de YouTube Music: intercepta la respuesta del reproductor
   * (/youtubei/v1/player) con el depurador de Chromium y borra los anuncios antes de que suenen.
   * Es la única forma fiable, porque el anuncio de audio viene por el mismo canal que la música.
   */
  private attachAdFilter(wc: Electron.WebContents): void {
    if (this.adFilterOn) return
    const dbg = wc.debugger
    try {
      if (!dbg.isAttached()) dbg.attach('1.3')
    } catch {
      return
    }
    this.adFilterOn = true
    dbg.on('message', async (_e, method, params: any) => {
      if (method !== 'Fetch.requestPaused') return
      const id = params.requestId
      const strip = (txt: string): string => {
        try {
          const j = JSON.parse(txt)
          delete j.adPlacements
          delete j.adSlots
          delete j.playerAds
          if (j.playerConfig?.audioConfig) j.playerConfig.audioConfig.enablePerFormatLoudness = true
          return JSON.stringify(j)
        } catch {
          return txt
        }
      }
      try {
        const res = await dbg.sendCommand('Fetch.getResponseBody', { requestId: id })
        const raw = res.base64Encoded ? Buffer.from(res.body, 'base64').toString('utf8') : res.body
        const body = Buffer.from(strip(raw), 'utf8').toString('base64')
        await dbg.sendCommand('Fetch.fulfillRequest', {
          requestId: id,
          responseCode: params.responseStatusCode || 200,
          responseHeaders: params.responseHeaders || [],
          body
        })
      } catch {
        try {
          await dbg.sendCommand('Fetch.continueRequest', { requestId: id })
        } catch {
          /* la petición ya se resolvió */
        }
      }
    })
    dbg.sendCommand('Fetch.enable', {
      patterns: [{ urlPattern: '*/youtubei/v1/player*', requestStage: 'Response' }]
    }).catch(() => {})
  }

  private detachAdFilter(wc: Electron.WebContents): void {
    if (!this.adFilterOn) return
    this.adFilterOn = false
    try {
      wc.debugger.sendCommand('Fetch.disable').catch(() => {})
      if (wc.debugger.isAttached()) wc.debugger.detach()
    } catch {
      /* ignorar */
    }
  }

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
    this.view = view
    wc.setUserAgent(UA)
    // YouTube Music registra un beforeunload; sin esto Electron cancela la navegación
    // (loadURL a about:blank) y "Quitar la música" no detendría nada.
    wc.on('will-prevent-unload', (e) => e.preventDefault())
    view.setBorderRadius?.(14)
    view.setBackgroundColor('#000000')
    this.setBlockAds(this.blockAds)
    if (this.blockAds) this.attachAdFilter(wc)
    wc.on('dom-ready', () => {
      wc.executeJavaScript(KEEP_PLAYING).catch(() => {})
      if (this.blockAds) wc.executeJavaScript(AD_SKIP).catch(() => {})
      if (wc.getURL().startsWith(HOME)) wc.insertCSS(SIMPLE_CSS).catch(() => {})
      // La primera vez se fija el volumen guardado; después manda el que YouTube Music recuerda.
      if (!this.volumeSeeded) {
        this.volumeSeeded = true
        this.setVolume(this.getVolume())
      }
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
    const wc = view.webContents
    const q = query.trim()
    // Si la página aún no está en YouTube Music, se carga (primera vez).
    if (!wc.getURL().startsWith(HOME)) {
      wc.loadURL(q ? `${HOME}search?q=${encodeURIComponent(q)}` : HOME)
      return
    }
    // Ya cargada: se usa su propio buscador para navegar DENTRO de la app (SPA),
    // así la canción que suena no se corta y la pantalla pasa a los resultados.
    wc.executeJavaScript(`
      (() => {
        const q = ${JSON.stringify(q)}
        const box = document.querySelector('ytmusic-search-box')
        const input = box && box.querySelector('input')
        if (!input) { location.assign(q ? '/search?q=' + encodeURIComponent(q) : '/'); return }
        if (!q) { location.assign('/'); return }
        input.focus()
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        set.call(input, q)
        input.dispatchEvent(new Event('input', { bubbles: true }))
        for (const type of ['keydown', 'keypress', 'keyup']) {
          input.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', keyCode: 13, which: 13 }))
        }
      })()
    `).catch(() => wc.loadURL(q ? `${HOME}search?q=${encodeURIComponent(q)}` : HOME))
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

  /**
   * Quita la música de la isla con un solo toque: va a una página en blanco, lo que
   * destruye el reproductor y detiene el audio al instante (cargar YouTube Music de nuevo
   * reanudaría la canción, por eso no se vuelve a HOME aquí). get() pasa a devolver null
   * y la isla queda libre. Al reabrir el buscador se recarga YouTube Music.
   */
  stop(): void {
    this.view?.webContents.loadURL('about:blank').catch(() => {})
  }

  /** Volumen del reproductor de YouTube Music (0..1). Se guarda en el propio
   *  almacenamiento de YouTube Music (yt-player-volume) para que no lo reinicie. */
  setVolume(level: number): void {
    const v = Math.max(0, Math.min(1, level))
    const pct = Math.round(v * 100)
    this.js(`(() => {
      try {
        const now = Date.now()
        localStorage.setItem('yt-player-volume', JSON.stringify({ data: JSON.stringify({ volume: ${pct}, muted: ${v === 0} }), creation: now, expiration: now + 2592000000 }))
      } catch (e) {}
      const el = document.querySelector('video'); if (el) { el.volume = ${v}; el.muted = ${v === 0} }
    })()`)
  }

  /** Alterna el modo repetir de YouTube Music (pulsa su propio botón). */
  toggleRepeat(): void {
    this.js(`(() => { const b = document.querySelector('ytmusic-player-bar .repeat, ytmusic-player-bar [aria-label*="epeat"], ytmusic-player-bar [aria-label*="epetir"]'); if (b) b.click() })()`)
  }

  get isVisible(): boolean {
    return this.visible
  }
}
